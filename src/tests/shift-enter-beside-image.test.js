// WebKit on a Mac reports Shift+Enter as a new paragraph. Beside an inline
// image it must still be a line break.
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import LexicalErrorBoundary from '@lexical/react/LexicalErrorBoundary';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { act, fireEvent, render } from '@testing-library/react';
import {
  $createLineBreakNode,
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  COMMAND_PRIORITY_CRITICAL,
  KEY_ENTER_COMMAND,
} from 'lexical';

import { $createImageNode, ImageNode } from '../components/ImageNode';
import { InlineDecoratorTypingPlugin } from '../components/InlineDecoratorTypingPlugin';

// A paragraph "text<br>|[img]", with the caret between the break and the image.
function setUp() {
  let editor;
  const { container } = render(
    <LexicalComposer
      initialConfig={{
        namespace: 'test',
        nodes: [ImageNode],
        onError: (error) => {
          throw error;
        },
        editorState: (current) => {
          editor = current;
          const paragraph = $createParagraphNode().append(
            $createTextNode('text'),
            $createLineBreakNode(),
            $createImageNode({ src: '/x.png', alt: 'pic' }),
          );
          $getRoot().append(paragraph);
        },
      }}
    >
      <RichTextPlugin contentEditable={<ContentEditable />} ErrorBoundary={LexicalErrorBoundary} />
      <InlineDecoratorTypingPlugin />
    </LexicalComposer>,
  );
  // WebKit leaves Enter to `beforeinput`. jsdom is not WebKit, so stop Lexical
  // from acting on the key itself.
  editor.registerCommand(KEY_ENTER_COMMAND, () => true, COMMAND_PRIORITY_CRITICAL);
  act(() => {
    editor.update(() => $getRoot().getFirstChild().select(2, 2), { discrete: true });
  });
  return { editor, root: container.querySelector('[contenteditable]') };
}

const outline = (editor) =>
  editor.getEditorState().read(() =>
    $getRoot()
      .getChildren()
      .map((block) =>
        block
          .getChildren()
          .map((node) => ({ image: '[img]', linebreak: '[br]' })[node.getType()] ?? 'text')
          .join(''),
      ),
  );

function press(root, shiftKey) {
  act(() => {
    fireEvent.keyDown(root, { key: 'Enter', keyCode: 13, shiftKey });
    fireEvent(
      root,
      new InputEvent('beforeinput', {
        inputType: 'insertParagraph',
        bubbles: true,
        cancelable: true,
      }),
    );
  });
}

describe('a new paragraph beside an inline image', () => {
  it('is a line break after Shift+Enter', () => {
    const { editor, root } = setUp();
    press(root, true);
    expect(outline(editor)).toEqual(['text[br][br][img]']);
  });

  it('stays a paragraph after Enter', () => {
    const { editor, root } = setUp();
    press(root, false);
    expect(outline(editor)).toHaveLength(2);
  });
});
