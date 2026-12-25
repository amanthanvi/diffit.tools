import { invertedEffects, redo, undo } from '@codemirror/commands';
import { StateEffect, type Text, type Transaction } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import type { Source } from '../app/files.ts';
import type { Side } from './changes.ts';
import { setSource } from './source.ts';

/**
 * Some actions change both texts at once, such as swapping them. Each editor has
 * its own undo, so without this, one would go back and the other would not.
 */
export interface Pair {
  before: Record<Side, Version>;
  after: Record<Side, Version>;
}

export interface Version {
  doc: Text;
  source: Source;
}

export const inPair = StateEffect.define<Pair>();

export const pairs = invertedEffects.of((tr) => tr.effects.filter((effect) => effect.is(inPair)));

/** After an undo or redo of half a pair in one editor, do the same in the other. */
export function followPair(
  transactions: readonly Transaction[],
  other: EditorView,
  side: Side,
): void {
  for (const tr of transactions) {
    const command = tr.isUserEvent('undo') ? undo : tr.isUserEvent('redo') ? redo : null;
    const pair = command && tr.effects.find((effect) => effect.is(inPair))?.value;
    if (!command || !pair) continue;
    // Edits made there since then have to go first. Redo brings them back.
    const steps: Transaction[] = [];
    let { state } = other;
    const dispatch = (step: Transaction) => {
      steps.push(step);
      state = step.state;
    };
    let isFound = false;
    while (!isFound && command({ state, dispatch }))
      isFound = steps.at(-1)!.effects.some((effect) => effect.is(inPair) && effect.value === pair);
    if (isFound) {
      other.dispatch(steps);
      continue;
    }
    // An editor forgets its oldest edits. Then this becomes a new one.
    const { doc, source } = (command === undo ? pair.before : pair.after)[side];
    other.dispatch({
      changes: { from: 0, to: other.state.doc.length, insert: doc },
      selection: { anchor: 0 },
      effects: setSource.of(source),
      userEvent: 'input.replace',
    });
  }
}
