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
}

const MOST = 50;
/** Characters in all of them together. */
const LARGEST = 100_000_000;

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

/** Tells whether the list has it now. A newer version there is never replaced. */
export async function save(comparison: Saved): Promise<boolean> {
  const { id, at, a, b } = comparison;
  const summary: Summary = { id, at, title: titleOf(comparison), size: a.length + b.length };
  let isNewest = true;
  try {
    await run('readwrite', (comparisons, summaries) => {
      const existing: IDBRequest<Summary | undefined> = summaries.get(id);
      existing.onsuccess = () => {
        isNewest = !existing.result || existing.result.at <= at;
        if (!isNewest) return;
        comparisons.put(comparison);
        summaries.put(summary);
      };
      return existing;
    });
  } catch {
    return false;
  }
  await trim();
  return isNewest;
}

/** Whether the list has this version of a comparison. */
export async function has(id: string, at: number): Promise<boolean> {
  try {
    const summary = await run<Summary | undefined>('readonly', (_, all) => all.get(id));
    return summary?.at === at && at > emptiedAt();
  } catch {
    return false;
  }
}

/** Drop the oldest ones, but never one that a tab is working on. */
async function trim(): Promise<void> {
  const all = await list(({ id }) => remove(id));
  const { held = [] } = (await navigator.locks?.query()) ?? {};
  const isOpen = new Set(held.map(({ name }) => name));
  let size = 0;
  for (const [index, summary] of all.entries()) {
    size += summary.size;
    if ((index >= MOST || size > LARGEST) && !isOpen.has(lockName(summary.id)))
      await remove(summary.id);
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

export async function remove(id: string): Promise<void> {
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
export async function list(onOutdated?: (summary: Summary) => void): Promise<Summary[]> {
  try {
    const all = await run<Summary[]>('readonly', (_, summaries) => summaries.getAll());
    const since = emptiedAt();
    if (onOutdated) for (const summary of all) if (summary.at <= since) onOutdated(summary);
    return all.filter(({ at }) => at > since).sort((x, y) => y.at - x.at);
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
      const isSaved = await save({
        // Never replace what was edited here in the meantime.
        id: (await find(id)) ? `${id}-${at}` : id,
        a: String(old.leftContent),
        b: String(old.rightContent),
        language: old.syntax === 'text' ? undefined : old.syntax,
        at,
      });
      if (!isSaved) return;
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
