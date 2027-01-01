import { render } from '@testing-library/react';

import { InitialContentPlugin } from '../components/InitialContentPlugin';

// Run editor.update callbacks synchronously so the seeding logic executes.
const mockEditor = { update: jest.fn((cb) => cb()), registerRootListener: jest.fn() };
const mockRoot = {
  clear: jest.fn(),
  select: jest.fn(),
  append: jest.fn(),
  getChildren: () => [],
  getChildrenSize: () => 0,
};
const mockLast = { getFormat: () => 1, getStyle: () => 'color: red;' };
const mockSelection = { insertNodes: jest.fn(), anchor: { getNode: () => mockLast } };

jest.mock('@lexical/react/LexicalComposerContext', () => ({
  useLexicalComposerContext: () => [mockEditor],
}));

jest.mock('lexical', () => ({
  $getRoot: () => mockRoot,
  $getSelection: () => mockSelection,
  $isRangeSelection: jest.fn(() => true),
  $isTextNode: jest.fn((node) => node === mockLast),
}));

jest.mock('@lexical/html', () => ({
  $generateNodesFromDOM: jest.fn(() => ['node-1', 'node-2']),
}));

jest.mock('../utils/html-to-nodes', () => ({
  parseHtml: jest.fn(() => 'dom'),
}));

const { $generateNodesFromDOM } = require('@lexical/html');
const { $isRangeSelection } = require('lexical');

const { parseHtml } = require('../utils/html-to-nodes');

describe('InitialContentPlugin', () => {
  beforeEach(() => {
    mockEditor.update.mockClear();
    mockRoot.clear.mockClear();
    mockRoot.select.mockClear();
    mockRoot.append.mockClear();
    mockSelection.insertNodes.mockClear();
    parseHtml.mockClear();
    $generateNodesFromDOM.mockClear();
    $isRangeSelection.mockReturnValue(true);
  });

  it('seeds the editor with the converted nodes on mount', () => {
    render(<InitialContentPlugin html="<p>Hello</p>" />);

    expect(parseHtml).toHaveBeenCalledWith('<p>Hello</p>', undefined);
    expect($generateNodesFromDOM).toHaveBeenCalledWith(mockEditor, 'dom');
    expect(mockRoot.clear).toHaveBeenCalledTimes(1);
    expect(mockRoot.select).toHaveBeenCalledTimes(1);
    expect(mockSelection.insertNodes).toHaveBeenCalledWith(['node-1', 'node-2']);
  });

  // Loading leaves the caret at the end, where focus changes nothing (#351).
  it('leaves typing at the end in the format of the text there', () => {
    render(<InitialContentPlugin html="<p><b>Hello</b></p>" />);

    expect(mockSelection.format).toBe(1);
    expect(mockSelection.style).toBe('color: red;');
  });

  // WebKit can commit the update in progress from inside DOMParser (#219).
  it('parses the HTML before the editor update starts', () => {
    render(<InitialContentPlugin html="<p>Hello</p>" />);

    expect(parseHtml.mock.invocationCallOrder[0]).toBeLessThan(
      mockEditor.update.mock.invocationCallOrder[0],
    );
  });

  it('is a no-op when html is empty', () => {
    render(<InitialContentPlugin html="" />);

    expect(mockEditor.update).not.toHaveBeenCalled();
    expect(parseHtml).not.toHaveBeenCalled();
  });

  it('is a no-op when html is omitted', () => {
    render(<InitialContentPlugin />);

    expect(mockEditor.update).not.toHaveBeenCalled();
  });

  it('seeds only once even if re-rendered with new html', () => {
    const { rerender } = render(<InitialContentPlugin html="<p>One</p>" />);
    rerender(<InitialContentPlugin html="<p>Two</p>" />);

    expect(parseHtml).toHaveBeenCalledTimes(1);
    expect(parseHtml).toHaveBeenCalledWith('<p>One</p>', undefined);
  });

  it('falls back to appending nodes to root when there is no range selection', () => {
    $isRangeSelection.mockReturnValue(false);

    render(<InitialContentPlugin html="<p>Hello</p>" />);

    expect(mockSelection.insertNodes).not.toHaveBeenCalled();
    expect(mockRoot.append).toHaveBeenCalledWith('node-1', 'node-2');
  });

  it('keeps the caret of loading out of the page', () => {
    render(<InitialContentPlugin html="<p>Hello</p>" />);
    expect(mockEditor.update).toHaveBeenCalledWith(expect.any(Function), {
      tag: 'collaboration',
    });

    // Attached again without the focus: what Lexical wrote into the page goes.
    const listener = mockEditor.registerRootListener.mock.calls.at(-1)[0];
    const root = document.createElement('div');
    root.textContent = 'Hello';
    document.body.append(root);
    window.getSelection().collapse(root.firstChild, 5);
    listener(root);

    expect(window.getSelection().anchorNode).toBeNull();
    root.remove();
  });
});
