// Editor.js
import { CodeHighlightNode, CodeNode } from '@lexical/code';
import { $generateHtmlFromNodes } from '@lexical/html';
import { LinkNode } from '@lexical/link';
import { ListItemNode, ListNode } from '@lexical/list';
import { $convertToMarkdownString } from '@lexical/markdown';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import LexicalErrorBoundary from '@lexical/react/LexicalErrorBoundary';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { HorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import { HorizontalRulePlugin } from '@lexical/react/LexicalHorizontalRulePlugin';
import { LinkPlugin } from '@lexical/react/LexicalLinkPlugin';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { MarkdownShortcutPlugin } from '@lexical/react/LexicalMarkdownShortcutPlugin';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { TablePlugin } from '@lexical/react/LexicalTablePlugin';
import { HeadingNode, QuoteNode } from '@lexical/rich-text';
import { TableCellNode, TableNode, TableRowNode } from '@lexical/table';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  HEADING_FORMATS,
  OPT_IN_FORMATS,
  markdownShortcutTransformers,
  useAllowedFormats,
} from '../utils/allowed-formats';
import { onDialogKeyDown } from '../utils/dialog-keys';
import { HostStyleImport, keptAttributes } from '../utils/host-formatting';
import { keptCellStyle } from '../utils/mark-host-styles';
import { MARKDOWN_EXPORT } from '../utils/markdown-transformers';
import { isSafeUrl } from '../utils/sanitize-url';

import { AccessibilityCheckPlugin } from './AccessibilityCheckPlugin';
import { CaptionedTableNode, CaptionedTablePlugin } from './CaptionedTableNode';
import { CodeBlockExitPlugin } from './CodeBlockExitPlugin';
import { FormatControls } from './FormatControls';
import { HeadingOutlinePlugin } from './HeadingOutlinePlugin';
import { ImageNode } from './ImageNode';
import { InitialContentPlugin } from './InitialContentPlugin';
import { InlineDecoratorTypingPlugin } from './InlineDecoratorTypingPlugin';
import { PastePlugin } from './PastePlugin';
import { TableKeysPlugin } from './TableKeysPlugin';
import { ToolbarPlugin } from './ToolbarPlugin';
import { WordCountPlugin } from './WordCountPlugin';
// Temporarily comment out missing imports

const theme = {
  text: {
    bold: 'font-bold',
    italic: 'italic',
    underline: 'underline',
    strikethrough: 'line-through',
    underlineStrikethrough: 'underline line-through',
    code: 'editor-text-code',
  },
  code: 'editor-code-block',
  heading: {
    h1: 'text-3xl font-bold mt-6 mb-4',
    h2: 'text-2xl font-bold mt-5 mb-3',
    h3: 'text-xl font-bold mt-4 mb-2',
    h4: 'text-lg font-bold mt-3 mb-2',
    h5: 'text-base font-bold mt-2 mb-1',
    h6: 'text-sm font-bold mt-2 mb-1',
  },
  list: {
    ul: 'list-disc ml-5 my-2',
    ol: 'list-decimal ml-5 my-2',
    li: 'my-1',
  },
  link: 'text-blue-600 underline',
  table: 'min-w-full border-collapse border border-gray-300 my-4',
  tableRow: 'border-t border-gray-300',
  tableCell: 'border border-gray-300 p-2',
  tableHeader: 'bg-gray-100 font-bold p-2 border border-gray-300',
  // Applied to the table while cells are drag-selected; styled in Editor.css to
  // suppress native text selection so the cell-range highlight reads clearly.
  tableSelection: 'editor-table-selection',
};

const editorConfig = {
  namespace: 'UserContentEditor',
  theme,
  onError(error) {
    throw error;
  },
  nodes: [
    HeadingNode,
    ListNode,
    ListItemNode,
    QuoteNode,
    LinkNode,
    CodeNode,
    CodeHighlightNode,
    HorizontalRuleNode,
    ImageNode,
    TableNode,
    CaptionedTableNode,
    TableRowNode,
    TableCellNode,
    HostStyleImport,
  ],
};

/**
 * A header cell beside data cells heads its row. In the first row it heads its
 * column when any header cell there has a data cell directly below it.
 *
 * @param {HTMLTableCellElement} cell a <th>
 * @returns {boolean} whether the cell heads its row
 */
function isRowHeader(cell) {
  const row = cell.parentElement;
  if (!row.querySelector(':scope > td')) return false;
  const [first, second] = cell.closest('table').rows;
  if (row !== first) return true;
  // A cell that spans rows has itself below it.
  return ![...row.cells].some(
    ({ localName, rowSpan, cellIndex }) =>
      localName === 'th' && rowSpan === 1 && second?.cells.item(cellIndex)?.localName === 'td',
  );
}

/**
 * Lexical puts a nested list in a list item of its own, which assistive
 * technology announces as one more item, with no text, and unrelated to the item
 * above. Move such a list into that item. It stays where it is when there is no
 * item above, or one with no content of its own.
 *
 * @param {HTMLElement} body parsed content
 */
function nestLists(body) {
  const onlyLists = (item) =>
    [...item.childNodes].every(({ nodeName }) => /^[OU]L$/.test(nodeName));
  for (const item of body.querySelectorAll('li')) {
    const above = item.previousElementSibling;
    if (above && !onlyLists(above) && item.hasChildNodes() && onlyLists(item)) {
      above.append(...item.childNodes);
      item.remove();
    }
  }
}

/**
 * Drop every class attribute and mark the row header cells. Done on parsed
 * elements, never by pattern over the string: `class="..."` in the text is the
 * author's content.
 *
 * @param {string} html serialized content
 * @returns {string}
 */
function withoutClasses(html) {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  for (const element of body.querySelectorAll('[class]')) element.removeAttribute('class');
  for (const cell of body.querySelectorAll('th:not([scope])')) {
    if (isRowHeader(cell)) cell.setAttribute('scope', 'row');
  }
  nestLists(body);
  return body.innerHTML;
}

/**
 * Serialize the current editor state to the requested format. Must be called
 * inside an editorState.read()/editor.read() so the Lexical $ helpers have an
 * active state.
 *
 * @param {import('lexical').LexicalEditor} editor
 * @param {'html' | 'markdown'} format
 * @returns {string}
 */
function serializeContent(editor, format, keepFormatting) {
  if (format === 'markdown') {
    // Curated transformer set; images and horizontal rules are omitted, and the
    // cells of a table are written one by one.
    return $convertToMarkdownString(MARKDOWN_EXPORT);
  }

  // Generate HTML with default export (no custom transformer), then strip the
  // theme's utility classes and Lexical's table sizing markup.
  return (
    withoutClasses($generateHtmlFromNodes(editor))
      // List longer tags before their prefixes (pre before p) so the
      // alternation doesn't rewrite <pre> as <p>.
      // Clean heading, quote, paragraph, list, code, and hr tags. A code block keeps
      // its language, which is content rather than styling.
      .replace(/<(h[1-6]|blockquote|pre|p|ul|ol|li|code|hr)([^>]*)>/g, (match, tag, attributes) => {
        const language = tag === 'pre' && attributes.match(/ data-highlight-language="[^"<>]*"/);
        if (language) return `<${tag}${language[0]}>`;
        return keepFormatting ? `<${tag}${keptAttributes(tag, attributes)}>` : `<${tag}>`;
      })
      .replace(/<a([^>]*)(class="[^"]*")([^>]*)>/g, '<a$1$3>') // Clean link tags
      .replace(/<colgroup[^>]*>[\s\S]*?<\/colgroup>/g, '') // Drop Lexical's <colgroup>/<col> sizing markup
      .replace(/<(table|thead|tbody|tr)([^>]*)>/g, '<$1>') // Clean table structure tags
      // Strip inline cell styles at any attribute position; with keepFormatting,
      // keep a cell colour the host set.
      .replace(/(<(td|th)\b[^>]*?)\s+style="([^"]*)"/g, (match, head, tag, style) =>
        keepFormatting ? `${head}${keptCellStyle(tag, style)}` : head,
      )
      .replace(/(<(?:td|th)\b[^>]*?)\s+>/g, '$1>') // Tidy trailing whitespace left by attribute stripping
      // Row header cells are marked above; every other header cell heads a column.
      // The (?![a-z]) guard keeps this from matching <thead>.
      .replace(/<th(?![a-z])(?![^>]*\bscope=)([^>]*)>/g, '<th scope="col"$1>')
  ); // Ensure header cells carry scope
}

/**
 * Re-serialize and emit the current content when the output format changes, so
 * consumers see the new format immediately instead of only after the next edit.
 */
function OutputFormatSync({ outputFormat, keepFormatting, onContentChange }) {
  // A new callback is no new content: hosts often pass an inline function (#274).
  const latest = useRef(onContentChange);
  useEffect(() => {
    latest.current = onContentChange;
  });
  const [editor] = useLexicalComposerContext();
  const isInitialRun = useRef(true);
  useEffect(() => {
    // Skip the mount run — OnChangePlugin already emits the initial content.
    // Only re-emit when the format actually changes afterward.
    if (isInitialRun.current) {
      isInitialRun.current = false;
      return;
    }
    editor.getEditorState().read(() => {
      latest.current(serializeContent(editor, outputFormat, keepFormatting));
    });
  }, [editor, outputFormat, keepFormatting]);
  return null;
}

// What follows a hint in the Markdown auto-formatting sentence: a full stop
// after the last, and no comma between just two ("A and B", not "A, and B").
function hintSeparator(index, count) {
  if (index === count - 1) return '.';
  return count === 2 ? ' ' : ', ';
}

// A translated text with its keys marked `<kbd>…</kbd>`, so that a translation
// can put them anywhere in the sentence.
const withKeys = (text) =>
  text.split(/<\/?kbd>/).map((part, index) =>
    // The parts never move, so their place is their key.
    index % 2 ? <kbd key={index}>{part}</kbd> : part,
  );

/**
 * The help overlay as a modal dialog (#245): it takes the focus, keeps it,
 * closes on Escape and gives the focus back.
 *
 * @param {{ onClose: () => void, children: import('react').ReactNode }} props
 */
function DocsDialog({ onClose, children }) {
  const ref = useRef(null);
  // The text area or the help button: whichever opened it. Read at the first
  // render, because StrictMode runs the effect again with the focus moved.
  const [opener] = useState(() => document.activeElement);
  const [selected] = useState(() => {
    const { anchorNode, anchorOffset, focusNode, focusOffset } = getSelection();
    return anchorNode && [anchorNode, anchorOffset, focusNode, focusOffset];
  });
  useEffect(() => {
    ref.current.querySelector('button').focus();
    // The selection moves too: left in the text, Ctrl+X and typing would change it.
    getSelection().collapse(ref.current, 0);
    return () => {
      // The focus is on the body once the overlay is gone, unless the user put it elsewhere.
      if (document.activeElement === document.body) {
        // In this order: a selection in the text takes the focus with it.
        if (selected) getSelection().setBaseAndExtent(...selected);
        opener.focus();
      }
    };
  }, [opener, selected]);
  return (
    <div
      className="editor-docs-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => onDialogKeyDown(e, onClose)}
      role="presentation"
    >
      <div
        ref={ref}
        className="editor-docs-content"
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-docs-title"
        tabIndex={-1}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Accessible rich-text editor.
 *
 * @param {object} props
 * @param {(content: string) => void} props.onContentChange Called on edit with the
 *   serialized content, in the format selected by `outputFormat`.
 * @param {'html' | 'markdown'} [props.outputFormat] Format passed to
 *   `onContentChange`: cleaned HTML (default) or Markdown. Markdown covers
 *   headings, lists, blockquotes, links, code (inline and fenced blocks), and
 *   bold/italic/strikethrough; nodes without a Markdown representation
 *   (tables, images, horizontal rules) are omitted from Markdown output.
 * @param {(file: File) => Promise<string>} [props.onImageUpload] Optional async
 *   upload handler. When provided, the Insert Image dialog gains a drag-and-drop
 *   zone and file picker; the handler receives the chosen File and must resolve
 *   to the URL to embed. When omitted, the dialog stays URL-only.
 * @param {string} [props.initialValue] Optional trusted HTML used to seed the
 *   editor once, on mount (e.g. a saved draft or a pre-filled template). The
 *   content is converted faithfully — images, tables, and code blocks are
 *   preserved. Later changes to this prop are ignored so user edits are never
 *   clobbered.
 * @param {boolean} [props.showOutline] Whether to render the Document Outline
 *   panel below the editing surface. Defaults to `false`, so the editor stays
 *   minimal chrome by default and suits short-form embedded fields (a reply
 *   box, a ticket description). Pass `true` for long-form authoring, where a
 *   live heading map earns its space.
 * @param {(request: { html: string }) => Promise<object[]>} [props.accessibilityChecker]
 *   Optional checker (normally @afixt/honu-engine on the host's server, via
 *   `dist/afixt-engine.js`). When provided, an Accessibility check panel below
 *   the editing surface sends it the content and shows the issues in context.
 * @param {string[]} [props.allowedFormats] Formatting the editor offers. When
 *   provided, only these toolbar controls render, and only their keyboard and
 *   Markdown shortcuts work. Omit it for every format. Undo, redo, clear
 *   formatting and help are always available. Content arriving through paste or
 *   `initialValue` is not filtered.
 * @param {boolean} [props.keepFormatting] Keep formatting that `initialValue`
 *   arrives with and the editor has no control for: text and background colour,
 *   paragraph and heading alignment, paragraph indent, and an ordered list's
 *   first number. HTML output only. Defaults to `false`.
 */
export default function Editor({
  onContentChange,
  outputFormat = 'html',
  onImageUpload,
  initialValue,
  showOutline = false,
  accessibilityChecker,
  allowedFormats,
  keepFormatting = false,
}) {
  const { t } = useTranslation();
  const [showDocs, setShowDocs] = useState(false);
  const [, setHtmlOutput] = useState('');
  const allowed = useAllowedFormats(allowedFormats);
  const can = (format) => allowed.has(format);
  const hasFormatControls = OPT_IN_FORMATS.some(can);
  // A control's work must reach the output, so offering one keeps formatting.
  const keeps = keepFormatting || hasFormatControls;
  const shortcutTransformers = useMemo(() => markdownShortcutTransformers(allowed), [allowed]);
  const headingLevels = HEADING_FORMATS.filter(can).map((format) => format.slice(1));
  // Markdown auto-formatting hints for the help overlay, in sentence order
  const headingKeys =
    headingLevels.length === HEADING_FORMATS.length
      ? '<kbd>#</kbd>–<kbd>######</kbd>'
      : headingLevels
          .map((level) => `<kbd>${'#'.repeat(Number(level))}</kbd>`)
          .join(` ${t('helpOr')} `);
  const markdownHints = [
    headingLevels.length > 0 && {
      key: 'heading',
      content: withKeys(t('helpHintHeadings', { keys: headingKeys })),
    },
    ...[
      ['blockquote', 'helpHintBlockquote'],
      ['bulletList', 'helpHintBulletList'],
      ['numberedList', 'helpHintNumberedList'],
      ['bold', 'helpHintBold'],
      ['italic', 'helpHintItalic'],
      ['code', 'helpHintCode'],
      ['codeBlock', 'helpHintCodeBlock'],
      ['link', 'helpHintLink'],
    ].map(([format, key]) => can(format) && { key: format, content: withKeys(t(key)) }),
  ].filter(Boolean);

  return (
    <LexicalComposer initialConfig={editorConfig}>
      {/* The toolbar's shortcuts act on keys pressed in here. No box of its own. */}
      <div className="lexical-accessible-editor" style={{ display: 'contents' }}>
        <ToolbarPlugin
          showDocs={showDocs}
          setShowDocs={setShowDocs}
          onImageUpload={onImageUpload}
          allowedFormats={allowedFormats}
        />
        {hasFormatControls ? <FormatControls can={can} /> : null}

        <div className="editor-container">
          <div className="editor-content-area">
            <RichTextPlugin
              contentEditable={
                <ContentEditable className="editor-input" ariaLabel={t('editorContent')} />
              }
              placeholder={<div className="editor-placeholder">{t('placeholder')}</div>}
              ErrorBoundary={LexicalErrorBoundary}
            />
            <HistoryPlugin />
            <HorizontalRulePlugin />
            <LinkPlugin validateUrl={isSafeUrl} />
            <ListPlugin />
            <MarkdownShortcutPlugin transformers={shortcutTransformers} />
            <PastePlugin />
            <InlineDecoratorTypingPlugin />
            <CodeBlockExitPlugin />
            <TableKeysPlugin />
            <TablePlugin />
            <CaptionedTablePlugin />
            {initialValue ? (
              <InitialContentPlugin html={initialValue} keepFormatting={keeps} />
            ) : null}
            {/* A moved caret is no edit: it must not mark a host's form as changed (#268). */}
            <OnChangePlugin
              ignoreSelectionChange
              onChange={(editorState, editor) => {
                editorState.read(() => {
                  const serialized = serializeContent(editor, outputFormat, keeps);
                  setHtmlOutput(serialized);
                  onContentChange(serialized);
                });
              }}
            />
            <OutputFormatSync
              outputFormat={outputFormat}
              keepFormatting={keeps}
              onContentChange={onContentChange}
            />
          </div>
          {accessibilityChecker ? (
            <AccessibilityCheckPlugin checker={accessibilityChecker} />
          ) : null}
          {showOutline ? <HeadingOutlinePlugin /> : null}
          <WordCountPlugin />
        </div>

        {showDocs ? (
          <DocsDialog onClose={() => setShowDocs(false)}>
            <div className="editor-docs-header">
              <h2 id="editor-docs-title">{t('helpTitle')}</h2>
              <button
                type="button"
                onClick={() => setShowDocs(false)}
                aria-label={t('helpClose')}
                className="close-docs-button"
              >
                &times;
              </button>
            </div>
            <div className="editor-docs-body">
              <p className="editor-docs-platform-note">{withKeys(t('helpMacNote'))}</p>
              <div className="shortcuts-sections">
                <section className="shortcuts-section">
                  <h3>{t('helpTextFormatting')}</h3>
                  <dl className="shortcuts-list">
                    {can('bold') ? (
                      <div className="shortcut-row">
                        <dt>
                          <kbd>Ctrl</kbd> + <kbd>B</kbd>
                        </dt>
                        <dd>{t('bold')}</dd>
                      </div>
                    ) : null}
                    {can('italic') ? (
                      <div className="shortcut-row">
                        <dt>
                          <kbd>Ctrl</kbd> + <kbd>I</kbd>
                        </dt>
                        <dd>{t('italic')}</dd>
                      </div>
                    ) : null}
                    {can('underline') ? (
                      <div className="shortcut-row">
                        <dt>
                          <kbd>Ctrl</kbd> + <kbd>U</kbd>
                        </dt>
                        <dd>{t('underline')}</dd>
                      </div>
                    ) : null}
                    {can('strikethrough') ? (
                      <div className="shortcut-row">
                        <dt>
                          <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>X</kbd>
                        </dt>
                        <dd>{t('strikethrough')}</dd>
                      </div>
                    ) : null}
                    {can('code') ? (
                      <div className="shortcut-row">
                        <dt>
                          <kbd>Ctrl</kbd> + <kbd>E</kbd>
                        </dt>
                        <dd>{t('helpInlineCode')}</dd>
                      </div>
                    ) : null}
                    <div className="shortcut-row">
                      <dt>
                        <kbd>Ctrl</kbd> + <kbd>\</kbd>
                      </dt>
                      <dd>{t('helpClearFormatting')}</dd>
                    </div>
                  </dl>
                </section>

                {headingLevels.length > 0 ? (
                  <section className="shortcuts-section">
                    <h3>{t('helpHeadings')}</h3>
                    <dl className="shortcuts-list">
                      {headingLevels.length === HEADING_FORMATS.length ? (
                        <div className="shortcut-row">
                          <dt>
                            <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>1</kbd>–<kbd>6</kbd>
                          </dt>
                          <dd>{t('helpHeadingRange')}</dd>
                        </div>
                      ) : (
                        headingLevels.map((level) => (
                          <div className="shortcut-row" key={level}>
                            <dt>
                              <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>{level}</kbd>
                            </dt>
                            <dd>{t('helpHeadingLevel', { level })}</dd>
                          </div>
                        ))
                      )}
                    </dl>
                  </section>
                ) : null}

                {can('bulletList') ||
                can('numberedList') ||
                can('blockquote') ||
                can('codeBlock') ? (
                  <section className="shortcuts-section">
                    <h3>{t('helpBlocksAndLists')}</h3>
                    <dl className="shortcuts-list">
                      {can('bulletList') ? (
                        <div className="shortcut-row">
                          <dt>
                            <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>8</kbd>
                          </dt>
                          <dd>{t('helpBulletList')}</dd>
                        </div>
                      ) : null}
                      {can('numberedList') ? (
                        <div className="shortcut-row">
                          <dt>
                            <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>7</kbd>
                          </dt>
                          <dd>{t('helpNumberedList')}</dd>
                        </div>
                      ) : null}
                      {can('blockquote') ? (
                        <div className="shortcut-row">
                          <dt>
                            <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Q</kbd>
                          </dt>
                          <dd>{t('blockquote')}</dd>
                        </div>
                      ) : null}
                      {can('codeBlock') ? (
                        <div className="shortcut-row">
                          <dt>
                            <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>E</kbd>
                          </dt>
                          <dd>{t('helpCodeBlock')}</dd>
                        </div>
                      ) : null}
                      {can('codeBlock') ? (
                        <div className="shortcut-row">
                          <dt>
                            <kbd>{t('helpDownArrow')}</kbd>
                          </dt>
                          <dd>{t('helpLeaveCodeBlock')}</dd>
                        </div>
                      ) : null}
                    </dl>
                  </section>
                ) : null}

                {can('link') || can('image') || can('table') || can('horizontalRule') ? (
                  <section className="shortcuts-section">
                    <h3>{t('helpInsert')}</h3>
                    <dl className="shortcuts-list">
                      {can('link') ? (
                        <div className="shortcut-row">
                          <dt>
                            <kbd>Ctrl</kbd> + <kbd>K</kbd>
                          </dt>
                          <dd>{t('helpLink')}</dd>
                        </div>
                      ) : null}
                      {can('image') ? (
                        <div className="shortcut-row">
                          <dt>
                            <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd>
                          </dt>
                          <dd>{t('helpImage')}</dd>
                        </div>
                      ) : null}
                      {can('table') ? (
                        <div className="shortcut-row">
                          <dt>
                            <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>L</kbd>
                          </dt>
                          <dd>{t('helpTable')}</dd>
                        </div>
                      ) : null}
                      {can('horizontalRule') ? (
                        <div className="shortcut-row">
                          <dt>
                            <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>-</kbd>
                          </dt>
                          <dd>{t('helpRule')}</dd>
                        </div>
                      ) : null}
                    </dl>
                  </section>
                ) : null}

                <section className="shortcuts-section">
                  <h3>{t('helpEditing')}</h3>
                  <dl className="shortcuts-list">
                    <div className="shortcut-row">
                      <dt>
                        <kbd>Ctrl</kbd> + <kbd>Z</kbd>
                      </dt>
                      <dd>{t('undo')}</dd>
                    </div>
                    <div className="shortcut-row">
                      <dt>
                        <kbd>Ctrl</kbd> + <kbd>Y</kbd> / <kbd>Ctrl</kbd> + <kbd>Shift</kbd> +{' '}
                        <kbd>Z</kbd>
                      </dt>
                      <dd>{t('redo')}</dd>
                    </div>
                    <div className="shortcut-row">
                      <dt>
                        <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>V</kbd>
                      </dt>
                      <dd>{t('helpPastePlain')}</dd>
                    </div>
                  </dl>
                </section>

                <section className="shortcuts-section">
                  <h3>{t('helpNavigation')}</h3>
                  <dl className="shortcuts-list">
                    <div className="shortcut-row">
                      <dt>
                        <kbd>Ctrl</kbd> + <kbd>D</kbd>
                      </dt>
                      <dd>{t('helpToggle')}</dd>
                    </div>
                    <div className="shortcut-row">
                      <dt>
                        <kbd>Esc</kbd>
                      </dt>
                      <dd>{t('helpEscape')}</dd>
                    </div>
                    <div className="shortcut-row">
                      <dt>
                        <kbd>←</kbd> / <kbd>→</kbd>
                      </dt>
                      <dd>{t('helpMove')}</dd>
                    </div>
                    <div className="shortcut-row">
                      <dt>
                        <kbd>Home</kbd> / <kbd>End</kbd>
                      </dt>
                      <dd>{t('helpFirstLast')}</dd>
                    </div>
                  </dl>
                </section>
              </div>

              {markdownHints.length > 0 ? (
                <>
                  <h3>{t('helpMarkdown')}</h3>
                  <p>
                    {t('helpMarkdownIntro')}{' '}
                    {markdownHints.map((hint, index) => (
                      <Fragment key={hint.key}>
                        {index > 0 && index === markdownHints.length - 1
                          ? `${t('helpAnd')} `
                          : null}
                        {hint.content}
                        {hintSeparator(index, markdownHints.length)}
                      </Fragment>
                    ))}
                  </p>
                </>
              ) : null}
            </div>
          </DocsDialog>
        ) : null}
      </div>
    </LexicalComposer>
  );
}
