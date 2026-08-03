import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

import { useRecentDiffsStore } from './recent-diffs-store';

export type DiffMode = 'unified' | 'split';

interface HistoryEntry {
  leftContent: string;
  rightContent: string;
}

interface DiffState {
  leftContent: string;
  rightContent: string;
  syntax: string;
  diffMode: DiffMode;
  history: HistoryEntry[];
  historyIndex: number;
  currentDiffId?: string;
  canUndo: boolean;
  canRedo: boolean;
}

interface DiffActions {
  setLeftContent: (content: string) => void;
  setRightContent: (content: string) => void;
  setSyntax: (syntax: string) => void;
  setDiffMode: (mode: DiffMode) => void;
  undo: () => void;
  redo: () => void;
  clear: () => void;
  saveDiff: () => string | undefined;
  loadDiff: (id: string) => void;
}

const MAX_HISTORY = 50;

/**
 * Content updates apply immediately so typing stays responsive, but an undo
 * step is only committed once typing pauses.
 *
 * Previously every keystroke pushed a history entry, so MAX_HISTORY was
 * exhausted after 50 characters and undo moved one character at a time.
 */
const HISTORY_DEBOUNCE_MS = 500;
let historyTimer: ReturnType<typeof setTimeout> | null = null;

function cancelPendingHistory() {
  if (historyTimer) {
    clearTimeout(historyTimer);
    historyTimer = null;
  }
}

export const useDiffStore = create<DiffState & DiffActions>()(
  persist(
    (set, get) => {
      const scheduleHistoryCommit = () => {
        cancelPendingHistory();
        historyTimer = setTimeout(() => {
          historyTimer = null;
          const state = get();
          const current = state.history[state.historyIndex];
          if (
            current &&
            current.leftContent === state.leftContent &&
            current.rightContent === state.rightContent
          ) {
            return;
          }

          const history = state.history.slice(0, state.historyIndex + 1);
          history.push({ leftContent: state.leftContent, rightContent: state.rightContent });
          if (history.length > MAX_HISTORY) history.shift();

          set({
            history,
            historyIndex: history.length - 1,
            canUndo: history.length > 1,
            canRedo: false,
          });

          // Recents ride the same pause. Deleting the Compare button removed
          // saveDiff's only caller, so nothing was writing history at all.
          get().saveDiff();
        }, HISTORY_DEBOUNCE_MS);
      };

      return {
        leftContent: '',
        rightContent: '',
        syntax: 'text',
        diffMode: 'split',
        history: [{ leftContent: '', rightContent: '' }],
        historyIndex: 0,
        canUndo: false,
        canRedo: false,
        currentDiffId: undefined,

        setLeftContent: (leftContent) => {
          set({ leftContent });
          scheduleHistoryCommit();
        },

        setRightContent: (rightContent) => {
          set({ rightContent });
          scheduleHistoryCommit();
        },

        setSyntax: (syntax) => set({ syntax }),
        setDiffMode: (diffMode) => set({ diffMode }),

        undo: () => {
          // Without this, a queued commit would immediately overwrite the step
          // we just moved back to.
          cancelPendingHistory();
          const state = get();
          if (state.historyIndex <= 0) return;

          const index = state.historyIndex - 1;
          const entry = state.history[index];
          set({
            leftContent: entry.leftContent,
            rightContent: entry.rightContent,
            historyIndex: index,
            canUndo: index > 0,
            canRedo: true,
          });
        },

        redo: () => {
          cancelPendingHistory();
          const state = get();
          if (state.historyIndex >= state.history.length - 1) return;

          const index = state.historyIndex + 1;
          const entry = state.history[index];
          set({
            leftContent: entry.leftContent,
            rightContent: entry.rightContent,
            historyIndex: index,
            canUndo: true,
            canRedo: index < state.history.length - 1,
          });
        },

        clear: () => {
          cancelPendingHistory();
          set({
            leftContent: '',
            rightContent: '',
            history: [{ leftContent: '', rightContent: '' }],
            historyIndex: 0,
            canUndo: false,
            canRedo: false,
            currentDiffId: undefined,
          });
        },

        /**
         * Record the current comparison in the recent list, rewriting this
         * session's entry rather than adding another one. Empty comparisons are
         * not recorded.
         */
        saveDiff: () => {
          const state = get();
          if (!state.leftContent && !state.rightContent) return undefined;

          const id = useRecentDiffsStore.getState().upsertDiff(state.currentDiffId, {
            leftContent: state.leftContent,
            rightContent: state.rightContent,
            leftLines: state.leftContent.split('\n').length,
            rightLines: state.rightContent.split('\n').length,
            syntax: state.syntax,
          });
          if (id !== state.currentDiffId) set({ currentDiffId: id });
          return id;
        },

        loadDiff: (id) => {
          const diff = useRecentDiffsStore.getState().getDiff(id);
          if (!diff) return;

          cancelPendingHistory();
          set({
            leftContent: diff.leftContent,
            rightContent: diff.rightContent,
            syntax: diff.syntax,
            currentDiffId: id,
            history: [{ leftContent: diff.leftContent, rightContent: diff.rightContent }],
            historyIndex: 0,
            canUndo: false,
            canRedo: false,
          });
        },
      };
    },
    {
      name: 'diff-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        leftContent: state.leftContent,
        rightContent: state.rightContent,
        syntax: state.syntax,
        diffMode: state.diffMode,
        // Persisted so a reload keeps editing the same recents entry instead of
        // forking a duplicate on the next keystroke.
        currentDiffId: state.currentDiffId,
      }),
      /**
       * Undo history is not persisted, so after a reload it would still hold
       * the initial empty entry while the content had been restored — making
       * the first undo jump to a blank pane. Seed it from what was restored.
       */
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        state.history = [{ leftContent: state.leftContent, rightContent: state.rightContent }];
        state.historyIndex = 0;
        state.canUndo = false;
        state.canRedo = false;
      },
    }
  )
);
