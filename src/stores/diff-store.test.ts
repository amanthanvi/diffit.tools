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

/**
 * Undo has to step back from what is on screen, not from the last thing that
 * happened to survive the 500 ms typing debounce. Cancelling the pending
 * commit — which is all undo used to do — threw the visible edit away and then
 * stepped past it.
 */
describe('an edit still inside the debounce window', () => {
  beforeEach(() => {
    useDiffStore.setState({
      leftContent: 'one',
      rightContent: '',
      history: [
        { leftContent: '', rightContent: '' },
        { leftContent: 'one', rightContent: '' },
      ],
      historyIndex: 1,
      canUndo: true,
      canRedo: false,
      currentDiffId: undefined,
    });
    useRecentDiffsStore.setState({ recentDiffs: [] });
  });

  it('is committed by undo, so undo lands on the previous text', () => {
    // Type "two" and undo before the debounce fires.
    useDiffStore.getState().setLeftContent('two');
    useDiffStore.getState().undo();

    // Not '' — that is the entry before the one the user could still see.
    expect(useDiffStore.getState().leftContent).toBe('one');
    expect(useDiffStore.getState().canRedo).toBe(true);

    // And "two" survives as a real step rather than being discarded.
    useDiffStore.getState().redo();
    expect(useDiffStore.getState().leftContent).toBe('two');
  });

  it('is not discarded by a redo that has nowhere to go', () => {
    useDiffStore.getState().setLeftContent('two');
    useDiffStore.getState().redo();
    expect(useDiffStore.getState().leftContent).toBe('two');
  });

  it('does not add a step when nothing was typed', () => {
    useDiffStore.getState().undo();
    expect(useDiffStore.getState().leftContent).toBe('');
    expect(useDiffStore.getState().history).toHaveLength(2);
  });

  it('records a language picked after the last content edit', () => {
    useDiffStore.setState({ leftContent: 'const a = 1;', rightContent: 'const a = 2;' });
    const id = useDiffStore.getState().saveDiff();
    useDiffStore.getState().setSyntax('javascript');

    expect(useRecentDiffsStore.getState().recentDiffs[0].syntax).toBe('javascript');

    // Restoring reads syntax back off the entry, which is where the old
    // behaviour surfaced: the pick was silently rolled back to 'text'.
    useDiffStore.getState().clear();
    useDiffStore.getState().loadDiff(id!);
    expect(useDiffStore.getState().syntax).toBe('javascript');
  });

  it('does not record a language picked before anything is typed', () => {
    useDiffStore.setState({ leftContent: '', rightContent: '' });
    useDiffStore.getState().setSyntax('rust');
    expect(useRecentDiffsStore.getState().recentDiffs).toHaveLength(0);
  });

  it('survives restoring another comparison, which replaces the undo stack', () => {
    const id = useRecentDiffsStore.getState().upsertDiff(undefined, {
      leftContent: 'SAVED',
      rightContent: '',
      leftLines: 1,
      rightLines: 1,
      syntax: 'text',
    });

    useDiffStore.getState().setLeftContent('draft');
    useDiffStore.getState().loadDiff(id);

    expect(useDiffStore.getState().leftContent).toBe('SAVED');
    // loadDiff resets history, so recents is the only place the draft can
    // still be — and it has to be somewhere.
    expect(useRecentDiffsStore.getState().recentDiffs.map((d) => d.leftContent)).toContain('draft');
  });
});
