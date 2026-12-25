/**
 * Longest-common-subsequence diff over sequences of integers.
 *
 * Callers intern whatever they are comparing (lines, words) to integers first,
 * so equality here is one machine comparison.
 */

/** 1 where an element has no counterpart on the other side. */
export interface Changed {
  a: Uint8Array;
  b: Uint8Array;
}

/**
 * How many edits the search may explore before it settles for a good split
 * instead of the best one. This bounds the worst case, two long documents with
 * little in common, to roughly linear time.
 */
const MIN_COST = 256;

export interface SequenceOptions {
  /**
   * Split at elements that occur exactly once on both sides before searching.
   * Good for lines: a unique line is a strong landmark, and matching braces and
   * blank lines first is what makes a diff read badly.
   */
  anchors?: boolean;
}

export function diffSequences(
  a: Int32Array,
  b: Int32Array,
  { anchors = false }: SequenceOptions = {},
): Changed {
  const changed = { a: new Uint8Array(a.length), b: new Uint8Array(b.length) };
  const search = new Search(a, b, changed);
  if (anchors) search.anchored(0, a.length, 0, b.length);
  else search.compare(0, a.length, 0, b.length);
  return changed;
}

class Search {
  private readonly a: Int32Array;
  private readonly b: Int32Array;
  private readonly changed: Changed;
  /** Furthest x reached on each diagonal, searching from the start and the end. */
  private forward = new Int32Array(0);
  private backward = new Int32Array(0);

  constructor(a: Int32Array, b: Int32Array, changed: Changed) {
    this.a = a;
    this.b = b;
    this.changed = changed;
  }

  /** Match unique common elements first, then search the gaps between them. */
  anchored(a0: number, a1: number, b0: number, b1: number): void {
    const { a, b } = this;
    let size = 0;
    for (const id of a) if (id >= size) size = id + 1;
    for (const id of b) if (id >= size) size = id + 1;
    const countA = new Int32Array(size);
    const countB = new Int32Array(size);
    const whereB = new Int32Array(size);

    const pending: [number, number, number, number][] = [[a0, a1, b0, b1]];
    while (pending.length > 0) {
      let [i0, i1, j0, j1] = pending.pop()!;
      while (i0 < i1 && j0 < j1 && a[i0] === b[j0]) {
        i0++;
        j0++;
      }
      while (i0 < i1 && j0 < j1 && a[i1 - 1] === b[j1 - 1]) {
        i1--;
        j1--;
      }
      if (i0 === i1 || j0 === j1) {
        this.mark(i0, i1, j0, j1);
        continue;
      }

      for (let i = i0; i < i1; i++) countA[a[i]]++;
      for (let j = j0; j < j1; j++) {
        countB[b[j]]++;
        whereB[b[j]] = j;
      }
      const uniqueA: number[] = [];
      const uniqueB: number[] = [];
      for (let i = i0; i < i1; i++) {
        if (countA[a[i]] === 1 && countB[a[i]] === 1) {
          uniqueA.push(i);
          uniqueB.push(whereB[a[i]]);
        }
      }
      for (let i = i0; i < i1; i++) countA[a[i]] = 0;
      for (let j = j0; j < j1; j++) countB[b[j]] = 0;

      const kept = longestIncreasing(uniqueB);
      if (kept.length === 0) {
        this.compare(i0, i1, j0, j1);
        continue;
      }
      let i = i0;
      let j = j0;
      for (const k of kept) {
        pending.push([i, uniqueA[k], j, uniqueB[k]]);
        i = uniqueA[k] + 1;
        j = uniqueB[k] + 1;
      }
      pending.push([i, i1, j, j1]);
    }
  }

  /** Myers' linear-space algorithm: find the middle of the path, then recurse. */
  compare(a0: number, a1: number, b0: number, b1: number): void {
    const { a, b } = this;
    const pending: [number, number, number, number][] = [[a0, a1, b0, b1]];
    while (pending.length > 0) {
      let [i0, i1, j0, j1] = pending.pop()!;
      while (i0 < i1 && j0 < j1 && a[i0] === b[j0]) {
        i0++;
        j0++;
      }
      while (i0 < i1 && j0 < j1 && a[i1 - 1] === b[j1 - 1]) {
        i1--;
        j1--;
      }
      if (i0 === i1 || j0 === j1) {
        this.mark(i0, i1, j0, j1);
        continue;
      }
      const [x, y] = this.middle(i0, i1, j0, j1);
      pending.push([i0, x, j0, y], [x, i1, y, j1]);
    }
  }

  private mark(a0: number, a1: number, b0: number, b1: number): void {
    this.changed.a.fill(1, a0, a1);
    this.changed.b.fill(1, b0, b1);
  }

  /** A point on (or, past the cost limit, near) a shortest edit path. */
  private middle(a0: number, a1: number, b0: number, b1: number): [number, number] {
    const { a, b } = this;
    const n = a1 - a0;
    const m = b1 - b0;
    const delta = n - m;
    const odd = (delta & 1) !== 0;
    const max = Math.ceil((n + m) / 2);
    const limit = Math.max(MIN_COST, Math.ceil(Math.sqrt(n + m)));

    const offset = max + 1;
    if (this.forward.length < 2 * offset + 1) {
      this.forward = new Int32Array(2 * offset + 1);
      this.backward = new Int32Array(2 * offset + 1);
    }
    const { forward, backward } = this;
    // Diagonals are only ever read next to ones written on the previous round,
    // so the two seeds are all the initialisation the shared buffers need.
    forward[offset + 1] = 0;
    backward[offset + 1] = 0;

    for (let d = 0; d <= max; d++) {
      // Diagonals outside [-m, n] have left the grid; skipping them keeps x and
      // y in range without checking either.
      const low = d <= m ? -d : -(2 * m - d);
      const high = d <= n ? d : 2 * n - d;

      for (let k = low; k <= high; k += 2) {
        const down = k === -d || (k !== d && forward[offset + k - 1] < forward[offset + k + 1]);
        let x = down ? forward[offset + k + 1] : forward[offset + k - 1] + 1;
        let y = x - k;
        while (x < n && y < m && a[a0 + x] === b[b0 + y]) {
          x++;
          y++;
        }
        forward[offset + k] = x;
        const mirror = delta - k;
        if (odd && mirror >= -(d - 1) && mirror <= d - 1 && x + backward[offset + mirror] >= n) {
          return this.inside(a0 + x, b0 + y, a0, a1, b0, b1);
        }
      }

      for (let k = low; k <= high; k += 2) {
        const down = k === -d || (k !== d && backward[offset + k - 1] < backward[offset + k + 1]);
        let x = down ? backward[offset + k + 1] : backward[offset + k - 1] + 1;
        let y = x - k;
        while (x < n && y < m && a[a1 - 1 - x] === b[b1 - 1 - y]) {
          x++;
          y++;
        }
        backward[offset + k] = x;
        const mirror = delta - k;
        if (!odd && mirror >= -d && mirror <= d && x + forward[offset + mirror] >= n) {
          return this.inside(a1 - x, b1 - y, a0, a1, b0, b1);
        }
      }

      if (d >= limit) {
        // Too different to be worth an exact answer. Split where the forward
        // search got furthest.
        let best = 0;
        let bestX = 0;
        for (let k = low; k <= high; k += 2) {
          const x = Math.min(forward[offset + k], n);
          const y = Math.min(x - k, m);
          if (x + y > best) {
            best = x + y;
            bestX = x;
          }
        }
        return this.inside(a0 + bestX, b0 + best - bestX, a0, a1, b0, b1);
      }
    }
    return [a1, b0];
  }

  /** A split at a corner would recurse on the same range for ever. */
  private inside(
    x: number,
    y: number,
    a0: number,
    a1: number,
    b0: number,
    b1: number,
  ): [number, number] {
    const atStart = x === a0 && y === b0;
    const atEnd = x === a1 && y === b1;
    return atStart || atEnd ? [a1, b0] : [x, y];
  }
}

/** Indices of a longest strictly increasing subsequence. */
function longestIncreasing(values: number[]): number[] {
  const tails: number[] = [];
  const previous = new Int32Array(values.length);
  for (let i = 0; i < values.length; i++) {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (values[tails[mid]] < values[i]) low = mid + 1;
      else high = mid;
    }
    previous[i] = low > 0 ? tails[low - 1] : -1;
    tails[low] = i;
  }
  const out = new Array<number>(tails.length);
  for (let k = tails.length - 1, i = tails[k]; k >= 0; k--, i = previous[i]) out[k] = i;
  return out;
}
