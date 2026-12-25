import { invertedEffects } from '@codemirror/commands';
import { EditorState, StateEffect, StateField, type Transaction } from '@codemirror/state';
import type { LineEnding } from '../app/files.ts';

/** What is known about a text besides its characters. */
export interface Source {
  name?: string;
  lineEnding?: LineEnding;
}

export const setSource = StateEffect.define<Source>();

/** Part of the editor's state, so that undo brings it back along with the text. */
export const sourceField = StateField.define<Source>({
  create: () => ({}),
  update(source, tr) {
    for (const effect of tr.effects) if (effect.is(setSource)) source = effect.value;
    return source;
  },
});

const saysSource = (tr: Transaction) => tr.effects.some((effect) => effect.is(setSource));

export const source = [
  sourceField,
  invertedEffects.of((tr) =>
    saysSource(tr) ? [setSource.of(tr.startState.field(sourceField))] : [],
  ),
  // Once all of its text is deleted or pasted over, it is not that file anymore.
  EditorState.transactionExtender.of((tr) =>
    (replacesAll(tr) || (tr.docChanged && tr.newDoc.length === 0)) && !saysSource(tr)
      ? { effects: setSource.of({}) }
      : null,
  ),
];

export function replacesAll(tr: Transaction): boolean {
  let all = false;
  tr.changes.iterChangedRanges((from, to) => {
    if (from === 0 && to === tr.startState.doc.length) all = true;
  });
  return all;
}
