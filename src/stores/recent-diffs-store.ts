import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export interface RecentDiff {
  id: string;
  leftContent: string;
  rightContent: string;
  leftLines: number;
  rightLines: number;
  syntax: string;
  createdAt: string;
}

type RecentDiffInput = Omit<RecentDiff, 'id' | 'createdAt'>;

interface RecentDiffsState {
  recentDiffs: RecentDiff[];
  /**
   * Insert a comparison, or replace `id` if it is still present. Editing a
   * comparison rewrites its entry rather than appending a new one — saves are
   * driven by a typing debounce, so appending would turn one paragraph into
   * fifty near-identical rows.
   */
  upsertDiff: (id: string | undefined, diff: RecentDiffInput) => string;
  removeDiff: (id: string) => void;
  getDiff: (id: string) => RecentDiff | undefined;
  clearAll: () => void;
}

const MAX_RECENT_DIFFS = 50;

export const useRecentDiffsStore = create<RecentDiffsState>()(
  persist(
    (set, get) => ({
      recentDiffs: [],

      upsertDiff: (id, diff) => {
        const existing = id ? get().recentDiffs.find((d) => d.id === id) : undefined;
        const entry: RecentDiff = {
          ...diff,
          id: existing?.id ?? `diff_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
          createdAt: new Date().toISOString(),
        };

        set((state) => ({
          // Always front, whether new or edited — the list is ordered by when
          // the comparison was last touched.
          recentDiffs: [entry, ...state.recentDiffs.filter((d) => d.id !== entry.id)].slice(
            0,
            MAX_RECENT_DIFFS
          ),
        }));

        return entry.id;
      },

      removeDiff: (id) => {
        set((state) => ({
          recentDiffs: state.recentDiffs.filter((diff) => diff.id !== id),
        }));
      },

      getDiff: (id) => get().recentDiffs.find((diff) => diff.id === id),

      clearAll: () => set({ recentDiffs: [] }),
    }),
    {
      name: 'recent-diffs-storage',
      storage: createJSONStorage(() => localStorage),
    }
  )
);
