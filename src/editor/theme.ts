import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';

/**
 * Syntax colours are kept quiet on purpose. Red and green belong to the diff,
 * so neither appears here. The colours themselves live in style.css.
 */
export const highlightStyle = HighlightStyle.define([
  { tag: [t.comment, t.meta, t.processingInstruction], color: 'var(--syntax-comment)' },
  {
    tag: [
      t.keyword,
      t.operatorKeyword,
      t.modifier,
      t.controlKeyword,
      t.definitionKeyword,
      t.moduleKeyword,
    ],
    color: 'var(--syntax-keyword)',
  },
  {
    tag: [t.string, t.special(t.string), t.regexp, t.character, t.url],
    color: 'var(--syntax-string)',
  },
  { tag: [t.number, t.bool, t.null, t.atom, t.unit, t.color], color: 'var(--syntax-literal)' },
  { tag: [t.propertyName, t.attributeName, t.labelName], color: 'var(--syntax-name)' },
  { tag: [t.typeName, t.className, t.tagName, t.namespace], color: 'var(--syntax-type)' },
  { tag: [t.heading, t.strong], fontWeight: '600' },
  { tag: t.emphasis, fontStyle: 'italic' },
]);

/**
 * The rest of the look is in style.css. These are here because CodeMirror's own
 * styles are more specific than a plain class.
 */
export const theme = [
  syntaxHighlighting(highlightStyle),
  EditorView.theme({
    '&': { backgroundColor: 'transparent', minHeight: '100%' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': {
      fontFamily: 'var(--mono)',
      fontSize: 'var(--code-size)',
      lineHeight: 'var(--code-line)',
      scrollbarWidth: 'none',
    },
    '.cm-content': { padding: '6px 0 40px', caretColor: 'var(--ink)' },
    '.cm-line': { padding: '0 12px 0 6px' },
    '.cm-gutters': { backgroundColor: 'transparent', color: 'var(--ink-3)', border: 'none' },
    '.cm-placeholder': { color: 'var(--ink-2)', verticalAlign: 'top' },
  }),
];
