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
  /** Whether the list of recent comparisons has it as well. */
  isSaved?: boolean;
  /** Whether it was about to get there. */
  isWaiting?: boolean;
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
const SAFE_SESSION = 1_000_000;
const PREFIX = 'diffit:work:';

const newId = () => crypto.randomUUID();
const sizeOf = ({ a, b }: Work) => a.length + b.length;

export class Tab {
  /** Empty until the page knows what it is about to show. */
  id = '';
  private at = 0;
  private timer = 0;
  private isSaved = false;
  private isInSession = false;
  private release = () => {};
  /** Whether `id` is ours. Nothing may be saved under it before that is known. */
  private claimed = Promise.resolve(true);
  private readonly earlier = new Map<string, Work>();
  private readonly screen: Screen;

  constructor(screen: Screen) {
    this.screen = screen;
    // A phone or a browser short of memory can end a hidden page without notice.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.keepInSession();
    });
    addEventListener('pagehide', () => {
      this.keepInSession();
      // What Back and Forward lead to, as far as it is nowhere else and there is room.
      for (const work of [...this.earlier.values()].reverse())
        if (!work.isSaved && sizeOf(work) <= LARGEST_SESSION) this.toSession(work);
      this.release();
    });
    addEventListener('pageshow', ({ persisted }) => {
      if (persisted) this.claim();
    });
  }

  /** Work on a comparison from here on: a new one, or one that `find` returned. */
  begin(work: Partial<Work> = {}): void {
    clearTimeout(this.timer);
    this.timer = 0;
    this.id = work.id ?? newId();
    this.at = work.at ?? Date.now();
    this.isSaved = work.isSaved ?? false;
    this.isInSession = false;
    this.remember();
    this.claim();
  }

  /** The text on screen changed. */
  edited(): void {
    this.at = Date.now();
    this.isSaved = false;
    this.removeFromSession(this.id);
    this.isInSession = false;
    this.saveSoon();
  }

  /** Call before showing something else, so that the Back button can return to this. */
  leave(): void {
    if (!this.id) return;
    const work = this.work();
    if (work.isWaiting) {
      this.claimed.then((isOurs) => this.store(isOurs ? work : { ...work, id: newId() }));
      work.isSaved = this.screen.keeps();
      work.isWaiting = false;
    }
    this.earlier.delete(this.id);
    this.earlier.set(this.id, work);
    if (this.earlier.size > 10) this.earlier.delete(this.earlier.keys().next().value!);
  }

  /** The latest version of a comparison this tab or the list knows. */
  async find(id: string): Promise<Work | undefined> {
    const saved = await recent.find(id);
    const known = [
      this.earlier.get(id),
      this.fromSession(id),
      saved && { ...saved, isSaved: true },
    ];
    return known.filter((x) => x !== undefined).sort((x, y) => y.at - x.at)[0];
  }

  /** What this tab worked on last, for an address that does not say. */
  get lastId(): string | undefined {
    try {
      return sessionStorage.getItem('diffit:id') ?? undefined;
    } catch {
      return undefined;
    }
  }

  /** Put it in the list now instead of in a moment. */
  async save(): Promise<void> {
    await this.claimed;
    clearTimeout(this.timer);
    this.timer = 0;
    const work = this.work();
    const isSaved = await this.store(work);
    if (this.id !== work.id || this.at !== work.at) return;
    this.isSaved = isSaved;
    this.guard();
  }

  private async store({ isSaved, isWaiting, ...work }: Work): Promise<boolean> {
    if (!this.screen.keeps()) return false;
    if (work.a !== '' || work.b !== '') return recent.save(work);
    // Emptying both sides by hand means not wanting this text around.
    await recent.remove(work.id);
    return true;
  }

  saveSoon(): void {
    this.guard();
    clearTimeout(this.timer);
    // Saving a long text takes a moment itself, so do that less often.
    this.timer = window.setTimeout(() => this.save(), 600 + this.screen.size() / 20_000);
  }

  /** Whether the last edit still has to get to the list. */
  get isWaiting(): boolean {
    return this.timer !== 0;
  }

  /** The user deleted one from the list, or all. What is on screen stays there. */
  forget(id?: string): void {
    if (id) {
      this.earlier.delete(id);
      this.removeFromSession(id);
    } else {
      this.earlier.clear();
      this.clearSession();
    }
    if (id && id !== this.id) return;
    this.isSaved = false;
    this.isInSession = false;
    this.guard();
  }

  private work(): Work {
    return {
      ...this.screen.read(),
      id: this.id,
      at: this.at,
      isSaved: this.isSaved,
      isWaiting: this.timer !== 0,
    };
  }

  /* The session */

  private keepInSession(): boolean {
    if (!this.id || this.isInSession) return true;
    if (this.screen.size() > LARGEST_SESSION) return false;
    const work = this.work();
    this.isInSession = this.toSession(work);
    if (!this.isInSession) {
      // What the tab showed earlier matters less than what it shows now.
      this.clearSession();
      this.isInSession = this.toSession(work);
    }
    return this.isInSession;
  }

  private toSession(work: Work): boolean {
    try {
      sessionStorage.setItem(PREFIX + work.id, JSON.stringify(work));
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
    if (!this.isSaved && this.screen.size() > SAFE_SESSION)
      addEventListener('beforeunload', this.onLeaving);
    else removeEventListener('beforeunload', this.onLeaving);
  }

  private readonly onLeaving = (event: BeforeUnloadEvent) => {
    if (!this.keepInSession()) event.preventDefault();
  };

  /* One tab per comparison */

  /** Note in the browser's history, and for a reload, which comparison this is. */
  private remember(): void {
    history.replaceState({ id: this.id }, '');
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
      this.id = newId();
      this.isSaved = false;
      this.isInSession = false;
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
