/**
 * Recent comparisons, in IndexedDB. Unlike localStorage it holds large texts
 * and does not block the page while it saves them.
 *
 * Every function here resolves even when storage is blocked or full. Losing
 * the list is not a reason to interrupt a comparison.
 */
export interface Saved {
  id: string;
  a: string;
  b: string;
  nameA?: string;
  nameB?: string;
  language?: string;
  /** Milliseconds since 1970, updated on every save. */
  at: number;
}

const MOST = 30;
/** Characters in one comparison. Larger ones are not kept. */
const LARGEST = 10_000_000;

let database: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('diffit', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('comparisons', { keyPath: 'id' }).createIndex('at', 'at');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | undefined> {
  try {
    const store = (await open()).transaction('comparisons', mode).objectStore('comparisons');
    const request = action(store);
    return await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } catch {
    return undefined;
  }
}

export async function save(comparison: Saved): Promise<void> {
  if (comparison.a.length + comparison.b.length > LARGEST) return;
  await run('readwrite', (store) => store.put(comparison));
  const keys = await run('readonly', (store) => store.index('at').getAllKeys());
  // The index is sorted by time, so the oldest come first.
  for (const key of keys?.slice(0, -MOST) ?? [])
    await run('readwrite', (store) => store.delete(key));
}

export const find = (id: string) => run<Saved | undefined>('readonly', (store) => store.get(id));

export const remove = (id: string) => run('readwrite', (store) => store.delete(id));

export const removeAll = () => run('readwrite', (store) => store.clear());

export async function list(): Promise<Saved[]> {
  const all = (await run<Saved[]>('readonly', (store) => store.index('at').getAll())) ?? [];
  return all.reverse();
}

/** Move what version 2 kept in localStorage, and leave no copy behind there. */
export async function importOld(): Promise<void> {
  try {
    const raw = localStorage.getItem('recent-diffs-storage');
    if (raw) {
      const { state } = JSON.parse(raw);
      for (const old of state.recentDiffs.slice(0, MOST).reverse()) {
        await save({
          id: old.id,
          a: String(old.leftContent),
          b: String(old.rightContent),
          language: old.syntax === 'text' ? undefined : old.syntax,
          at: Date.parse(old.createdAt) || 0,
        });
      }
    }
  } catch {
    // Unreadable data from an old version is not worth keeping.
  }
  try {
    localStorage.removeItem('recent-diffs-storage');
    localStorage.removeItem('diff-storage');
  } catch {}
}
