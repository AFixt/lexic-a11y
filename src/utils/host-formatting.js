// host-formatting.js
// `keepFormatting`: formatting a host's content arrives with that the editor
// has no control for. It is kept through editing, not offered. Applies to
// `initialValue` only; pasted content is still sanitized.
import { $isTextNode, DecoratorNode } from 'lexical';

import { hostStyles } from './mark-host-styles';

/** Add the host's style to each text node made from a marked span. */
function applyStyle(style) {
  return (child) => {
    // The inner span's declarations come last, so they win.
    if ($isTextNode(child)) child.setStyle(`${style}${child.getStyle()}`);
    return child;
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
        return style
          ? { priority: 1, conversion: () => ({ node: null, forChild: applyStyle(style) }) }
          : null;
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
 * The attributes a cleaned block tag keeps: its alignment and indent, and an
 * ordered list's first number.
 *
 * @param {string} tag lower-case element name
 * @param {string} attributes the tag's serialized attributes
 * @returns {string} what to write after the tag name
 */
export function keptAttributes(tag, attributes) {
  if (tag === 'ol') return attributes.match(/ start="\d+"/)?.[0] ?? '';
  if (!/^(p|h[1-6])$/.test(tag)) return '';
  const style = attributes.match(/ style="([^"<>]*)"/)?.[1] ?? '';
  const kept = style
    .split(';')
    .map((declaration) => declaration.trim())
    .filter((declaration) => BLOCK_STYLES.includes(declaration.split(':')[0]));
  return kept.length > 0 ? ` style="${kept.join('; ')};"` : '';
}
