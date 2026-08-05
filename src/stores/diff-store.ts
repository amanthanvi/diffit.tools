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
  /** Apply a comparison decoded from a share link. */
  loadShared: (shared: { left: string; right: string; syntax?: string; mode?: DiffMode }) => void;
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
      const commitHistory = () => {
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
      };

      const scheduleHistoryCommit = () => {
        cancelPendingHistory();
        historyTimer = setTimeout(() => {
          historyTimer = null;
          commitHistory();
        }, HISTORY_DEBOUNCE_MS);
      };

      /**
       * Commit an in-flight edit before navigating away from it.
       *
       * Undo and redo used to just cancel the pending timer, which threw the
       * edit away — so typing and undoing inside the 500 ms window stepped past
       * the text still on screen to the entry before it. Committing first makes
       * undo mean "back one step from what I see", which is the only reading a
       * user has. `commitHistory` no-ops when nothing is pending, so this is
       * safe to call unconditionally.
       */
      const flushPendingHistory = () => {
        cancelPendingHistory();
        commitHistory();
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

        /**
         * The language is part of the comparison, not a global preference, so
         * picking one has to reach the recents entry too. `loadDiff` restores
         * `syntax` from that entry, and only content edits used to write it —
         * so a language picked after the last edit was silently rolled back to
         * whatever was stored the next time the comparison was restored.
         *
         * `saveDiff` ignores an empty comparison, so picking a language before
         * typing anything still records nothing.
         */
        setSyntax: (syntax) => {
          set({ syntax });
          get().saveDiff();
        },

        // The view mode is a preference that spans comparisons rather than a
        // property of one, so it is neither stored on nor restored from an
        // entry. It persists on its own in diff-storage.
        setDiffMode: (diffMode) => set({ diffMode }),

        undo: () => {
          // Commit whatever is on screen first, so undo steps back from it
          // rather than over it. This also clears the queued commit that would
          // otherwise overwrite the step we are about to move back to.
          flushPendingHistory();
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

          // Undo changes the comparison, so recents has to follow it. Only
          // typing used to write there, via the debounce this just cancelled,
          // so the entry stayed at the pre-undo text and restoring it later
          // resurrected the version the user had explicitly undone.
          get().saveDiff();
        },

        redo: () => {
          // Same reason as undo. Committing an edit truncates the forward
          // entries, so a redo after typing correctly finds nothing to redo
          // instead of discarding what was just typed.
          flushPendingHistory();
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

          get().saveDiff();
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
         * Apply a comparison that arrived in a share link.
         *
         * `currentDiffId` is cleared, and that is the whole point of this
         * existing as one action rather than four setters. It is persisted, so
         * a returning visitor still carries the id of their own last
         * comparison; setting content through the ordinary setters would
         * schedule the debounced save, which upserts against that id and
         * overwrites their own history entry with a stranger's text. Opening
         * someone's link is not an edit of your own work.
         *
         * Nothing is written to recents here. If the visitor goes on to edit
         * the shared comparison it becomes theirs, as a new entry.
         */
        loadShared: ({ left, right, syntax, mode }) => {
          cancelPendingHistory();
          set({
            leftContent: left,
            rightContent: right,
            ...(syntax ? { syntax } : {}),
            ...(mode ? { diffMode: mode } : {}),
            currentDiffId: undefined,
            history: [{ leftContent: left, rightContent: right }],
            historyIndex: 0,
            canUndo: false,
            canRedo: false,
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

          // Restoring replaces both the panes and the undo stack, so an edit
          // still inside the debounce would be unrecoverable from anywhere.
          // Flushing files it under the entry being left, which is the whole
          // point of recents. `clear` deliberately does not do this: it is an
          // explicit throw-this-away, and someone clearing sensitive text
          // should not have it written to storage on the way out.
          flushPendingHistory();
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
