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

// Whether each `]` in `text` closes a `[` of it, and none is left open.
function isPaired(text) {
  let depth = 0;
  for (const char of text) {
    if (char === '[') depth += 1;
    else if (char === ']') depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

// The visible text of a link (#397). A bracket with no partner would end the
// link early, and `](` would make one of its own; a `\` would take what follows.
const escapeText = (text) => {
  const escaped = text.replace(/\\/g, '\\\\');
  return isPaired(text) && !text.includes('](') ? escaped : escaped.replace(/[[\]]/g, '\\$&');
};

// The end of a text right before a link: a `!` would make an image of the link,
// and a single `\` would take its `[`.
const escapeBeforeLink = (text) =>
  text.replace(/(\\*)(!?)$/, (end, slashes, bang) => {
    const isEven = slashes.length % 2 === 0;
    if (bang) return isEven ? `${slashes}\\!` : end;
    return isEven ? end : `${slashes}\\`;
  });

// A fence that nothing in `text` can close: one backtick more than its longest run.
const fenceFor = (text, shortest) =>
  '`'.repeat(Math.max(shortest, ...(text.match(/`+/g) ?? []).map((run) => run.length + 1)));

const codeSpan = (text) => {
  const fence = fenceFor(text, 1);
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${text}${pad}${fence}`;
};

const $onlyText = (link) => {
  const child = link.getFirstChild();
  return link.getChildrenSize() === 1 && $isTextNode(child) ? child : null;
};

// What stands between a link's brackets.
function $linkName(link) {
  const text = link.getTextContent();
  // A link needs a name: an image's alt text, escaped already, when it has no text.
  if (!text.trim()) return altText(link);
  // Code goes inside the brackets: around the link it would be no link.
  return $onlyText(link)?.hasFormat('code') ? codeSpan(text) : escapeText(text);
}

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
    const name = $linkName(node);
    // With no name it is no link, but a space in it still keeps words apart.
    if (!name) return node.getTextContent();
    const link = `[${name}](${escapeUrl(node.getURL())}${title ? ` "${escapeTitle(title)}"` : ''})`;
    // As LINK does: text styles only when the link holds a single text node.
    const only = $onlyText(node);
    return only ? exportFormat(only, link) : link;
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

// In this order when they last as long: `~~*a*~~` reads, `*~~a~~*` does not.
const MARKS = { strikethrough: '~~', bold: '**', italic: '*' };

// The text node that gives a node its style: itself, or a link's only child.
const $styled = (node) => {
  if ($isTextNode(node)) return node;
  if (!$isLinkNode(node) || !isSafeUrl(node.getURL()) || node.getChildrenSize() !== 1) return null;
  return $isTextNode(node.getFirstChild()) ? node.getFirstChild() : null;
};

const $formats = (node) => Object.keys(MARKS).filter((format) => $styled(node).hasFormat(format));

// The styled node before or after this one on its line. Spaces do not count.
function $neighbour(node, backward) {
  const step = (from) => (backward ? from.getPreviousSibling() : from.getNextSibling());
  let other = step(node);
  // Spaces, and a link that holds only a space, are passed over.
  while (other && $styled(other) && !other.getTextContent().trim()) other = step(other);
  return other && $styled(other) ? other : null;
}

// How many nodes from here on have the format.
function $lasting(node, format) {
  let count = 0;
  for (let at = node; at && $formats(at).includes(format); at = $neighbour(at, false)) count += 1;
  return count;
}

// The marks of each node of the line that is being written.
const marksInLine = new Map();

/**
 * The marks a node opens and closes. A mark stays open while the next node has
 * its style, and the one that lasts longest opens outermost, so that
 * overlapping bold and italic nest.
 */
function $marks(node) {
  // The export goes through a line in order: read it once, at its first node.
  // From the start for every node, the time grew with the square of the line.
  if (!$neighbour(node, true)) $readLine(node);
  return marksInLine.get(node.getKey());
}

function $readLine(first) {
  marksInLine.clear();
  let open = [];
  let closedBefore = false;
  for (let here = first; here; ) {
    const at = here;
    const next = $neighbour(at, false);
    const opens = $formats(at)
      .filter((format) => !open.includes(format))
      .sort((a, b) => $lasting(at, b) - $lasting(at, a));
    const all = [...open, ...opens];
    const wanted = next ? $formats(next) : [];
    const end = all.findIndex((format) => !wanted.includes(format));
    const kept = end < 0 ? all.length : end;
    const closes = all.slice(kept).reverse();
    marksInLine.set(at.getKey(), { opens, closes, closedBefore });
    open = all.slice(0, kept);
    closedBefore = closes.length > 0;
    here = next;
  }
}

// Would this node be written as a letter or digit right against its neighbour,
// with no mark or backtick between them?
const bare = (other, formats) =>
  $isTextNode(other) &&
  !other.hasFormat('code') &&
  $formats(other).every((format) => formats.includes(format));

// CommonMark reads no mark between a letter and punctuation, as in `say**"hi"**`,
// so such punctuation stays outside the marks.
function $outside(node, core, { opens, closes, closedBefore }) {
  const previous = node.getPreviousSibling();
  const next = node.getNextSibling();
  const formats = $formats(node);
  const tight = (other, edge) => bare(other, formats) && edge.test(other.getTextContent());
  const before =
    opens.length && !closedBefore && tight(previous, /[\p{L}\p{N}]$/u)
      ? core.match(/^[\p{P}\p{S}]*/u)[0]
      : '';
  const after =
    closes.length && tight(next, /^[\p{L}\p{N}]/u) ? core.match(/[\p{P}\p{S}]*$/u)[0] : '';
  if (before.length + after.length >= core.length) return ['', core, ''];
  return [before, core.slice(before.length, core.length - after.length), after];
}

// A text node, or `link` for a link, with the marks that belong at it.
function $inStyle(node, link) {
  let content = link ?? node.getTextContent();
  if (!link && !node.hasFormat('code') && $isLinkNode(node.getNextSibling())) {
    content = escapeBeforeLink(content);
  }
  const trimmed = content.trim();
  if (!trimmed) return content;
  const [lead, trail] = [
    content.slice(0, content.indexOf(trimmed)),
    content.trimStart().slice(trimmed.length),
  ];
  const marks = $marks(node);
  const code = !link && node.hasFormat('code');
  let [before, core, after] = ['', code ? codeSpan(trimmed) : trimmed, ''];
  if (!link && !code) [before, core, after] = $outside(node, core, marks);
  const tags = (formats) => formats.map((format) => MARKS[format]).join('');
  return `${lead}${before}${tags(marks.opens)}${core}${tags(marks.closes)}${after}${trail}`;
}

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
  // Text and links with their styles: Lexical closes them in a fixed order.
  { ...SAFE_LINK, export: (node) => ($isTextNode(node) ? $inStyle(node) : null) },
  {
    ...SAFE_LINK,
    export: (node, exportChildren) =>
      SAFE_LINK.export(node, exportChildren, (child, link) => $inStyle(node, link)),
  },
  ...EDITOR_TRANSFORMERS,
];
