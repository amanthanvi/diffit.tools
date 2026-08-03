import { diffLines } from 'diff';
import { useState, useEffect, useRef, useCallback } from 'react';

import type { DiffInsights } from '@/types/diff';
export interface DiffOptions {
  algorithm?: 'myers' | 'patience' | 'histogram';
  contextLines?: number;
  ignoreWhitespace?: boolean;
  ignoreCase?: boolean;
  wordDiff?: boolean;
  lineNumbers?: boolean;
}

export interface DiffChange {
  type: 'added' | 'removed' | 'modified' | 'unchanged';
  oldLineNumber?: number;
  newLineNumber?: number;
  content: string;
}

export interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  changes: DiffChange[];
  header: string;
}

export interface DiffResult {
  hunks: DiffHunk[];
  insights: DiffInsights;
  error?: string;
}

/**
 * React hook for diff engine
 * Falls back to JavaScript implementation if WASM is not available
 */
export function useDiffEngine() {
  const [isReady, setIsReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const workerRef = useRef<Worker | null>(null);

  // Initialize worker
  useEffect(() => {
    let mounted = true;

    const initWorker = async () => {
      try {
        // For now, skip the worker and use the fallback
        // This will be replaced with actual WASM worker once built
        console.log('Diff engine: Using JavaScript fallback');
        if (mounted) {
          setIsReady(true);
        }
      } catch (err) {
        console.error('Failed to initialize diff engine:', err);
        if (mounted) {
          setError('Failed to initialize diff engine');
          setIsReady(true); // Still mark as ready to use fallback
        }
      }
    };

    initWorker();

    return () => {
      mounted = false;
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, []);

  /**
   * Diff implementation using Myers algorithm via 'diff' package
   */
  const jsDiff = useCallback((left: string, right: string, options?: DiffOptions): DiffResult => {
    // Pre-process for case-insensitive comparison (diffLines doesn't support ignoreCase)
    const processedLeft = options?.ignoreCase ? left.toLowerCase() : left;
    const processedRight = options?.ignoreCase ? right.toLowerCase() : right;

    // Keep original lines for display when using case-insensitive mode
    const origLeftLines = left.split('\n');
    const origRightLines = right.split('\n');

    const parts = diffLines(processedLeft, processedRight, {
      ignoreWhitespace: options?.ignoreWhitespace,
    });

    // Build flat change list with correct line numbers
    const changes: DiffChange[] = [];
    let oldLine = 1;
    let newLine = 1;
    let additions = 0;
    let deletions = 0;

    for (const part of parts) {
      const lineCount = part.value.replace(/\n$/, '').split('\n').length;
      for (let j = 0; j < lineCount; j++) {
        if (part.added) {
          const content = origRightLines[newLine - 1] ?? '';
          changes.push({ type: 'added', newLineNumber: newLine, content });
          newLine++;
          additions++;
        } else if (part.removed) {
          const content = origLeftLines[oldLine - 1] ?? '';
          changes.push({ type: 'removed', oldLineNumber: oldLine, content });
          oldLine++;
          deletions++;
        } else {
          const content = origLeftLines[oldLine - 1] ?? '';
          changes.push({
            type: 'unchanged',
            oldLineNumber: oldLine,
            newLineNumber: newLine,
            content,
          });
          oldLine++;
          newLine++;
        }
      }
    }

    // Group into hunks with context
    const ctx = options?.contextLines ?? 3;
    const hunks: DiffHunk[] = [];
    let i = 0;

    while (i < changes.length) {
      // Skip to next changed line
      while (i < changes.length && changes[i].type === 'unchanged') i++;
      if (i >= changes.length) break;

      // Include leading context
      const hunkStart = Math.max(0, i - ctx);
      const hunkChanges: DiffChange[] = [];

      // Add leading context lines
      for (let j = hunkStart; j < i; j++) {
        hunkChanges.push(changes[j]);
      }

      // Add changed lines and bridging context (merge hunks within 2*ctx gap)
      while (i < changes.length) {
        if (changes[i].type !== 'unchanged') {
          hunkChanges.push(changes[i]);
          i++;
        } else {
          // Count consecutive unchanged lines
          const gapStart = i;
          while (i < changes.length && changes[i].type === 'unchanged') i++;
          const gapLen = i - gapStart;

          if (i < changes.length && gapLen <= ctx * 2) {
            // Small gap — merge into current hunk
            for (let j = gapStart; j < i; j++) hunkChanges.push(changes[j]);
          } else {
            // Large gap or end of file — close hunk with trailing context
            const trailEnd = Math.min(gapStart + ctx, changes.length);
            for (let j = gapStart; j < trailEnd; j++) hunkChanges.push(changes[j]);
            break;
          }
        }
      }

      if (hunkChanges.length === 0) continue;

      const oldStart = hunkChanges[0].oldLineNumber ?? hunkChanges[0].newLineNumber ?? 1;
      const newStart = hunkChanges[0].newLineNumber ?? hunkChanges[0].oldLineNumber ?? 1;
      const oldLines = hunkChanges.filter(
        (c) => c.type === 'unchanged' || c.type === 'removed'
      ).length;
      const newLines = hunkChanges.filter(
        (c) => c.type === 'unchanged' || c.type === 'added'
      ).length;

      hunks.push({
        oldStart,
        oldLines,
        newStart,
        newLines,
        changes: hunkChanges,
        header: `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@`,
      });
    }

    const totalLines = Math.max(oldLine - 1, newLine - 1, 1);
    const similarity = Math.round((1 - (additions + deletions) / (totalLines * 2)) * 100);

    return {
      hunks,
      insights: {
        totalChanges: additions + deletions,
        additions,
        deletions,
        modifications: 0,
        similarity: Math.max(0, Math.min(100, similarity)),
        hunks: hunks.length,
        changeIntensity: hunks.map((h) => {
          const changed = h.changes.filter((c) => c.type !== 'unchanged').length;
          return h.changes.length > 0 ? changed / h.changes.length : 0;
        }),
      },
    };
  }, []);

  /**
   * Compute diff between two texts
   */
  const computeDiff = useCallback(
    async (left: string, right: string, options?: DiffOptions): Promise<DiffResult> => {
      setIsLoading(true);
      setError(null);

      try {
        // For now, always use the JavaScript fallback
        // Once WASM is built, this will try WASM first
        const result = jsDiff(left, right, options);
        setIsLoading(false);
        return result;
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Diff computation failed';
        setError(errorMessage);
        setIsLoading(false);
        return {
          hunks: [],
          insights: {
            totalChanges: 0,
            additions: 0,
            deletions: 0,
            modifications: 0,
            similarity: 0,
            hunks: 0,
            changeIntensity: [],
          },
          error: errorMessage,
        };
      }
    },
    [jsDiff]
  );

  return {
    isReady,
    isLoading,
    error,
    computeDiff,
  };
}
