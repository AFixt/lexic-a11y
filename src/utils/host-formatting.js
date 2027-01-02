// host-formatting.js
// `keepFormatting`: formatting a host's content arrives with that the editor
// has no control for. It is kept through editing, not offered. Applies to
// `initialValue` only; pasted content is still sanitized.
import { $isTextNode, DecoratorNode, TextNode } from 'lexical';

import { hostStyles } from './mark-host-styles';

/**
 * Convert a marked span as Lexical would (bold, italic, sub and superscript
 * come from its style), then add the host's colour. Lexical runs one conversion
 * per element, so claiming the span means doing its default one too.
 */
function withColour(element, style) {
  const base = TextNode.importDOM().span(element).conversion(element);
  return {
    node: null,
    forChild: (child, parent) => {
      const node = base.forChild(child, parent);
      // The inner span's declarations come last, so they win.
      if ($isTextNode(node)) node.setStyle(`${style}${node.getStyle()}`);
      return node;
    },
  };
}

/**
 * Registered only for its HTML import: Lexical reads no colour from a span.
 * It claims marked spans alone, so other content converts as before. It is
 * never created.
 */
export class HostStyleImport extends DecoratorNode {
  static getType() {
    return 'host-style-import';
  }

  static clone(node) {
    return new HostStyleImport(node.__key);
  }

  static importJSON() {
    return new HostStyleImport();
  }

  static importDOM() {
    return {
      span: (element) => {
        const style = hostStyles.get(element);
        return style ? { priority: 1, conversion: () => withColour(element, style) } : null;
      },
    };
  }

  exportJSON() {
    return { type: 'host-style-import', version: 1 };
  }

  createDOM() {
    return document.createElement('span');
  }

  updateDOM() {
    return false;
  }

  decorate() {
    return null;
  }
}

// What each element may keep in the output.
const BLOCK_STYLES = ['text-align', 'text-indent'];

/**
 * Lexical exports an indent level as 20px of text-indent, which moves the first
 * line alone. Write what the editor shows: the whole block, 40px a level.
 */
function asShown(declaration) {
  const indent = declaration.match(/^text-indent:\s*(\d+)px$/)?.[1];
  return indent ? `padding-inline-start: ${Number(indent) * 2}px` : declaration;
}

/**
 * The attributes a cleaned block element keeps: its alignment and indent, and an
 * ordered list's first number.
 *
 * @param {Element} element a serialized block
 * @returns {Record<string, string>} the attributes to write back
 */
export function keptAttributes(element) {
  const { localName } = element;
  if (localName === 'ol') {
    const start = element.getAttribute('start');
    return /^-?\d+$/.test(start) ? { start } : {};
  }
  if (!/^(p|h[1-6]|blockquote)$/.test(localName)) return {};
  const kept = (element.getAttribute('style') ?? '')
    .split(';')
    .map((declaration) => declaration.trim())
    .filter((declaration) => BLOCK_STYLES.includes(declaration.split(':')[0]))
    .map(asShown);
  return kept.length > 0 ? { style: `${kept.join('; ')};` } : {};
}
