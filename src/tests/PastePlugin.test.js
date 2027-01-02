import { fireEvent, render } from '@testing-library/react';

import { PastePlugin } from '../components/PastePlugin';

// Capture the PASTE_COMMAND handler registered with the editor
let pasteHandler = null;
let insertHandler = null;

// The editor root element the keydown listener is attached to
let rootEl = null;

const mockEditor = {
  registerCommand: jest.fn((command, handler) => {
    if (command === 'paste') {
      pasteHandler = handler;
    }
    if (command === 'insert') {
      insertHandler = handler;
    }
    return () => {
      pasteHandler = null;
    };
  }),
  // One root element, as a real editor has.
  registerRootListener: jest.fn((cb) => {
    rootEl ??= document.createElement('div');
    cb(rootEl, null);
    return () => {};
  }),
  update: jest.fn((cb) => cb()),
};

jest.mock('../utils/insert-in-list', () => ({ $prepareInsert: jest.fn() }));
jest.mock('@lexical/list', () => ({ $isListItemNode: () => false, $isListNode: () => false }));
jest.mock('@lexical/table', () => ({
  $isTableCellNode: () => false,
  $isGridSelection: (selection) => Boolean(selection?.gridKey),
}));
jest.mock('../components/TableKeysPlugin', () => ({ caretInCell: jest.fn() }));
jest.mock('../utils/caret-line', () => ({ $addCaretLine: () => false }));
jest.mock('@lexical/react/LexicalComposerContext', () => ({
  useLexicalComposerContext: () => [mockEditor],
}));

const mockSelection = {
  // A caret in a paragraph
  anchor: { getNode: () => ({ getType: () => 'text', getParent: () => null }) },
  focus: { getNode: () => ({ getType: () => 'text', getParent: () => null }) },
  insertText: jest.fn(),
  insertRawText: jest.fn(),
  insertNodes: jest.fn(),
};

jest.mock('lexical', () => ({
  $getSelection: jest.fn(() => mockSelection),
  $isRangeSelection: jest.fn(() => true),
  $isTextNode: jest.fn(() => false),
  $isElementNode: jest.fn(() => false),
  COMMAND_PRIORITY_HIGH: 1,
  PASTE_COMMAND: 'paste',
  CONTROLLED_TEXT_INSERTION_COMMAND: 'insert',
}));

const mockGeneratedNodes = [{ type: 'paragraph' }];
jest.mock('@lexical/html', () => ({
  $generateNodesFromDOM: jest.fn(() => mockGeneratedNodes),
}));

const makePasteEvent = ({ html, text }) => ({
  preventDefault: jest.fn(),
  clipboardData: {
    getData: (type) => {
      if (type === 'text/html') return html || '';
      if (type === 'text/plain') return text || '';
      return '';
    },
  },
});

describe('PastePlugin', () => {
  beforeEach(() => {
    mockEditor.update.mockClear();
    mockSelection.insertRawText.mockClear();
    mockSelection.insertNodes.mockClear();
  });

  it('registers a PASTE_COMMAND handler', () => {
    render(<PastePlugin />);
    expect(pasteHandler).toEqual(expect.any(Function));
  });

  it('sanitizes HTML pastes and inserts the generated nodes', () => {
    const { $generateNodesFromDOM } = require('@lexical/html');
    render(<PastePlugin />);

    const event = makePasteEvent({
      html: '<p style="color:red" class="MsoNormal">Hello</p><script>x()</script>',
      text: 'Hello',
    });
    const handled = pasteHandler(event);

    expect(handled).toBe(true);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(mockSelection.insertNodes).toHaveBeenCalledWith(mockGeneratedNodes);

    // The DOM handed to Lexical must already be sanitized
    const dom = $generateNodesFromDOM.mock.calls[$generateNodesFromDOM.mock.calls.length - 1][1];
    expect(dom.body.innerHTML).toBe('<p>Hello</p>');
  });

  it('inserts the plain text when nothing is left of the HTML (#393)', () => {
    const { $generateNodesFromDOM } = require('@lexical/html');
    $generateNodesFromDOM.mockReturnValueOnce([]);
    render(<PastePlugin />);

    pasteHandler(makePasteEvent({ html: '<form><p>page text</p></form>', text: 'page text' }));

    expect(mockSelection.insertRawText).toHaveBeenCalledWith('page text');
    expect(mockSelection.insertNodes).not.toHaveBeenCalled();
  });

  it('leaves the selection alone when neither HTML nor text holds anything', () => {
    const { $generateNodesFromDOM } = require('@lexical/html');
    $generateNodesFromDOM.mockReturnValueOnce([]);
    render(<PastePlugin />);

    pasteHandler(makePasteEvent({ html: '<form></form>' }));

    expect(mockSelection.insertRawText).not.toHaveBeenCalled();
    expect(mockSelection.insertNodes).not.toHaveBeenCalled();
  });

  it.each([
    ['HTML', { html: '<p>new</p>', text: 'new' }],
    ['plain text', { text: 'new' }],
  ])('puts %s pasted over selected cells into the last cell reached (#393)', (_kind, data) => {
    const { $getSelection } = require('lexical');
    const { caretInCell } = require('../components/TableKeysPlugin');
    caretInCell.mockClear();
    $getSelection.mockReturnValueOnce(mockSelection).mockReturnValueOnce({
      gridKey: 'table',
      focus: { key: 'cell' },
    });
    render(<PastePlugin />);

    pasteHandler(makePasteEvent(data));

    expect(caretInCell).toHaveBeenCalledWith(mockEditor, 'table', 'cell', true);
  });

  it('falls back to plain text when the clipboard has no HTML', () => {
    render(<PastePlugin />);

    const event = makePasteEvent({ text: 'just text' });
    const handled = pasteHandler(event);

    expect(handled).toBe(true);
    expect(mockSelection.insertRawText).toHaveBeenCalledWith('just text');
    expect(mockSelection.insertNodes).not.toHaveBeenCalled();
  });

  it('pastes as plain text after Ctrl+Shift+V even when HTML is available', () => {
    render(<PastePlugin />);

    fireEvent.keyDown(rootEl, { key: 'V', ctrlKey: true, shiftKey: true });
    const event = makePasteEvent({ html: '<p><strong>rich</strong></p>', text: 'rich' });
    const handled = pasteHandler(event);

    expect(handled).toBe(true);
    expect(mockSelection.insertRawText).toHaveBeenCalledWith('rich');
    expect(mockSelection.insertNodes).not.toHaveBeenCalled();
  });

  it('only applies the plain-text mode to the next paste', () => {
    render(<PastePlugin />);

    fireEvent.keyDown(rootEl, { key: 'V', ctrlKey: true, shiftKey: true });
    pasteHandler(makePasteEvent({ html: '<p>one</p>', text: 'one' }));
    mockSelection.insertRawText.mockClear();

    pasteHandler(makePasteEvent({ html: '<p>two</p>', text: 'two' }));
    expect(mockSelection.insertRawText).not.toHaveBeenCalled();
    expect(mockSelection.insertNodes).toHaveBeenCalled();
  });

  it('does not handle events without clipboard data', () => {
    render(<PastePlugin />);

    expect(pasteHandler({ preventDefault: jest.fn() })).toBe(false);
  });
});

describe('PastePlugin: drop, yank and text replacement', () => {
  const { $generateNodesFromDOM } = jest.requireMock('@lexical/html');

  // A `beforeinput` event, or a drag event, with the given data.
  const withData = (inputType, data = {}) => ({
    inputType,
    dataTransfer: {
      getData: (type) => data[type] || '',
      setData: (type, value) => {
        data[type] = value;
      },
    },
    data,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    render(<PastePlugin />);
  });

  it('filters dropped HTML as a paste is filtered', () => {
    const event = withData('insertFromDrop', {
      'text/html': '<a href="javascript:alert(1)">js</a><img src="https://tracker.example/a.png">',
      'text/plain': 'js',
    });

    expect(insertHandler(event)).toBe(true);
    const [, dom] = $generateNodesFromDOM.mock.calls[0];
    expect(dom.body.innerHTML).not.toContain('javascript:');
    expect(dom.body.querySelector('img')).toBeNull();
    expect(mockSelection.insertNodes).toHaveBeenCalledWith(mockGeneratedNodes);
  });

  it('inserts text for Lexical JSON that arrives without HTML', () => {
    const event = withData('insertFromDrop', {
      'application/x-lexical-editor': '{"namespace":"x","nodes":[]}',
      'text/plain': 'plain',
    });

    expect(insertHandler(event)).toBe(true);
    expect(mockSelection.insertRawText).toHaveBeenCalledWith('plain');
  });

  it('keeps the formatting of a replaced word', () => {
    const event = withData('insertReplacementText', {
      'text/html': '<span>word</span>',
      'text/plain': 'word',
    });

    expect(insertHandler(event)).toBe(true);
    expect(mockSelection.insertText).toHaveBeenCalledWith('word');
    expect(mockSelection.insertNodes).not.toHaveBeenCalled();
  });

  it('leaves typing to Lexical', () => {
    expect(insertHandler('a')).toBe(false);
    expect(insertHandler({ inputType: 'insertText', data: 'a', dataTransfer: null })).toBe(false);
  });

  it('leaves a drag of its own content to Lexical', () => {
    const data = { 'text/html': '<p>own</p>' };
    const drag = (type) => {
      const event = new Event(type);
      event.dataTransfer = withData('', data).dataTransfer;
      rootEl.dispatchEvent(event);
    };

    drag('dragstart');
    drag('drop');
    // WebKit gives `beforeinput` the content without the mark.
    expect(insertHandler(withData('insertFromDrop', { 'text/html': '<p>own</p>' }))).toBe(false);

    // After the drag has ended, the same mark is filtered like any other drop.
    rootEl.dispatchEvent(new Event('dragend'));
    drag('drop');
    expect(insertHandler(withData('insertFromDrop', data))).toBe(true);
  });

  it('pastes nothing when there is only Lexical JSON', () => {
    const event = {
      preventDefault: jest.fn(),
      clipboardData: {
        getData: (type) => (type === 'application/x-lexical-editor' ? '{}' : ''),
      },
    };

    expect(pasteHandler(event)).toBe(true);
    expect(event.preventDefault).toHaveBeenCalled();
  });
});
