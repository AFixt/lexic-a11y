import { $isRangeSelection } from 'lexical';

/**
 * Turn a selection that runs upwards round, so that it runs from top to bottom.
 * Lexical 0.12 loses an upward selection over several blocks when it pastes or
 * inserts there: the text goes, and nothing comes (#310, #312). Must run inside
 * an editor update.
 * @param {object|null} selection the editor's selection
 */
export function $turnForward(selection) {
  if (!$isRangeSelection(selection) || !selection.isBackward()) return;
  const { focus } = selection;
  const { key, offset, type } = selection.anchor;
  selection.anchor.set(focus.key, focus.offset, focus.type);
  focus.set(key, offset, type);
}
