import { type CompareOptions, type Comparison, compareTexts } from './compare.ts';
import type { WorkerRequest } from './worker.ts';

/**
 * Texts up to this many characters are compared within the keystroke that
 * changed them. That takes a few milliseconds, and nothing flickers.
 */
const INLINE_LIMIT = 300_000;

/** Runs comparisons, and moves the long ones off the main thread. */
export class Comparer {
  private worker: Worker | undefined;
  private latest = 0;
  private busy = false;
  private awaited = false;
  private queued: WorkerRequest | undefined;
  private running: WorkerRequest | undefined;
  private readonly onResult: (comparison: Comparison) => void;

  constructor(onResult: (comparison: Comparison) => void) {
    this.onResult = onResult;
  }

  /** Returns the result at once if the texts are short, and reports it later if not. */
  compare(a: string, b: string, options: CompareOptions): Comparison | null {
    this.latest++;
    this.queued = undefined;
    this.awaited = false;
    if (a.length + b.length <= INLINE_LIMIT) return compareTexts(a, b, options);
    this.awaited = true;
    this.queued = { id: this.latest, a, b, options };
    this.next();
    return null;
  }

  /** Whether a result is still to come. */
  get isBusy(): boolean {
    return this.awaited;
  }

  /** Forget anything still running. */
  cancel(): void {
    this.latest++;
    this.awaited = false;
    this.queued = undefined;
  }

  /** One request at a time, and only ever the newest: typing outruns a big diff. */
  private next(): void {
    if (this.busy || !this.queued) return;
    if (!this.worker) {
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      this.worker.addEventListener('message', ({ data }) => {
        this.busy = false;
        if (data.id === this.latest) {
          this.awaited = false;
          this.onResult(data.comparison);
        }
        this.next();
      });
      this.worker.addEventListener('error', () => this.onWorkerFailed());
    }
    this.busy = true;
    this.running = this.queued;
    this.worker.postMessage(this.queued);
    this.queued = undefined;
  }

  /**
   * The worker's file can be missing, for example in a tab that stayed open
   * while a new version replaced it. A slow answer is better than none.
   */
  private onWorkerFailed(): void {
    const request = this.queued ?? this.running;
    this.worker?.terminate();
    this.worker = undefined;
    this.busy = false;
    this.queued = undefined;
    if (!this.awaited || !request) return;
    this.awaited = false;
    this.onResult(compareTexts(request.a, request.b, request.options));
  }
}
