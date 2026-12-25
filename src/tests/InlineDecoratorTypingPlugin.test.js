import {
  $createNodeSelection,
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getSelection,
  $setSelection,
  createEditor,
} from 'lexical';

import { $createImageNode, ImageNode } from '../components/ImageNode';
import {
  $deleteSelectedInlines,
  $insertTextBesideSelectedInline,
} from '../components/InlineDecoratorTypingPlugin';

// A real (headless) Lexical editor: the bug lives in how NodeSelection treats
// typed text, so a mocked selection would hide it.
function setUp() {
  const editor = createEditor({
    nodes: [ImageNode],
    onError: (e) => {
      throw e;
    },
  });
  let imageKey;
  editor.update(
    () => {
      const image = $createImageNode({ src: 'afixt-adf-media:%7B%7D', alt: 'Paragraph break' });
      imageKey = image.getKey();
      $getRoot().append(
        $createParagraphNode().append($createTextNode('first')),
        $createParagraphNode().append(
          $createTextNode('several'),
          image,
          $createTextNode('paragraphs'),
        ),
      );
      const selection = $createNodeSelection();
      selection.add(imageKey);
      $setSelection(selection);
    },
    { discrete: true },
  );
  return editor;
}

function insert(editor, text, before) {
  let handled;
  editor.update(
    () => {
      handled = $insertTextBesideSelectedInline(text, before);
    },
    { discrete: true },
  );
  return handled;
}

function secondParagraph(editor) {
  return editor.getEditorState().read(() =>
    $getRoot()
      .getChildren()[1]
      .getChildren()
      .map((n) => (n.getType() === 'image' ? '[img]' : n.getTextContent()))
      .join(''),
  );
}

describe('$insertTextBesideSelectedInline', () => {
  it('inserts after a selected inline image and keeps the image', () => {
    const editor = setUp();
    expect(insert(editor, 'W', false)).toBe(true);
    expect(secondParagraph(editor)).toBe('several[img]Wparagraphs');
  });

  it('inserts before it when the caret was moving left', () => {
    const editor = setUp();
    expect(insert(editor, 'Y', true)).toBe(true);
    expect(secondParagraph(editor)).toBe('severalY[img]paragraphs');
  });

  it('leaves a range selection alone', () => {
    const editor = setUp();
    editor.update(() => $getRoot().getFirstChild().selectEnd(), { discrete: true });
    expect(insert(editor, 'Z', false)).toBe(false);
    expect(secondParagraph(editor)).toBe('several[img]paragraphs');
  });
});

describe('$deleteSelectedInlines', () => {
  it('removes a selected inline image and leaves the caret where it was', () => {
    const editor = setUp();
    let handled;
    // One update: a headless editor has no window to carry the caret over.
    editor.update(
      () => {
        handled = $deleteSelectedInlines();
        $getSelection().insertText('Q');
      },
      { discrete: true },
    );
    expect(handled).toBe(true);
    expect(secondParagraph(editor)).toBe('severalQparagraphs');
  });

  it('leaves a range selection alone', () => {
    const editor = setUp();
    let handled;
    editor.update(
      () => {
        $getRoot().getFirstChild().selectEnd();
        handled = $deleteSelectedInlines();
      },
      { discrete: true },
    );
    expect(handled).toBe(false);
    expect(secondParagraph(editor)).toBe('several[img]paragraphs');
  });
});
