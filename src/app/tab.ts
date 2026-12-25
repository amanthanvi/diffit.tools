import * as recent from './recent.ts';
import type { SharedComparison } from './share.ts';

/**
 * What this tab is working on, and how it gets that back.
 *
 * The user's text is in up to three places, and the latest one counts:
 * - The list of recent comparisons, unless that is turned off.
 * - The tab's session, for a reload and for the Back button after leaving the
 *   site. It is written when the page goes out of sight and disappears with the
 *   tab. The next edit deletes it, so it is never out of date.
 * - Memory, for what the tab showed before it opened a link.
 *
 * Every entry in the browser's history says which comparison it showed.
 */
export interface Work extends recent.Saved {
  /** Whether the list has it as well. */
  isSaved?: boolean;
  /** Whether it still has to get there. */
  isWaiting?: boolean;
  /** What the browser's history calls it, if that id turned out to be another tab's. */
  alias?: string;
}

/** What is on screen. */
export interface Screen {
  read: () => SharedComparison;
  /** In characters. Unlike `read`, cheap enough for every keystroke. */
  size: () => number;
  /** Whether the user wants a list of recent comparisons. */
  keeps: () => boolean;
}

/** Browsers allow a tab about 5 million characters. */
const LARGEST_SESSION = 5_000_000;
/** Below this it is certain to fit. */
const SAFE_SESSION = 500_000;
const LARGEST_MEMORY = 100_000_000;
const PREFIX = 'diffit:work:';

const newId = () => crypto.randomUUID();
const sizeOf = ({ a, b }: Work) => a.length + b.length;

export class Tab {
  /** Empty until the page knows what it is about to show. */
  id = '';
  /** When what is on screen was last edited. No two versions share a time. */
  private at = 0;
  private timer = 0;
  /** Whether the last edit still has to get to the list. True until it is there. */
  isWaiting = false;
  private isSaved = false;
  /** The version that was last written to the session. */
  private sessionAt = 0;
  private release = () => {};
  /** Whether `id` is ours. Nothing may be saved under it before that is known. */
  private claimed = Promise.resolve(true);
  /** What Back and Forward lead to, by the id that the browser's history has for it. */
  private readonly earlier = new Map<string, Work>();
  private readonly screen: Screen;
  /** Saving that goes on in the background. */
  private saving: Promise<unknown> = Promise.resolve();

  constructor(screen: Screen) {
    this.screen = screen;
    // A phone or a browser short of memory can end a hidden page without notice.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.checkList();
        return;
      }
      this.keepAll();
      // There may be no later.
      if (this.isWaiting) this.save();
    });
    addEventListener('focus', () => this.checkList());
    addEventListener('pagehide', () => {
      this.keepAll();
      this.release();
    });
    addEventListener('pageshow', ({ persisted }) => {
      if (!persisted) return;
      this.claim();
      this.checkList();
    });
    this.saving = this.saveLeftovers();
  }

  /** Work on a comparison from here on: a new one, or one that this class returned. */
  begin(work: Partial<Work> = {}): void {
    this.stopWaiting();
    this.id = work.id ?? newId();
    this.at = work.at ?? Date.now();
    this.isSaved = false;
    this.sessionAt = 0;
    // From here on, only what is on screen counts.
    this.earlier.delete(work.alias ?? this.id);
    if (work.alias) this.removeFromSession(work.alias);
    this.remember();
    this.claim();
    this.checkList();
  }

  /** The text on screen changed. */
  edited(): void {
    this.at = Math.max(Date.now(), this.at + 1);
    this.isSaved = false;
    this.removeFromSession(this.id);
    // After a click on Back, an edit can come before what Back leads to is there.
    if (history.state?.id !== this.id) this.remember();
    this.saveSoon();
  }

  /** Call before showing something else, so that the Back button can return to this. */
  leave(): void {
    if (!this.id) return;
    const work = this.work();
    this.stopWaiting();
    if (work.isWaiting) this.saving = Promise.all([this.saving, this.saveEarlier(work)]);
    this.earlier.delete(work.id);
    this.earlier.set(work.id, work);
    let size = 0;
    for (const [id, other] of [...this.earlier].reverse()) {
      size += sizeOf(other);
      if (size > LARGEST_MEMORY && other !== work) this.earlier.delete(id);
    }
  }

  private async saveEarlier(work: Work): Promise<void> {
    if (!(await this.claimed)) {
      work.alias = work.id;
      work.id = newId();
    }
    if (!(await this.store(work))) return;
    work.isSaved = true;
    work.isWaiting = false;
  }

  /** What the last page in this tab had no time to put in the list. */
  private async saveLeftovers(): Promise<void> {
    try {
      for (const key of Object.keys(sessionStorage)) {
        if (!key.startsWith(PREFIX)) continue;
        const id = key.slice(PREFIX.length);
        const work = this.recall(id);
        // The one that is on screen by now takes care of itself.
        if (!work?.isWaiting || !(await this.store(work)) || id === this.id) continue;
        if (this.fromSession(id)?.at === work.at)
          this.toSession(id, { ...work, isSaved: true, isWaiting: false });
      }
    } catch {}
  }

  /** What this tab itself remembers of a comparison. Needs no waiting. */
  recall(id: string): Work | undefined {
    const [x, y] = [this.earlier.get(id), this.fromSession(id)];
    const work = x && y ? (x.at >= y.at ? x : y) : (x ?? y);
    // It was waiting to be saved, and then the user emptied the list.
    if (work && work.at <= recent.emptiedAt()) work.isWaiting = false;
    return work;
  }

  /** The latest version of a comparison, from this tab or the list. */
  async find(id: string): Promise<Work | undefined> {
    const saved = await recent.find(this.recall(id)?.id ?? id);
    const own = this.recall(id);
    return saved && saved.at > (own?.at ?? -1) ? saved : own;
  }

  /** What this tab worked on last, for an address that does not say. */
  get lastId(): string | undefined {
    try {
      return sessionStorage.getItem('diffit:id') ?? undefined;
    } catch {
      return undefined;
    }
  }

  /** Put everything in the list that still has to get there. */
  async saveAll(): Promise<void> {
    if (this.isWaiting) await this.save();
    await this.saving;
  }

  /** The user turned the list on. Start it with what is on screen, however old that is. */
  async startList(): Promise<void> {
    this.at = Math.max(this.at, Date.now(), recent.emptiedAt() + 1);
    await this.save();
  }

  /** Put what is on screen in the list now instead of in a moment. */
  async save(): Promise<void> {
    await this.claimed;
    clearTimeout(this.timer);
    this.isWaiting = true;
    const work = this.work();
    const isSaved = await this.store(work);
    if (this.id !== work.id || this.at !== work.at) return;
    this.isSaved = isSaved;
    this.isWaiting = !isSaved && this.screen.keeps();
    // Without the list, the session is all there is if the browser crashes. And
    // a copy that is there already may still say that it has to be saved.
    if (!isSaved || this.isInSession) this.keepInSession(true);
    this.guard();
  }

  private async store({ isSaved, isWaiting, alias, ...work }: Work): Promise<boolean> {
    if (!this.screen.keeps() || work.at <= recent.emptiedAt()) return false;
    if (work.a !== '' || work.b !== '') return recent.save(work);
    // Emptying both sides by hand means not wanting this text around.
    await recent.remove(work.id);
    return true;
  }

  saveSoon(): void {
    this.guard();
    clearTimeout(this.timer);
    this.isWaiting = true;
    // Saving a long text takes a moment itself, so do that less often.
    this.timer = window.setTimeout(() => this.save(), 600 + this.screen.size() / 20_000);
  }

  private stopWaiting(): void {
    clearTimeout(this.timer);
    this.isWaiting = false;
  }

  /** The user deletes one from the list, or all. What is on screen stays there. */
  forget(id?: string): void {
    if (id) {
      this.earlier.delete(id);
      this.removeFromSession(id);
    } else {
      this.earlier.clear();
      this.clearSession();
    }
    if (!id || id === this.id) {
      this.stopWaiting();
      this.isSaved = false;
    }
    this.guard();
  }

  /** The user can delete what this tab had saved, here or in another tab, and so can the browser. */
  async checkList(): Promise<void> {
    const { id, at } = this;
    if (!id) return;
    const isSaved = await recent.has(id, at);
    if (this.id !== id || this.at !== at) return;
    this.isSaved = isSaved;
    this.guard();
  }

  private work(): Work {
    return {
      ...this.screen.read(),
      id: this.id,
      at: this.at,
      isSaved: this.isSaved,
      // What is typed while there is no list does not belong in a later one.
      isWaiting: this.isWaiting && this.screen.keeps(),
    };
  }

  /* The session */

  /** Asks the session itself, because the browser can empty it at any time. */
  private get isInSession(): boolean {
    try {
      return this.sessionAt === this.at && PREFIX + this.id in sessionStorage;
    } catch {
      return false;
    }
  }

  private keepInSession(isOutdated = false): boolean {
    if (!this.id || (this.isInSession && !isOutdated)) return true;
    if (this.screen.size() > LARGEST_SESSION) return false;
    const work = this.work();
    let isKept = this.toSession(this.id, work);
    if (!isKept) {
      // What the tab showed earlier matters less than what it shows now.
      this.clearSession();
      isKept = this.toSession(this.id, work);
    }
    this.sessionAt = isKept ? this.at : 0;
    return isKept;
  }

  /** Tells whether everything will still be there after the page is gone. */
  private keepAll(): boolean {
    let isKept = this.keepInSession() || this.isSaved;
    // The latest first, in case there is no room for all.
    for (const [id, work] of [...this.earlier].reverse())
      if (!work.isSaved && !this.toSession(id, work)) isKept = false;
    return isKept;
  }

  private toSession(id: string, work: Work): boolean {
    if (sizeOf(work) > LARGEST_SESSION) return false;
    try {
      sessionStorage.setItem(PREFIX + id, JSON.stringify(work));
      return true;
    } catch {
      return false;
    }
  }

  private fromSession(id: string): Work | undefined {
    try {
      return JSON.parse(sessionStorage.getItem(PREFIX + id) ?? 'null') ?? undefined;
    } catch {
      return undefined;
    }
  }

  private clearSession(): void {
    try {
      for (const key of Object.keys(sessionStorage))
        if (key.startsWith(PREFIX)) sessionStorage.removeItem(key);
    } catch {}
  }

  private removeFromSession(id: string): void {
    try {
      sessionStorage.removeItem(PREFIX + id);
    } catch {}
  }

  /** Let the browser ask before it discards a text that fits nowhere. */
  private guard(): void {
    let unsaved = this.isSaved ? 0 : this.screen.size();
    for (const work of this.earlier.values()) if (!work.isSaved) unsaved += sizeOf(work);
    if (unsaved > SAFE_SESSION) addEventListener('beforeunload', this.onLeaving);
    else removeEventListener('beforeunload', this.onLeaving);
  }

  private readonly onLeaving = (event: BeforeUnloadEvent) => {
    if (!this.keepAll()) event.preventDefault();
  };

  /* One tab per comparison */

  /** Note in the browser's history, and for a reload, which comparison this is. */
  private remember(): void {
    if (history.state?.id !== this.id) history.replaceState({ id: this.id }, '');
    try {
      sessionStorage.setItem('diffit:id', this.id);
    } catch {}
  }

  /**
   * Two tabs that save to one place would overwrite each other. That can happen
   * because a duplicated tab starts with a copy of the original's session. The
   * second one then carries on with a copy.
   */
  private claim(): void {
    const { id } = this;
    this.claimed = this.hold(id);
    this.claimed.then((isOurs) => {
      if (isOurs || this.id !== id) return;
      this.removeFromSession(id);
      this.id = newId();
      this.isSaved = false;
      this.remember();
      this.claim();
      // A link that nobody edited is not in the list either.
      if (!location.hash) this.saveSoon();
    });
  }

  /** False if another tab has it. */
  private hold(id: string): Promise<boolean> {
    this.release();
    if (!navigator.locks) return Promise.resolve(true);
    return new Promise((resolve) => {
      const released = new Promise<void>((done) => {
        this.release = done;
      });
      const held = () => {
        resolve(true);
        return released;
      };
      // After a reload, the page before this one can still be letting go of it.
      const signal = AbortSignal.timeout(500);
      navigator.locks.request(recent.lockName(id), { signal }, held).catch(() => resolve(false));
    });
  }
}
