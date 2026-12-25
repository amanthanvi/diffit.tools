import { EditorState } from '@codemirror/state';
import { expect, it } from 'vitest';
import { compareTexts } from '../diff/compare.ts';
import { random } from '../diff/testing.ts';
import { replaceLines } from './replace-lines.ts';

it('taking every change from one side makes the texts equal', () => {
  const next = random(21);
  const words = ['', 'a', 'b', 'c', 'd'];
  const make = () => Array.from({ length: 1 + next(8) }, () => words[next(5)]).join('\n');
  for (let round = 0; round < 3000; round++) {
    const target = make();
    let state = EditorState.create({ doc: make() });
    for (let step = 0; state.doc.toString() !== target; step++) {
      expect(step).toBeLessThan(20);
      const { blocks } = compareTexts(target, state.doc.toString());
      const { a0, a1, b0, b1 } = blocks[next(blocks.length)];
      const lines = target.split('\n').slice(a0, a1);
      state = state.update({ changes: replaceLines(state.doc, b0, b1, lines) }).state;
    }
  }
});
