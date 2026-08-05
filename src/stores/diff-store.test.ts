import { beforeEach, describe, expect, it } from 'vitest';

import { useDiffStore } from './diff-store';
import { useRecentDiffsStore } from './recent-diffs-store';

describe('undo and redo keep recents in step', () => {
  beforeEach(() => {
    useDiffStore.setState({
      leftContent: '',
      rightContent: '',
      history: [{ leftContent: '', rightContent: '' }],
      historyIndex: 0,
      canUndo: false,
      canRedo: false,
      currentDiffId: undefined,
    });
    useRecentDiffsStore.setState({ recentDiffs: [] });
  });

  const stored = () => useRecentDiffsStore.getState().recentDiffs.map((d) => d.leftContent);

  it('rewrites the entry rather than leaving it at the pre-undo text', () => {
    const s = useDiffStore.getState();
    useDiffStore.setState({
      leftContent: 'two',
      history: [
        { leftContent: 'one', rightContent: '' },
        { leftContent: 'two', rightContent: '' },
      ],
      historyIndex: 1,
      canUndo: true,
    });
    s.saveDiff();
    expect(stored()).toEqual(['two']);

    useDiffStore.getState().undo();
    expect(useDiffStore.getState().leftContent).toBe('one');
    expect(stored()).toEqual(['one']);

    useDiffStore.getState().redo();
    expect(useDiffStore.getState().leftContent).toBe('two');
    expect(stored()).toEqual(['two']);
  });
});
