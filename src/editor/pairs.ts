import { invertedEffects, redo, undo } from '@codemirror/commands';
import { StateEffect, type Transaction } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';

/**
 * Some actions change both texts at once, such as swapping them. Each editor has
 * its own undo, so without this, one would go back and the other would not.
 */
export const inPair = StateEffect.define<number>();

export const pairs = invertedEffects.of((tr) => tr.effects.filter((effect) => effect.is(inPair)));

/** After an undo or redo of half a pair in one editor, do the same in the other. */
export function followPair(transactions: readonly Transaction[], other: EditorView): void {
  for (const tr of transactions) {
    const command = tr.isUserEvent('undo') ? undo : tr.isUserEvent('redo') ? redo : null;
    const pair = command && tr.effects.find((effect) => effect.is(inPair))?.value;
    if (!command || pair === undefined || pair === null) continue;
    // Edits made there since then have to go first. Redo brings them back.
    const steps: Transaction[] = [];
    let { state } = other;
    const dispatch = (step: Transaction) => {
      steps.push(step);
      state = step.state;
    };
    while (command({ state, dispatch })) {
      if (!steps.at(-1)!.effects.some((effect) => effect.is(inPair) && effect.value === pair))
        continue;
      other.dispatch(steps);
      break;
    }
  }
}
