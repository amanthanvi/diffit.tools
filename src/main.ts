import { placeholder } from '@codemirror/view';
import { EXAMPLE } from './app/example.ts';
import {
  download,
  print,
  rawTexts,
  readTextFile,
  type Source,
  sourceDifferences,
  type TextFile,
  UnreadableFile,
} from './app/files.ts';
import * as recent from './app/recent.ts';
import { loadSettings, SETTINGS_KEY, saveSetting } from './app/settings.ts';
import {
  decodeOldShare,
  decodeShare,
  encodeShare,
  LONG_LINK,
  LONGEST_LINK,
  type SharedComparison,
  Unavailable,
} from './app/share.ts';
import { Tab, type Work } from './app/tab.ts';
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

const onScreen = (): SharedComparison => ({
  a: view.text('a'),
  b: view.text('b'),
  sources: { a: view.source('a'), b: view.source('b') },
  language: chosenLanguage,
});

const tab = new Tab({
  read: onScreen,
  size: () => view.a.state.doc.length + view.b.state.doc.length,
  keeps: () => loadSettings(settings).keep,
  isInAddress: () => location.hash.startsWith('#d='),
});

/** Counts what was asked for, so that a slow answer can't replace a newer one. */
let requests = 0;
/** Counts the comparisons this page showed, for what is meant for one of them. */
let opened = 0;

function onEdit(): void {
  // Something still being opened must not replace what the user just typed.
  requests++;
  if (!tab.id) tab.begin();
  // The address no longer describes what is on screen.
  clearAddress();
  tab.edited();
  updateLanguage();
}

function clearAddress(): void {
  if (location.hash || location.search) history.replaceState(history.state, '', location.pathname);
}

function show(comparison: SharedComparison): void {
  // Links and saved comparisons from version 2 call plain text a language.
  const { language } = comparison;
  chosenLanguage = language === 'text' ? language : language && languageOfId(language);
  pastedLanguage = undefined;
  $<HTMLSelectElement>('#language').value = chosenLanguage ?? '';
  view.load(comparison, comparison.sources ?? { a: {}, b: {} });
  updateLanguage();
  if (narrow.matches) setTab(view.isEmpty('a') ? 'a' : view.isEmpty('b') ? 'b' : 'inline');
}

/** Show something else in this tab. */
function open(work: SharedComparison & Partial<Work>): void {
  requests++;
  if (tab.id) opened++;
  if (work.id !== tab.id) tab.leave();
  tab.begin(work);
  show(work);
  if (work.isWaiting) tab.saveSoon();
}

/**
 * Show what the address and the browser's history ask for: when the page opens,
 * after a click on Back or Forward, and when a link is opened in this tab.
 */
async function openAddress(): Promise<void> {
  let request = ++requests;
  const isStart = !tab.id;
  const id: string | undefined = history.state?.id;

  try {
    const link = (await decodeShare(location.hash)) ?? (await decodeOldShare(location.search));
    if (request !== requests) return;
    if (link) {
      // The entry says which comparison it showed. That one can have changed since,
      // here or in another tab, and then the link is a comparison of its own.
      const known = id && (id === tab.id ? onScreen() : tab.recall(id));
      const isSame = known && known.a === link.a && known.b === link.b;
      if (!isSame) open(link);
      else if (id !== tab.id) open(known);
      // An old link. Keep its text out of any further request to the server.
      if (location.search) {
        const address = `/${await encodeShare(link)}`;
        if (location.search) history.replaceState(history.state, '', address);
      }
      return;
    }
  } catch (error) {
    if (request !== requests) return;
    if (error instanceof Unavailable) {
      toast('Opening this link needs a connection. Reload the page once you have one.');
      // This address belongs to the link. Back leads to what was here before.
      open({ id, a: '', b: '' });
      return;
    }
    clearAddress();
    toast('That link is damaged or incomplete, so it could not be opened.');
  }

  if (id && id === tab.id) return;
  const wanted = id ?? (isStart ? tab.lastId : undefined);
  // What the tab remembers is there at once. The list can take a moment, and is
  // only newer if another tab worked on the same comparison since.
  const own = wanted ? tab.recall(wanted) : undefined;
  if (own) {
    open(own);
    request = requests;
  }
  const work = wanted ? await tab.find(wanted) : undefined;
  if (request !== requests || (own && (work?.at ?? 0) <= own.at)) return;
  if (work) open(work);
  else if (isStart) {
    tab.begin();
    if (!narrow.matches && document.activeElement === document.body) view.a.focus();
  } else if (id) open({ id, a: '', b: '' });
  // An address that means nothing here, such as "#top". Stay on this comparison.
  else history.replaceState({ id: tab.id }, '');
}

function startNew(): void {
  // An empty page has nothing to replace below, so there is no edit that would do this.
  requests++;
  opened++;
  tab.leave();
  clearAddress();
  tab.begin();
  chosenLanguage = undefined;
  pastedLanguage = undefined;
  $<HTMLSelectElement>('#language').value = '';
  // As an edit, so that undo brings the text back even with the list turned off.
  view.replace({ a: { text: '' }, b: { text: '' } });
  updateLanguage();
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

  const removedLines = comparison?.removed === 1 ? 'line' : 'lines';
  const announcement = current
    ? `Change ${changes.indexOf(current) + 1} of ${changes.length}, line ${current.b0 + 1}`
    : changes.length > 0
      ? `${total}, ${comparison!.removed} ${removedLines} removed, ${comparison!.added} added`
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
  const hidden = differencesBesidesText();
  if (hidden.length > 0)
    return `Only ${hidden.join(' and ')} ${hidden.at(-1) === 'the encoding' ? 'differs' : 'differ'}.`;
  if (view.source('a').lineEnding === 'mixed' && view.source('b').lineEnding === 'mixed')
    return 'No differences in the text. Both files mix line endings, which are not compared.';
  return 'No differences.';
}

const differencesBesidesText = () => sourceDifferences(view.source('a'), view.source('b'));

let notesTimer = 0;

/** The details that depend on the whole text can wait until typing pauses. */
function updateNotes(): void {
  clearTimeout(notesTimer);
  notesTimer = window.setTimeout(() => {
    for (const side of ['a', 'b'] as const) {
      const head = $(`.head[data-side="${side}"]`);
      const { encoding, lineEnding } = view.source(side);
      const different = differencesBesidesText();
      // Mixed ones can differ from line to line, so they are always worth a note.
      const hasNote = different.includes('the line endings') || lineEnding === 'mixed';
      head.querySelector('.note')!.textContent = [
        different.includes('the encoding') && encoding,
        hasNote && `${lineEnding === 'mixed' ? 'Mixed' : lineEnding} line endings`,
      ]
        .filter(Boolean)
        .join(', ');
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

/** The file last chosen for each side. Reading an earlier one can take longer. */
const chosenFile: Partial<Record<Side, File>> = {};

async function openFiles(files: Iterable<File>, first: Side): Promise<void> {
  const [one, two, ...others] = files;
  if (!one) return;
  // Two files at once are the two sides, whichever side they landed on.
  const wanted: [Side, File][] = two
    ? [
        ['a', one],
        ['b', two],
      ]
    : [[first, one]];
  for (const [side, file] of wanted) chosenFile[side] = file;
  const before = { a: view.a.state.doc, b: view.b.state.doc };
  const texts: Partial<Record<Side, TextFile>> = {};
  const target = opened;
  const problems: string[] = [];
  for (const [side, file] of wanted) {
    if (chosenFile[side] !== file) continue;
    try {
      texts[side] = await readTextFile(file);
    } catch (error) {
      if (chosenFile[side] !== file) continue;
      problems.push(
        error instanceof UnreadableFile ? error.message : 'That file could not be read.',
      );
    }
  }
  // Nobody waits for a file they have replaced since.
  if (wanted.every(([side, file]) => chosenFile[side] !== file)) return;
  if (target !== opened) {
    toast('Another comparison is open now, so the file was not added to it.');
    return;
  }
  for (const [side, file] of wanted) {
    if (!texts[side]) continue;
    const isWanted = chosenFile[side] === file;
    if (isWanted && view[side].state.doc === before[side]) continue;
    delete texts[side];
    if (isWanted)
      problems.push(
        `${file.name} was not opened, because the text changed while it was being read.`,
      );
  }
  if (others.length > 0) problems.push('Only the first two files are compared.');
  if (problems.length > 0) toast(problems.join(' '));
  if (!texts.a && !texts.b) return;
  view.replace(texts);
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
  view.replace({ [side]: { text: text.replace(/\r\n?/g, '\n') } });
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
  const request = requests;
  const hash = await encodeShare(onScreen());
  if (hash.length > LONGEST_LINK) {
    toast('This comparison is too long for a link. Export it instead.');
    return;
  }
  const url = `${location.origin}/${hash}`;
  let isCopied = true;
  try {
    await copy(Promise.resolve(url));
  } catch {
    isCopied = false;
  }
  // The text can have changed by now, and the address must not say otherwise.
  const isCurrent = request === requests;
  if (isCurrent) history.replaceState(history.state, '', url);
  if (!isCopied) {
    toast(
      isCurrent
        ? 'The link is in the address bar. This browser did not allow copying it.'
        : 'This browser did not allow copying the link.',
    );
    return;
  }
  toast(
    url.length > LONG_LINK
      ? `Link copied. It is ${url.length.toLocaleString()} characters long, which some apps cut off.`
      : 'Link copied. Both texts are inside it.',
  );
}

/** The patch, or null after telling why there is none. */
function makePatch(): string | null {
  const { a, b, sources } = onScreen();
  try {
    const raw = rawTexts({ a, b }, sources!);
    const patch = toPatch(raw.a, raw.b, {
      nameA: sources!.b.name ?? sources!.a.name ?? 'file.txt',
    });
    if (patch) return patch;
    toast('The files are identical, so there is nothing to put in a patch.');
  } catch (error) {
    if (!(error instanceof UnreadableFile)) throw error;
    toast(error.message);
  }
  return null;
}

async function exportAs(kind: string): Promise<void> {
  const [nameA, nameB] = [view.source('a').name, view.source('b').name];
  const base = (nameB ?? nameA ?? 'comparison').replace(/[\\/:*?"<>|]/g, '-');
  if (kind === 'copy' || kind === 'patch') {
    const patch = makePatch();
    if (!patch) return;
    if (kind === 'patch') download(`${base}.patch`, 'text/x-patch', patch);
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

const imported = recent.importOld(settings.keep);

async function emptyRecent(): Promise<void> {
  tab.forget();
  await recent.removeAll();
  tab.checkList();
}

async function renderRecent(): Promise<void> {
  await imported;
  await tab.saveAll();
  const all = await recent.list();
  $('#recent-list').replaceChildren(
    ...all.map((saved) => {
      const item = document.createElement('li');
      const openButton = item.appendChild(document.createElement('button'));
      openButton.type = 'button';
      openButton.className = 'item';
      openButton.ariaCurrent = saved.id === tab.id ? 'true' : null;
      const title = openButton.appendChild(document.createElement('span'));
      title.className = 'title';
      title.textContent = saved.title;
      const time = openButton.appendChild(document.createElement('span'));
      time.className = 'time';
      time.textContent = saved.id === tab.id ? 'open' : age(saved.at);
      openButton.addEventListener('click', async () => {
        $('#recent-menu').hidePopover();
        if (saved.id === tab.id) return;
        const request = ++requests;
        const work = await tab.find(saved.id);
        if (!work || request !== requests) return;
        clearAddress();
        open(work);
      });
      const deleteButton = item.appendChild(document.createElement('button'));
      deleteButton.type = 'button';
      deleteButton.className = 'button small icon-only';
      deleteButton.ariaLabel = `Delete ${saved.title}`;
      deleteButton.title = 'Delete';
      deleteButton.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close" /></svg>';
      deleteButton.addEventListener('click', async () => {
        const index = [...$('#recent-list').children].indexOf(item);
        tab.forget(saved.id);
        await recent.remove(saved.id);
        tab.checkList();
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
press('#example', () => open(EXAMPLE));
press('#previous', () => view.step(-1));
press('#next', () => view.step(1));
press('#share', share);
press('#swap', () => {
  const { a, b, sources } = onScreen();
  view.replace({ a: { text: b, source: sources!.b }, b: { text: a, source: sources!.a } });
});
press('#clear-recent', async () => {
  await emptyRecent();
  await renderRecent();
  // The button is gone now, and would take the focus with it.
  input('keep').focus();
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
          const target = opened;
          const text = await navigator.clipboard.readText();
          if (target === opened) fill(side, text);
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
      case 'format': {
        const texts: Partial<Record<Side, { text: string; source: Source }>> = {};
        for (const each of ['a', 'b'] as const) {
          const text = formatJson(view.text(each));
          if (text !== null && text !== view.text(each))
            texts[each] = { text, source: view.source(each) };
        }
        view.replace(texts);
        break;
      }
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
    saveSetting(settings, name, input(name).checked);
    apply(settings[name]);
  });
};
checkbox('wrap', (on) => view.setWrap(on));
checkbox('hideUnchanged', (on) => view.setHideUnchanged(on));
checkbox('keep', async (on) => {
  if (on) await tab.startList();
  else await emptyRecent();
  renderRecent();
});
// Turned off or emptied in one tab counts in all of them.
addEventListener('storage', ({ key }) => {
  if (key === recent.EMPTIED_KEY) tab.forget();
  if (key !== SETTINGS_KEY && key !== null) return;
  settings.keep = loadSettings(settings).keep;
  input('keep').checked = settings.keep;
});

for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="view"]')) {
  radio.checked = radio.value === settings.view;
  radio.addEventListener('change', () => {
    saveSetting(settings, 'view', radio.value as 'split' | 'inline');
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
  if (!tab.isWaiting && (await recent.find(tab.id))) tab.save();
});

const theme = $<HTMLSelectElement>('#theme');
theme.value = settings.theme;
theme.addEventListener('change', () => {
  saveSetting(settings, 'theme', theme.value as typeof settings.theme);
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
    if (!view.isEmpty('a') && !view.isEmpty('b')) action = () => exportAs('print');
  } else if (key === 'F7') action = () => view.step(shiftKey ? -1 : 1);
  else if (altKey && !shiftKey && !ctrlKey && !metaKey) {
    // On a select, these keys open its list.
    if (event.target instanceof HTMLSelectElement) return;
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

view.setWrap(settings.wrap);
view.setHideUnchanged(settings.hideUnchanged);
updateLayout();
openAddress();
addEventListener('popstate', openAddress);
addEventListener('hashchange', openAddress);
if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js').catch(() => {});
