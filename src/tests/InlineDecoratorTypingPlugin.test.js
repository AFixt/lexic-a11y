import {
  $createLineBreakNode,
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
  $deleteLineBreakBeforeCaret,
  $deleteSelectedInlines,
  $insertLineBreakAfterLineBreak,
  $insertParagraphAfterLineBreak,
  $insertTextAfterLineBreak,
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

describe('$insertTextAfterLineBreak', () => {
  // "ab", a line break, an image, "cd", with the caret at a child offset.
  function insertAt(
    offset,
    { withBreak = true, insert = () => $insertTextAfterLineBreak('X') } = {},
  ) {
    const editor = setUp();
    let handled;
    let result;
    editor.update(
      () => {
        const paragraph = $createParagraphNode().append(
          $createTextNode('ab'),
          ...(withBreak ? [$createLineBreakNode()] : []),
          $createImageNode({ src: 'data:,', alt: 'Paragraph break' }),
          $createTextNode('cd'),
        );
        $getRoot().clear().append(paragraph);
        paragraph.select(offset, offset);
        handled = insert();
        result = paragraph
          .getChildren()
          .map((n) => ({ image: '[img]', linebreak: '[br]' })[n.getType()] ?? n.getTextContent())
          .join('');
      },
      { discrete: true },
    );
    return [handled, result];
  }

  it('inserts between the line break and the image', () => {
    expect(insertAt(2)).toEqual([true, 'ab[br]X[img]cd']);
  });

  it('inserts a second line break after the first one (#234)', () => {
    expect(insertAt(2, { insert: $insertLineBreakAfterLineBreak })).toEqual([
      true,
      'ab[br][br][img]cd',
    ]);
  });

  it('deletes the line break before the caret (#239)', () => {
    expect(insertAt(2, { insert: $deleteLineBreakBeforeCaret })).toEqual([true, 'ab[img]cd']);
  });

  it('splits the paragraph at the caret (#239)', () => {
    // The image and the text after it move to the new paragraph.
    expect(insertAt(2, { insert: $insertParagraphAfterLineBreak })).toEqual([true, 'ab[br]']);
  });

  it('leaves Backspace and Enter elsewhere to Lexical', () => {
    expect(insertAt(1, { insert: $deleteLineBreakBeforeCaret })).toEqual([false, 'ab[br][img]cd']);
    expect(insertAt(1, { insert: $insertParagraphAfterLineBreak })).toEqual([
      false,
      'ab[br][img]cd',
    ]);
  });

  it('leaves a line break elsewhere to Lexical', () => {
    expect(insertAt(1, { insert: $insertLineBreakAfterLineBreak })).toEqual([
      false,
      'ab[br][img]cd',
    ]);
  });

  it('leaves a caret with no line break before it to the browser', () => {
    expect(insertAt(1, { withBreak: false })).toEqual([false, 'ab[img]cd']);
  });

  it('leaves a caret before the line break to the browser', () => {
    expect(insertAt(1)).toEqual([false, 'ab[br][img]cd']);
  });

  it('leaves a selected image alone', () => {
    const editor = setUp();
    let handled;
    editor.update(
      () => {
        handled = $insertTextAfterLineBreak('X');
      },
      { discrete: true },
    );
    expect(handled).toBe(false);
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
