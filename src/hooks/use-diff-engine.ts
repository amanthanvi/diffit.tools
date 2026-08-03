'use client';

import { useCallback } from 'react';

import { computeDiff as computeDiffSync } from '@/lib/diff-engine';
import type { DiffOptions, DiffResult } from '@/lib/diff-engine';

export type { DiffChange, DiffHunk, DiffOptions, DiffResult, DiffSegment } from '@/lib/diff-engine';

/**
 * React binding for the diff engine.
 *
 * The computation itself lives in `@/lib/diff-engine` as plain functions so it
 * can be tested without a renderer. This hook exists only to give components a
 * stable callback.
 */
export function useDiffEngine() {
  const computeDiff = useCallback(
    (left: string, right: string, options?: DiffOptions): DiffResult =>
      computeDiffSync(left, right, options),
    []
  );

  return { computeDiff };
}
