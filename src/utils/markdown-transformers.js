// markdown-transformers.js
import { $createCodeNode } from '@lexical/code';
import { $isLinkNode } from '@lexical/link';
import {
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
 * LINK, but a URL that isSafeUrl refuses is left out of the Markdown and only
 * the link's text is written. The editor shows such a link as about:blank; the
 * Markdown would hand the URL itself to whoever renders it.
 */
export const SAFE_LINK = {
  ...LINK,
  export: (node, exportChildren, exportFormat) =>
    $isLinkNode(node) && !isSafeUrl(node.getURL())
      ? null
      : LINK.export(node, exportChildren, exportFormat),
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
