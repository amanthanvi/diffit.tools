import { placeholder } from '@codemirror/view';
import { EXAMPLE } from './app/example.ts';
import { download, print, readTextFile, type TextFile, UnreadableFile } from './app/files.ts';
import * as recent from './app/recent.ts';
import { loadSettings, saveSettings } from './app/settings.ts';
import {
  decodeOldShare,
  decodeShare,
  encodeShare,
  LONG_LINK,
  LONGEST_LINK,
  type SharedComparison,
} from './app/share.ts';
import { compareTexts } from './diff/compare.ts';
import { toHtml } from './diff/html.ts';
import { formatJson } from './diff/json.ts';
import { toPatch } from './diff/patch.ts';
import type { CompareOptions } from './diff/words.ts';
import type { Side } from './editor/changes.ts';
import { DiffView, type Layout } from './editor/diff-view.ts';
import { findLanguage, LANGUAGES, languageOfFile, languageOfId } from './editor/languages.ts';

const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const input = (name: string) => $<HTMLInputElement>(`input[name="${name}"]`);

const settings = loadSettings();
const compareOptions: CompareOptions = {};

/** `undefined` picks a language automatically. */
let chosenLanguage: string | undefined;
/** The language that a paste from VS Code said it was. */
let pastedLanguage: string | undefined;

const narrow = matchMedia('(max-width: 760px)');

const view = new DiffView({
  elements: {
    scroller: $('#scroller'),
    a: $('#pane-a'),
    b: $('#pane-b'),
    channel: $('#channel'),
    map: $<HTMLCanvasElement>('#map'),
  },
  searchBar: $('#search-bar'),
  placeholder: {
    a: placeholder('Paste, type or drop the original here'),
    b: placeholder('Paste, type or drop the changed version here'),
  },
  onEdit,
  onPaste,
  onUpdate: render,
});

/* The comparison being worked on */

/** Each tab has its own, so a new tab starts empty and a reload keeps its text. */
let id = '';
let release = () => {};
let saveTimer = 0;

/**
 * Work on the comparison with this id, unless another tab does: a duplicated tab
 * starts with a copy of the original's session. Two tabs that save to one place
 * would overwrite each other, so the second one gets a new id.
 */
async function setId(wanted: string = crypto.randomUUID()): Promise<void> {
  id = (await claim(wanted)) ? wanted : crypto.randomUUID();
  if (id !== wanted) claim(id);
  try {
    sessionStorage.setItem('diffit:id', id);
  } catch {}
}

/** Hold on to an id until `release` is called. False if another tab has it. */
function claim(wanted: string): Promise<boolean> {
  release();
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    const released = new Promise<void>((done) => {
      release = done;
    });
    // After a reload, the page before this one can still be letting go of it.
    const signal = AbortSignal.timeout(500);
    const hold = () => {
      resolve(true);
      return released;
    };
    navigator.locks.request(`diffit:${wanted}`, { signal }, hold).catch(() => resolve(false));
  });
}

function onEdit(): void {
  // The address no longer describes what is on screen.
  if (location.hash) history.replaceState(null, '', location.pathname);
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveNow, 600);
  updateLanguage();
}

const onScreen = (): SharedComparison => ({
  a: view.text('a'),
  b: view.text('b'),
  nameA: view.source('a').name,
  nameB: view.source('b').name,
  lineEndingA: view.source('a').lineEnding,
  lineEndingB: view.source('b').lineEnding,
  language: chosenLanguage,
});

const snapshot = (): recent.Saved => ({ ...onScreen(), id, at: Date.now() });

async function saveNow(): Promise<void> {
  clearTimeout(saveTimer);
  saveTimer = 0;
  if (!settings.keep) return;
  if (view.isEmpty('a') && view.isEmpty('b')) {
    // Emptying both sides by hand means not wanting this text around.
    await recent.remove(id);
    return;
  }
  await recent.save(snapshot());
}

/**
 * A page that is closing can't wait for the database. Leave the last edits
 * where this tab, and only this tab, finds them after a reload.
 */
addEventListener('pagehide', () => {
  release();
  if (!saveTimer || !settings.keep) return;
  try {
    sessionStorage.setItem('diffit:unsaved', JSON.stringify(snapshot()));
  } catch {}
});
/** The Back button can bring this very page back, with everything still in it. */
addEventListener('pageshow', ({ persisted }) => {
  if (!persisted) return;
  claim(id);
  try {
    sessionStorage.removeItem('diffit:unsaved');
  } catch {}
});

async function restoreUnsaved(): Promise<void> {
  try {
    const unsaved = sessionStorage.getItem('diffit:unsaved');
    sessionStorage.removeItem('diffit:unsaved');
    if (unsaved) await recent.save(JSON.parse(unsaved));
  } catch {}
}

function show(comparison: SharedComparison): void {
  // Links and saved comparisons from version 2 call plain text a language.
  const { language } = comparison;
  chosenLanguage = language === 'text' ? language : language && languageOfId(language);
  pastedLanguage = undefined;
  $<HTMLSelectElement>('#language').value = chosenLanguage ?? '';
  view.load(comparison, {
    a: { name: comparison.nameA, lineEnding: comparison.lineEndingA },
    b: { name: comparison.nameB, lineEnding: comparison.lineEndingB },
  });
  updateLanguage();
  if (narrow.matches) setTab(view.isEmpty('a') ? 'a' : view.isEmpty('b') ? 'b' : 'inline');
}

/** Carry on with a saved comparison, or with a copy if another tab has it open. */
async function reopen(saved: recent.Saved): Promise<void> {
  await setId(saved.id);
  show(saved);
  if (id !== saved.id) saveNow();
}

async function startNew(): Promise<void> {
  if (saveTimer) await saveNow();
  if (location.hash) history.replaceState(null, '', location.pathname);
  await setId();
  chosenLanguage = undefined;
  pastedLanguage = undefined;
  $<HTMLSelectElement>('#language').value = '';
  // As an edit, so that undo brings the text back even with the list turned off.
  view.replace('a', '');
  view.replace('b', '');
  if (narrow.matches) setTab('a');
  else view.a.focus();
}

function onPaste(side: Side): void {
  const other = side === 'a' ? 'b' : 'a';
  // Pasting twice is the whole job most of the time, so go where the second
  // paste belongs, and then to the answer.
  setTimeout(() => {
    if (narrow.matches) setTab(view.isEmpty(other) ? other : 'inline');
    if (view.isEmpty(other)) view[other].focus();
  });
}

/* Languages */

let loadedLanguage = '';

function detectLanguage(): string | undefined {
  for (const side of ['b', 'a'] as const) {
    const found = languageOfFile(view.source(side).name ?? '');
    if (found) return found;
  }
  if (pastedLanguage) return pastedLanguage;
  const looksLikeJson = (side: Side) =>
    /^\s*[[{]\s*["{[\]}]/.test(view[side].state.sliceDoc(0, 200));
  return looksLikeJson('a') && looksLikeJson('b') ? 'json' : undefined;
}

async function updateLanguage(): Promise<void> {
  const detected = detectLanguage();
  $('#language option[value=""]').textContent = detected
    ? `Automatic (${findLanguage(detected)!.label})`
    : 'Automatic';
  const wanted = chosenLanguage ?? detected ?? 'text';
  if (wanted === loadedLanguage) return;
  loadedLanguage = wanted;
  try {
    const extension = (await findLanguage(wanted)?.load()) ?? [];
    if (loadedLanguage === wanted) view.setLanguage(extension);
  } catch {
    // Most likely offline. The text is still readable without colours.
    if (loadedLanguage === wanted) loadedLanguage = '';
  }
}

/* What the page shows */

let announceTimer = 0;

function render(): void {
  const { comparison, changes, current } = view;
  const empty = { a: view.isEmpty('a'), b: view.isEmpty('b') };
  const nothing = empty.a && empty.b;
  const message = messageFor(empty);

  $('#message').textContent = message;
  $('#message').hidden = message === '';
  $('#example').hidden = !nothing;
  $('#result').hidden = changes.length === 0;
  const total = `${changes.length.toLocaleString()} ${changes.length === 1 ? 'change' : 'changes'}`;
  const position = current
    ? `${(changes.indexOf(current) + 1).toLocaleString()} of ${total}`
    : total;
  $('#position').textContent = position + (ignored() ? `, ignoring ${ignored()}` : '');
  const removed = `−${(comparison?.removed ?? 0).toLocaleString()}`;
  const added = `+${(comparison?.added ?? 0).toLocaleString()}`;
  $('#removed-count').textContent = removed;
  $('#removed-count').title = 'Lines removed';
  $('#added-count').textContent = added;
  $('#added-count').title = 'Lines added';

  for (const selector of ['#export', '#share']) $<HTMLButtonElement>(selector).disabled = nothing;
  $<HTMLButtonElement>('#swap').disabled = nothing;

  for (const side of ['a', 'b'] as const) {
    const head = $(`.head[data-side="${side}"]`);
    const { name } = view.source(side);
    const title = head.querySelector('h2')!;
    title.textContent = name ?? (side === 'a' ? 'Original' : 'Changed');
    title.title = name ? `${side === 'a' ? 'Original' : 'Changed'}: ${name}` : '';
    const action = (kind: string) =>
      head.querySelector<HTMLButtonElement>(`[data-action=${kind}]`)!;
    action('copy').disabled = empty[side];
    action('paste').hidden = !empty[side] || !navigator.clipboard?.readText;
  }
  updateNotes();

  const announcement = current
    ? `Change ${changes.indexOf(current) + 1} of ${changes.length}, line ${current.b0 + 1}`
    : changes.length > 0
      ? `${total}, ${comparison!.removed} lines removed, ${comparison!.added} added`
      : message;
  clearTimeout(announceTimer);
  // Typing changes the count many times a second. Say it once it settles.
  announceTimer = window.setTimeout(
    () => {
      $('#announcer').textContent = announcement;
    },
    current ? 0 : 1000,
  );
}

/** What the options leave out, in words. */
const ignored = () =>
  [compareOptions.ignoreWhitespace && 'whitespace', compareOptions.ignoreCase && 'case']
    .filter(Boolean)
    .join(' and ');

function messageFor(empty: Record<Side, boolean>): string {
  if (empty.a && empty.b)
    return 'Paste two versions of a text to compare them. They stay in your browser.';
  if (empty.b) return 'Now add the changed version.';
  if (empty.a) return 'Now add the original.';
  if (view.changes.length > 0) return '';
  if (!view.comparison) return view.isComparing ? 'Comparing…' : '';

  if (ignored() && view.text('a') !== view.text('b'))
    return `No differences other than ${ignored()}.`;
  return lineEndingsDiffer() ? 'Only the line endings differ.' : 'No differences.';
}

function lineEndingsDiffer(): boolean {
  const [a, b] = [view.source('a').lineEnding, view.source('b').lineEnding];
  return a !== undefined && b !== undefined && a !== b;
}

let notesTimer = 0;

/** The details that depend on the whole text can wait until typing pauses. */
function updateNotes(): void {
  clearTimeout(notesTimer);
  notesTimer = window.setTimeout(() => {
    for (const side of ['a', 'b'] as const) {
      const head = $(`.head[data-side="${side}"]`);
      const ending = lineEndingsDiffer() ? view.source(side).lineEnding : undefined;
      head.querySelector('.note')!.textContent = ending
        ? ending === 'mixed'
          ? 'Mixed line endings'
          : `${ending} line endings`
        : '';
      const { doc } = view[side].state;
      const text = doc.length < 2_000_000 ? doc.toString() : '';
      const formatted = formatJson(text);
      head.querySelector<HTMLElement>('[data-action=format]')!.hidden =
        formatted === null || formatted === text;
    }
  }, 150);
}

let toastTimer = 0;

function toast(message: string): void {
  const element = $('#toast');
  element.textContent = message;
  element.hidePopover();
  element.showPopover();
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => element.hidePopover(), 2500 + message.length * 40);
}

/* Layout */

const tabOf = (layout: Layout) => (layout === 'split' ? 'inline' : layout);

function setTab(tab: string): void {
  $<HTMLInputElement>(`input[name="tab"][value="${tab}"]`).checked = true;
  view.setLayout(tab as Layout);
}

function updateLayout(): void {
  if (!narrow.matches) view.setLayout(settings.view);
  else if (view.isEmpty('a')) setTab('a');
  else setTab(view.isEmpty('b') ? 'b' : tabOf(view.layout));
}

/* Files */

async function openFiles(files: Iterable<File>, first: Side): Promise<void> {
  const [one, two] = files;
  if (!one) return;
  // Two files at once are the two sides, whichever side they landed on.
  const wanted: [Side, File][] = two
    ? [
        ['a', one],
        ['b', two],
      ]
    : [[first, one]];
  const read = await Promise.allSettled(
    wanted.map(async ([side, file]): Promise<[Side, TextFile]> => [side, await readTextFile(file)]),
  );
  for (const result of read) {
    if (result.status === 'rejected') {
      const { reason } = result;
      toast(reason instanceof UnreadableFile ? reason.message : 'That file could not be read.');
      continue;
    }
    const [side, { name, text, lineEnding }] = result.value;
    view.replace(side, text, { name, lineEnding });
  }
  if (narrow.matches) updateLayout();
}

const picker = document.createElement('input');
picker.type = 'file';
picker.multiple = true;
let pickingFor: Side = 'a';
picker.addEventListener('change', () => {
  openFiles([...(picker.files ?? [])], pickingFor);
  picker.value = '';
});

const drop = $('#drop');
const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
const dropSide = (event: DragEvent): Side => {
  const { left, width } = drop.getBoundingClientRect();
  return event.clientX < left + width / 2 ? 'a' : 'b';
};
// These listen before CodeMirror does, which would insert a file at the cursor.
addEventListener(
  'dragover',
  (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer!.dropEffect = 'copy';
    drop.hidden = false;
    drop.dataset.over = dropSide(event);
  },
  true,
);
addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) drop.hidden = true;
});
addEventListener(
  'drop',
  (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    const side = dropSide(event);
    drop.hidden = true;
    openFiles([...event.dataTransfer!.files], side);
  },
  true,
);

/* Clipboard */

addEventListener(
  'paste',
  (event) => {
    const data = event.clipboardData;
    if (!data) return;
    const target = event.target as Element;
    const side: Side | undefined = target.closest('#pane-a')
      ? 'a'
      : target.closest('#pane-b')
        ? 'b'
        : undefined;
    if (!side && target.closest('input, select, textarea')) return;
    const free = side ?? (view.isEmpty('a') ? 'a' : view.isEmpty('b') ? 'b' : undefined);

    if (data.files.length > 0 && data.getData('text/plain') === '') {
      event.preventDefault();
      event.stopPropagation();
      if (free) openFiles([...data.files], free);
      return;
    }
    try {
      // VS Code says which language it copied from.
      const { mode } = JSON.parse(data.getData('vscode-editor-data'));
      pastedLanguage = languageOfId(mode) ?? pastedLanguage;
    } catch {}
    // A paste that landed on neither side fills the first empty one.
    if (!side && free) {
      event.preventDefault();
      fill(free, data.getData('text/plain'));
    }
  },
  true,
);

function fill(side: Side, text: string): void {
  if (!text) return;
  view.replace(side, text.replace(/\r\n?/g, '\n'));
  onPaste(side);
}

/** Safari only allows a copy that is started within the click itself. */
async function copy(text: Promise<string>): Promise<void> {
  if (typeof ClipboardItem === 'undefined') await navigator.clipboard.writeText(await text);
  else {
    const blob = text.then((x) => new Blob([x], { type: 'text/plain' }));
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
  }
}

/* Sharing and exporting */

async function share(): Promise<void> {
  const hash = await encodeShare(onScreen());
  if (hash.length > LONGEST_LINK) {
    toast('This comparison is too long for a link. Export it instead.');
    return;
  }
  const url = `${location.origin}/${hash}`;
  try {
    await copy(Promise.resolve(url));
  } catch {
    history.replaceState(null, '', url);
    toast('The link is in the address bar. This browser did not allow copying it.');
    return;
  }
  history.replaceState(null, '', url);
  toast(
    url.length > LONG_LINK
      ? `Link copied. It is ${url.length.toLocaleString()} characters long, which some apps cut off.`
      : 'Link copied. Both texts are inside it.',
  );
}

function makePatch(): string {
  const [a, b] = [view.source('a'), view.source('b')];
  const ending = (side: Side) =>
    (side === 'a' ? (a.lineEnding ?? b.lineEnding) : (b.lineEnding ?? a.lineEnding)) ?? 'LF';
  const raw = (side: Side) =>
    ending(side) === 'CRLF' ? view.text(side).replaceAll('\n', '\r\n') : view.text(side);
  return toPatch(raw('a'), raw('b'), { nameA: b.name ?? a.name ?? 'file.txt' });
}

async function exportAs(kind: string): Promise<void> {
  const [nameA, nameB] = [view.source('a').name, view.source('b').name];
  const base = (nameB ?? nameA ?? 'comparison').replace(/[\\/:*?"<>|]/g, '-');
  if (kind === 'copy' || kind === 'patch') {
    const patch = makePatch();
    if (!patch) toast('The texts are identical, so there is nothing to put in a patch.');
    else if (kind === 'patch') download(`${base}.patch`, 'text/x-patch', patch);
    else {
      try {
        await copy(Promise.resolve(patch));
        toast('Patch copied.');
      } catch {
        toast('This browser did not allow copying. Download the patch instead.');
      }
    }
    return;
  }
  if (view.isEmpty('a') || view.isEmpty('b')) {
    toast('Add text to both sides first.');
    return;
  }
  const [a, b] = [view.text('a'), view.text('b')];
  // While a long comparison is running, the last one is of another text.
  const comparison =
    view.isComparing || !view.comparison ? compareTexts(a, b, compareOptions) : view.comparison;
  const html = toHtml(a, b, comparison, { ...compareOptions, nameA, nameB });
  if (kind === 'print') print(html);
  else download(`${base}.html`, 'text/html', html);
}

/* Recent comparisons */

function age(at: number): string {
  const minutes = Math.floor((Date.now() - at) / 60_000);
  const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (minutes < 1) return 'just now';
  if (minutes < 60) return relative.format(-minutes, 'minute');
  if (minutes < 1440) return relative.format(-Math.floor(minutes / 60), 'hour');
  return relative.format(-Math.floor(minutes / 1440), 'day');
}

function titleOf({ a, b, nameA, nameB }: recent.Saved): string {
  if (nameA || nameB)
    return nameA && nameB && nameA !== nameB ? `${nameA}, ${nameB}` : (nameB ?? nameA)!;
  const firstLine = (text: string) => text.slice(0, 500).trim().split('\n')[0];
  return firstLine(b) || firstLine(a) || 'Blank lines';
}

async function renderRecent(): Promise<void> {
  if (saveTimer) await saveNow();
  const all = await recent.list();
  $('#recent-list').replaceChildren(
    ...all.map((saved) => {
      const item = document.createElement('li');
      const openButton = item.appendChild(document.createElement('button'));
      openButton.type = 'button';
      openButton.className = 'item';
      openButton.ariaCurrent = saved.id === id ? 'true' : null;
      const title = openButton.appendChild(document.createElement('span'));
      title.className = 'title';
      title.textContent = titleOf(saved);
      const time = openButton.appendChild(document.createElement('span'));
      time.className = 'time';
      time.textContent = saved.id === id ? 'open' : age(saved.at);
      openButton.addEventListener('click', async () => {
        $('#recent-menu').hidePopover();
        if (saved.id === id) return;
        if (location.hash) history.replaceState(null, '', location.pathname);
        await reopen(saved);
      });
      const deleteButton = item.appendChild(document.createElement('button'));
      deleteButton.type = 'button';
      deleteButton.className = 'button small icon-only';
      deleteButton.ariaLabel = `Delete ${titleOf(saved)}`;
      deleteButton.title = 'Delete';
      deleteButton.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close" /></svg>';
      deleteButton.addEventListener('click', async () => {
        const index = [...$('#recent-list').children].indexOf(item);
        await recent.remove(saved.id);
        await renderRecent();
        // Leave focus on the entry that moved up, so the next one can follow.
        const { children } = $('#recent-list');
        const next = children[Math.min(index, children.length - 1)];
        ((next?.lastElementChild as HTMLElement | undefined) ?? input('keep')).focus();
      });
      return item;
    }),
  );
  $('#recent-empty').hidden = all.length > 0 || !settings.keep;
  $('#clear-recent').hidden = all.length === 0;
}

/* Controls */

const press = (selector: string, action: () => void) =>
  $(selector).addEventListener('click', action);

press('#new', startNew);
press('#example', async () => {
  await setId();
  show(EXAMPLE);
});
press('#previous', () => view.step(-1));
press('#next', () => view.step(1));
press('#share', share);
press('#swap', () => {
  const [a, b] = [view.text('a'), view.text('b')];
  const [sourceA, sourceB] = [view.source('a'), view.source('b')];
  view.replace('a', b, sourceB);
  view.replace('b', a, sourceA);
});
press('#clear-recent', async () => {
  await recent.removeAll();
  renderRecent();
});

for (const head of document.querySelectorAll<HTMLElement>('.head[data-side]')) {
  const side = head.dataset.side as Side;
  head.addEventListener('click', async (event) => {
    const button = (event.target as Element).closest<HTMLElement>('[data-action]');
    switch (button?.dataset.action) {
      case 'open':
        pickingFor = side;
        picker.click();
        break;
      case 'paste':
        try {
          fill(side, await navigator.clipboard.readText());
        } catch {
          view[side].focus();
          toast('This browser did not allow reading the clipboard. Use its own paste command.');
        }
        break;
      case 'copy':
        try {
          await copy(Promise.resolve(view.text(side)));
          toast('Copied.');
        } catch {
          toast('This browser did not allow copying.');
        }
        break;
      case 'format':
        for (const each of ['a', 'b'] as const) {
          const formatted = formatJson(view.text(each));
          if (formatted !== null && formatted !== view.text(each))
            view.replace(each, formatted, view.source(each));
        }
        break;
    }
  });
}

$('#export-menu').addEventListener('click', (event) => {
  const kind = (event.target as HTMLElement).dataset.export;
  if (!kind) return;
  $('#export-menu').hidePopover();
  exportAs(kind);
});

$('#recent-menu').addEventListener('beforetoggle', (event) => {
  if ((event as ToggleEvent).newState === 'open') renderRecent();
});

for (const name of ['ignoreWhitespace', 'ignoreCase'] as const) {
  // Firefox keeps the state of controls over a reload. These always start off,
  // so that a difference is never hidden by a choice made last week.
  input(name).checked = false;
  input(name).addEventListener('change', () => {
    compareOptions[name] = input(name).checked;
    view.setCompareOptions({ ...compareOptions });
  });
}

const checkbox = (name: 'wrap' | 'hideUnchanged' | 'keep', apply: (on: boolean) => void) => {
  input(name).checked = settings[name];
  input(name).addEventListener('change', () => {
    settings[name] = input(name).checked;
    saveSettings(settings);
    apply(settings[name]);
  });
};
checkbox('wrap', (on) => view.setWrap(on));
checkbox('hideUnchanged', (on) => view.setHideUnchanged(on));
checkbox('keep', async (on) => {
  if (on) await saveNow();
  else await recent.removeAll();
  renderRecent();
});

for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="view"]')) {
  radio.checked = radio.value === settings.view;
  radio.addEventListener('change', () => {
    settings.view = radio.value as 'split' | 'inline';
    saveSettings(settings);
    view.setLayout(settings.view);
  });
}
for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="tab"]'))
  radio.addEventListener('change', () => setTab(radio.value));
narrow.addEventListener('change', updateLayout);

const languages = $<HTMLSelectElement>('#language');
languages.append(new Option('Automatic', ''), new Option('Plain text', 'text'));
for (const { id: value, label } of LANGUAGES) languages.append(new Option(label, value));
languages.addEventListener('change', async () => {
  chosenLanguage = languages.value || undefined;
  updateLanguage();
  // Not if it was deleted from the list, or was never on it.
  if (saveTimer === 0 && (await recent.find(id))) saveNow();
});

const theme = $<HTMLSelectElement>('#theme');
theme.value = settings.theme;
theme.addEventListener('change', () => {
  settings.theme = theme.value as typeof settings.theme;
  saveSettings(settings);
  if (settings.theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = settings.theme;
  view.redraw();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => view.redraw());

addEventListener('keydown', (event) => {
  const primary = /mac|iphone|ipad/i.test(navigator.platform) ? event.metaKey : event.ctrlKey;
  const { key, altKey, shiftKey, ctrlKey, metaKey } = event;
  let action: (() => void) | undefined;
  if (primary && key.toLowerCase() === 'f' && !altKey && !shiftKey) {
    // The browser's own search only sees the lines that are on screen.
    if (!event.defaultPrevented) action = () => view.openSearch();
  } else if (primary && key.toLowerCase() === 'p' && !altKey && !shiftKey) {
    // The same goes for printing.
    if (view.comparison) action = () => exportAs('print');
  } else if (key === 'F7') action = () => view.step(shiftKey ? -1 : 1);
  else if (altKey && !shiftKey && !ctrlKey && !metaKey) {
    if (key === 'ArrowDown') action = () => view.step(1);
    if (key === 'ArrowUp') action = () => view.step(-1);
  }
  if (!action) return;
  event.preventDefault();
  action();
});
$('#next').title = 'Next change (Alt+Down or F7)';
$('#previous').title = 'Previous change (Alt+Up or Shift+F7)';

/* Start */

async function openAddress(): Promise<boolean> {
  try {
    const shared = (await decodeShare(location.hash)) ?? (await decodeOldShare(location.search));
    if (!shared) return false;
    if (saveTimer) await saveNow();
    await setId();
    show(shared);
    if (location.search) {
      // An old link. Keep its text out of any further request to the server.
      history.replaceState(null, '', `/${await encodeShare(shared)}`);
    }
    return true;
  } catch {
    history.replaceState(null, '', location.pathname);
    toast('That link is damaged or incomplete, so it could not be opened.');
    return false;
  }
}

async function start(): Promise<void> {
  view.setWrap(settings.wrap);
  view.setHideUnchanged(settings.hideUnchanged);
  updateLayout();
  await recent.importOld();
  await restoreUnsaved();
  if (await openAddress()) return;
  let previous: string | null = null;
  try {
    previous = sessionStorage.getItem('diffit:id');
  } catch {}
  const saved = previous ? await recent.find(previous) : undefined;
  // Something may have been pasted while storage was being read.
  if (saved && view.isEmpty('a') && view.isEmpty('b')) {
    await reopen(saved);
    return;
  }
  await setId();
  if (!narrow.matches && document.activeElement === document.body) view.a.focus();
}

addEventListener('hashchange', openAddress);
start();
if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js').catch(() => {});
