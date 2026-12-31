// markdown-transformers.js
import { $createCodeNode, $isCodeNode } from '@lexical/code';
import { $isLinkNode } from '@lexical/link';
import {
  $convertToMarkdownString,
  BOLD_ITALIC_STAR,
  BOLD_ITALIC_UNDERSCORE,
  BOLD_STAR,
  BOLD_UNDERSCORE,
  CODE,
  HEADING,
  INLINE_CODE,
  ITALIC_STAR,
  ITALIC_UNDERSCORE,
  LINK,
  ORDERED_LIST,
  QUOTE,
  STRIKETHROUGH,
  UNORDERED_LIST,
} from '@lexical/markdown';
import { $isHeadingNode, $isQuoteNode } from '@lexical/rich-text';
import { $isTableNode } from '@lexical/table';
import { $isElementNode, $isLineBreakNode, $isTextNode } from 'lexical';

import { $isImageNode } from '../components/ImageNode';

import { registerCodeLanguage } from './code-language';
import { isSafeUrl } from './sanitize-url';

/**
 * The ``` shortcut, keeping any language name keepCodeLanguages accepts
 * (INV-441). Lexical's own CODE matches only `\w{1,10}`, so c++ and c# make no
 * block at all, and its CodeNode drops any name Prism has not loaded.
 * Serialization is unchanged.
 */
export const CODE_BLOCK = {
  ...CODE,
  // An empty name (a bare fence) is no language: registerCodeLanguage refuses it.
  regExp: /^```([\w#+.-]{0,40})\s/,
  replace: (parentNode, children, match) => {
    const code = $createCodeNode(registerCodeLanguage(match[1]));
    code.append(...children);
    parentNode.replace(code);
    code.select(0, 0);
  },
};

/**
 * A URL and a title are not seen in the editor, so neither may end the link
 * early, or be decoded into something else by whoever renders the Markdown:
 * `&colon;` and `\:` would both turn a relative URL into a `javascript:` one.
 */
const ENTITY_START = /&(?=#?\w+;)/g;
const escapeUrl = (url) =>
  url
    .replace(ENTITY_START, '&amp;')
    // encodeURIComponent leaves brackets alone.
    .replace(/[()<>\\\s]/g, (c) => (c === '(' ? '%28' : c === ')' ? '%29' : encodeURIComponent(c)));
// A blank line in a title would end the link too. A `]` or a backtick in the
// visible text can break the link, and then the title is read as Markdown, so
// it may not hold a link of its own either.
const escapeTitle = (title) =>
  title
    .replace(/\s+/g, ' ')
    .replace(/["\\[\]<]/g, '\\$&')
    .replace(ENTITY_START, '&amp;');

// Not seen in the editor either, so escaped like a title: it may hold no HTML.
const altText = (link) =>
  escapeTitle(
    link
      .getChildren()
      .filter($isImageNode)
      .map((image) => image.getAltText())
      .join(' '),
  )
    .trim()
    .replace(/`/g, '\\`');

/**
 * LINK, but a URL that isSafeUrl refuses is left out of the Markdown and only
 * the link's text is written, and the URL and title are escaped. The editor
 * shows such a link as about:blank; the Markdown would hand the URL itself to
 * whoever renders it.
 */
export const SAFE_LINK = {
  ...LINK,
  export: (node, exportChildren, exportFormat) => {
    if (!$isLinkNode(node) || !isSafeUrl(node.getURL())) return null;
    const title = node.getTitle();
    // A link needs a name: an image's alt text when it holds no other text.
    const text = node.getTextContent().trim() ? node.getTextContent() : altText(node);
    // With no name it is no link, but a space in it still keeps words apart.
    if (!text) return node.getTextContent();
    const link = `[${text}](${escapeUrl(node.getURL())}${title ? ` "${escapeTitle(title)}"` : ''})`;
    // As LINK does: text styles only when the link holds a single text node.
    const child = node.getFirstChild();
    return node.getChildrenSize() === 1 && $isTextNode(child) ? exportFormat(child, link) : link;
  },
};

// Markdown shortcut transformers curated to the node types actually
// registered in the editor (HeadingNode, ListNode/ListItemNode, QuoteNode,
// LinkNode, CodeNode) plus text formats the theme styles.
//
// Deliberately excluded:
// - CHECK_LIST (check lists are not supported)
// - HIGHLIGHT (the 'highlight' text format has no styling in the theme)
export const EDITOR_TRANSFORMERS = [
  // Element transformers (block-level)
  CODE_BLOCK,
  HEADING,
  QUOTE,
  UNORDERED_LIST,
  ORDERED_LIST,
  // Text-format transformers (inline)
  BOLD_ITALIC_STAR,
  BOLD_ITALIC_UNDERSCORE,
  BOLD_STAR,
  BOLD_UNDERSCORE,
  INLINE_CODE,
  ITALIC_STAR,
  ITALIC_UNDERSCORE,
  STRIKETHROUGH,
  // Text-match transformers
  SAFE_LINK,
];

// A fence that nothing in `text` can close: one backtick more than its longest run.
const fenceFor = (text, shortest) =>
  '`'.repeat(Math.max(shortest, ...(text.match(/`+/g) ?? []).map((run) => run.length + 1)));

/**
 * The Markdown of an element that holds blocks, such as a quote or a table cell.
 * Lexical writes them as one run of text, which joins their words.
 */
function $exportBlocks(node, exportChildren) {
  const runs = [];
  for (const child of node.getChildren()) {
    const block = $isElementNode(child) && !child.isInline();
    const last = runs.at(-1);
    if (last && !block && !last.block) last.nodes.push(child);
    else runs.push({ block, nodes: [child] });
  }
  return runs
    .map(({ block, nodes }) => {
      const holder = { getChildren: () => nodes };
      return block ? $convertToMarkdownString(MARKDOWN_EXPORT, holder) : exportChildren(holder);
    })
    .filter(Boolean)
    .join('\n\n');
}

/**
 * The transformers for Markdown output: EDITOR_TRANSFORMERS, with the exports
 * that keep words and meaning (#253) in front, where they are tried first.
 */
export const MARKDOWN_EXPORT = [
  {
    ...QUOTE,
    export: (node, exportChildren) =>
      $isQuoteNode(node)
        ? $exportBlocks(node, exportChildren)
            .split('\n')
            .map((line) => (line ? `> ${line}` : '>'))
            .join('\n')
        : null,
  },
  // There is no table syntax here: each cell is written by itself.
  {
    ...QUOTE,
    export: (node, exportChildren) =>
      $isTableNode(node)
        ? node
            .getChildren()
            .flatMap((row) => row.getChildren())
            .map((cell) => $exportBlocks(cell, exportChildren))
            .filter(Boolean)
            .join('\n\n')
        : null,
  },
  {
    ...HEADING,
    // A heading is one line.
    export: (node, exportChildren) =>
      $isHeadingNode(node)
        ? `${'#'.repeat(Number(node.getTag().slice(1)))} ${exportChildren(node).replace(/\\?\n/g, ' ')}`
        : null,
  },
  {
    ...CODE,
    export: (node) => {
      if (!$isCodeNode(node)) return null;
      const text = node.getTextContent();
      const fence = fenceFor(text, 3);
      return `${fence}${node.getLanguage() || ''}${text ? `\n${text}` : ''}\n${fence}`;
    },
  },
  // A plain new line shows as a space: a backslash keeps the line break.
  {
    ...SAFE_LINK,
    export: (node) => {
      if (!$isLineBreakNode(node)) return null;
      return node.getNextSibling() ? '\\\n' : '';
    },
  },
  // Inline code that holds a backtick.
  {
    ...SAFE_LINK,
    export: (node, exportChildren, exportFormat) => {
      if (!$isTextNode(node) || !node.hasFormat('code')) return null;
      const text = node.getTextContent();
      if (!text.includes('`')) return null;
      const fence = fenceFor(text, 1);
      const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
      // Format a placeholder, so that bold and the like stay around the code.
      // Lexical's own backticks go: inside them, its `**` would show.
      return exportFormat(node, '\u0000')
        .replace(/`/g, '')
        .replace('\u0000', () => `${fence}${pad}${text}${pad}${fence}`);
    },
  },
  ...EDITOR_TRANSFORMERS,
];
