import { $createCodeNode, CodeNode } from '@lexical/code';
import {
  $createLineBreakNode,
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getSelection,
  createEditor,
} from 'lexical';

import { $leaveTrailingCodeBlock } from '../components/CodeBlockExitPlugin';

// A real (headless) Lexical editor holding a two-line code block. `place` puts
// the caret, given the block.
function run(place, { after = false, empty = false } = {}) {
  const editor = createEditor({
    nodes: [CodeNode],
    onError: (e) => {
      throw e;
    },
  });
  const out = {};
  editor.update(
    () => {
      const code = $createCodeNode();
      if (!empty) {
        code.append($createTextNode('one'), $createLineBreakNode(), $createTextNode('two'));
      }
      $getRoot().append(code);
      if (after) $getRoot().append($createParagraphNode().append($createTextNode('after')));
      place(code);
      out.left = $leaveTrailingCodeBlock();
      if (out.left) $getSelection().insertText('X');
    },
    { discrete: true },
  );
  out.blocks = editor.getEditorState().read(() =>
    $getRoot()
      .getChildren()
      .map((node) => `${node.getType()}:${node.getTextContent()}`),
  );
  return out;
}

const caretIn = (index, offset) => (code) => code.getChildAtIndex(index).select(offset, offset);

describe('$leaveTrailingCodeBlock', () => {
  test.each([
    ['the end of the last line', caretIn(2, 3), true],
    ['inside the last line', caretIn(2, 1), true],
    ['the first line', caretIn(0, 3), false],
  ])('from %s', (_where, place, leaves) => {
    const blocks = leaves ? ['code:one\ntwo', 'paragraph:X'] : ['code:one\ntwo'];
    expect(run(place)).toEqual({ left: leaves, blocks });
  });

  test('leaves an empty block', () => {
    const out = run((code) => code.select(0, 0), { empty: true });
    expect(out.blocks).toEqual(['code:', 'paragraph:X']);
  });

  test('leaves from a caret held by the block itself, on an empty last line', () => {
    const out = run((code) => {
      code.append($createLineBreakNode());
      code.select(4, 4);
    });
    expect(out.blocks).toEqual(['code:one\ntwo\n', 'paragraph:X']);
  });

  test('does nothing when something follows the block', () => {
    const out = run(caretIn(2, 3), { after: true });
    expect(out).toEqual({ left: false, blocks: ['code:one\ntwo', 'paragraph:after'] });
  });

  test('does nothing for a range of text, or outside a code block', () => {
    expect(run((code) => code.getChildAtIndex(2).select(0, 3)).left).toBe(false);
    const paragraph = run((code) => {
      const text = $createTextNode('plain');
      code.replace($createParagraphNode().append(text));
      text.select(5, 5);
    });
    expect(paragraph.left).toBe(false);
  });
});
