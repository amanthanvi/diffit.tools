import type { SharedComparison } from './share.ts';

/**
 * Recent comparisons, in IndexedDB. Unlike localStorage it holds large texts
 * and does not block the page while it saves them.
 *
 * Nothing here throws when storage is blocked or full. Losing the list is not a
 * reason to interrupt a comparison.
 */
export interface Saved extends SharedComparison {
  id: string;
  /** When it was last edited, in milliseconds since 1970. */
  at: number;
}

/** What the list shows, kept apart so that opening it does not load every text. */
export interface Summary {
  id: string;
  at: number;
  title: string;
  /** In characters, both sides together. */
  size: number;
  /** Only a note that there was one, and that `at` is when it was deleted. */
  isDeleted?: boolean;
}

const MOST = 50;
/** Characters in all of them together. */
const LARGEST = 100_000_000;
/** How long a tab can stay away and still learn that something was deleted. */
const LONGEST_ABSENCE = 30 * 24 * 60 * 60 * 1000;

let database: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('diffit', 2);
    request.onupgradeneeded = () => {
      for (const name of request.result.objectStoreNames) request.result.deleteObjectStore(name);
      request.result.createObjectStore('comparisons', { keyPath: 'id' });
      request.result.createObjectStore('summaries', { keyPath: 'id' });
    };
    request.onsuccess = () => {
      // Happens when someone clears the site's data while it is open.
      request.result.onclose = () => {
        database = undefined;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
  return database;
}

/** Resolves once the data is really there. A second attempt gets a new connection. */
async function run<T>(
  mode: IDBTransactionMode,
  action: (comparisons: IDBObjectStore, summaries: IDBObjectStore) => IDBRequest<T>,
  isSecond = false,
): Promise<T> {
  try {
    const transaction = (await open()).transaction(['comparisons', 'summaries'], mode);
    const [comparisons, summaries] = ['comparisons', 'summaries'].map((name) =>
      transaction.objectStore(name),
    );
    const request = action(comparisons, summaries);
    return await new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch (error) {
    database = undefined;
    if (isSecond) throw error;
    return run(mode, action, true);
  }
}

/**
 * - `deleted`: the user deleted this comparison, or all, after this version.
 * - `conflict`: the list has a version that this one does not come from.
 */
export type Result = 'saved' | 'deleted' | 'conflict' | 'failed';

/**
 * Put a comparison in the list, in place of one of the versions it came from. It
 * never replaces any other, because that would be text that this tab has not seen.
 */
export async function save(comparison: Saved, cameFrom: number[] = []): Promise<Result> {
  const { id, at, a, b } = comparison;
  if (at <= emptiedAt()) return 'deleted';
  const isEmpty = a === '' && b === '';
  let result: Result = 'saved';
  try {
    await run('readwrite', (comparisons, summaries) => {
      const existing: IDBRequest<Summary | undefined> = summaries.get(id);
      existing.onsuccess = () => {
        const other = existing.result;
        result = 'saved';
        if (other?.isDeleted && other.at >= at) result = 'deleted';
        else if (other && !other.isDeleted && other.at > emptiedAt())
          if (other.at !== at && !cameFrom.includes(other.at)) result = 'conflict';
        if (result !== 'saved') return;
        // Emptying both sides by hand means not wanting this text around.
        if (isEmpty) comparisons.delete(id);
        else comparisons.put(comparison);
        const title = isEmpty ? '' : titleOf(comparison);
        summaries.put({ id, at, title, size: a.length + b.length, isDeleted: isEmpty });
      };
      return existing;
    });
  } catch {
    return 'failed';
  }
  if (result === 'saved') await trim();
  return result;
}

/** Whether the list has this version of a comparison. */
export async function has(id: string, at: number): Promise<boolean> {
  try {
    const summary = await run<Summary | undefined>('readonly', (_, all) => all.get(id));
    return summary?.at === at && !summary.isDeleted && at > emptiedAt();
  } catch {
    return false;
  }
}

/** Drop the oldest ones, but never one that a tab is working on. */
async function trim(): Promise<void> {
  const { held = [] } = (await navigator.locks?.query()) ?? {};
  const isOpen = new Set(held.map(({ name }) => name));
  const since = emptiedAt();
  let count = 0;
  let size = 0;
  for (const summary of await summaries()) {
    let isOld: boolean;
    if (summary.at <= since) isOld = true;
    else if (summary.isDeleted) isOld = summary.at < Date.now() - LONGEST_ABSENCE;
    else {
      count++;
      size += summary.size;
      isOld = (count > MOST || size > LARGEST) && !isOpen.has(lockName(summary.id));
    }
    if (isOld) await drop(summary.id);
  }
}

/** The lock that a tab holds for the comparison it works on. */
export const lockName = (id: string) => `diffit:${id}`;

export async function find(id: string): Promise<Saved | undefined> {
  try {
    const saved = await run<Saved | undefined>('readonly', (comparisons) => comparisons.get(id));
    return saved && saved.at > emptiedAt() ? saved : undefined;
  } catch {
    return undefined;
  }
}

/** The user does not want this one anymore. Leaves a note for tabs that still have it. */
export async function remove(id: string): Promise<void> {
  const note: Summary = { id, at: Date.now(), title: '', size: 0, isDeleted: true };
  try {
    await run('readwrite', (comparisons, summaries) => {
      comparisons.delete(id);
      return summaries.put(note);
    });
  } catch {}
}

async function drop(id: string): Promise<void> {
  try {
    await run('readwrite', (comparisons, summaries) => {
      comparisons.delete(id);
      return summaries.delete(id);
    });
  } catch {}
}

/** Changes when the list is emptied, which other tabs can listen for. */
export const EMPTIED_KEY = 'diffit:emptied';

/**
 * When the user last emptied the list. What is older does not belong there
 * anymore, even if it still is, because the page was closed too soon.
 */
export function emptiedAt(): number {
  try {
    return Number(localStorage.getItem(EMPTIED_KEY));
  } catch {
    return 0;
  }
}

export async function removeAll(): Promise<void> {
  try {
    localStorage.setItem(EMPTIED_KEY, String(Date.now()));
  } catch {}
  try {
    await run('readwrite', (comparisons, summaries) => {
      comparisons.clear();
      return summaries.clear();
    });
  } catch {}
}

/** Newest first. */
export async function list(): Promise<Summary[]> {
  const since = emptiedAt();
  return (await summaries()).filter(({ at, isDeleted }) => at > since && !isDeleted);
}

/** Everything that is stored, deleted or not. */
async function summaries(): Promise<Summary[]> {
  try {
    const all = await run<Summary[]>('readonly', (_, summaries) => summaries.getAll());
    return all.sort((x, y) => y.at - x.at);
  } catch {
    return [];
  }
}

function titleOf({ a, b, sources }: SharedComparison): string {
  const [nameA, nameB] = [sources?.a.name, sources?.b.name];
  if (nameA || nameB)
    return nameA && nameB && nameA !== nameB ? `${nameA}, ${nameB}` : (nameB ?? nameA)!;
  const firstLine = (text: string) => text.slice(0, 500).trim().split('\n')[0];
  return firstLine(b) || firstLine(a) || 'Blank lines';
}

interface OldComparison {
  id?: string;
  leftContent: string;
  rightContent: string;
  syntax: string;
  createdAt?: string;
}

const IMPORTED_KEY = 'diffit:imported';

/**
 * Move what version 2 kept in localStorage. Nothing is deleted there until it is
 * safe here. A tab that still runs version 2 can write all of it again, so this
 * can happen more than once, and then only what was edited since is new.
 */
export async function importOld(isWanted: boolean): Promise<void> {
  const now = Date.now();
  try {
    if (!isWanted) throw new Error('The list is turned off');
    const since = Math.max(Number(localStorage.getItem(IMPORTED_KEY)), emptiedAt());
    const stored = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null')?.state;
    const all: OldComparison[] = [...(stored('recent-diffs-storage')?.recentDiffs ?? [])];
    // The text that was on screen is usually in the list, but does not have to be.
    const last: OldComparison | undefined = stored('diff-storage');
    const isListed = all.some(
      (x) => x.leftContent === last?.leftContent && x.rightContent === last.rightContent,
    );
    if (last && !since && !isListed && (last.leftContent || last.rightContent)) all.push(last);
    for (const old of all) {
      const at = old.createdAt ? Date.parse(old.createdAt) || 0 : now;
      if (since && at <= since) continue;
      const id = old.id ?? 'version-2';
      const result = await save({
        // Never replace what was edited here in the meantime.
        id: (await find(id)) ? `${id}-${at}` : id,
        a: String(old.leftContent),
        b: String(old.rightContent),
        language: old.syntax === 'text' ? undefined : old.syntax,
        at,
      });
      if (result === 'failed') return;
    }
    if (all.length > 0) localStorage.setItem(IMPORTED_KEY, String(now));
  } catch {
    // Unreadable data from an old version is not worth keeping.
  }
  try {
    localStorage.removeItem('recent-diffs-storage');
    localStorage.removeItem('diff-storage');
  } catch {}
}
