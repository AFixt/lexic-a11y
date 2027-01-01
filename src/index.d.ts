// Public type declarations for @afixt/lexic-a11y.
//
// The source is JavaScript (see docs/adr/0002-remain-on-javascript.md), so these
// declarations are hand-maintained rather than emitted by `tsc`. They describe
// the exports of `src/lib.js` — the entry Rollup builds into `dist/` — and are
// copied to `dist/index.d.ts` by the build. Keep them in sync when the public
// API changes; `npm run types:check` verifies they compile under `strict`.

import type { i18n as I18n } from 'i18next';
import type { Dispatch, ReactElement, SetStateAction } from 'react';

/** Serialization format passed to `onContentChange`. */
export type OutputFormat = 'html' | 'markdown';

/**
 * A formatting control the editor can offer, for {@link EditorProps.allowedFormats}.
 * `code` is inline code; `codeBlock` is a fenced block.
 */
export type EditorFormat =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikethrough'
  | 'code'
  | 'codeBlock'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'h6'
  | 'blockquote'
  | 'link'
  | 'image'
  | 'table'
  | 'bulletList'
  | 'numberedList'
  | 'horizontalRule'
  // Offered only when named; using any of them implies `keepFormatting`.
  | 'textColor'
  | 'highlightColor'
  | 'align'
  | 'indent';

export interface EditorProps {
  /**
   * Called on every edit with the serialized document, in the format chosen by
   * `outputFormat`.
   */
  onContentChange: (content: string) => void;

  /**
   * Format passed to `onContentChange`. Nodes without a Markdown form (tables,
   * images, horizontal rules) are omitted from Markdown output.
   *
   * @defaultValue 'html'
   */
  outputFormat?: OutputFormat;

  /**
   * Optional async upload handler. When provided, the Insert Image dialog gains
   * a drag-and-drop zone and file picker; the handler receives the chosen file
   * and must resolve to the URL to embed. When omitted, the dialog stays
   * URL-only.
   */
  onImageUpload?: (file: File) => Promise<string>;

  /**
   * Optional trusted HTML used to seed the editor once, on mount (e.g. a saved
   * draft or a pre-filled template). Images, tables, and code blocks are
   * preserved. A value that arrives later loads only while the editor is still
   * empty, and later changes are ignored, so user edits are never clobbered.
   * A code block's language (`data-highlight-language` on `<pre>`, or a
   * `language-*` class on its `<code>`) is kept in the HTML output.
   * A name is 1 to 40 ASCII letters, digits or `_ # + . -`. Any other name is
   * dropped, as are reserved ones such as `constructor` or `extend`.
   */
  initialValue?: string;

  /**
   * Whether to render the Document Outline panel below the editing surface.
   * Off by default, so the editor stays minimal chrome and suits short-form
   * embedded fields (a reply box, a ticket description). Pass `true` for
   * long-form authoring, where a live heading map earns its space.
   *
   * @defaultValue false
   */
  showOutline?: boolean;

  /**
   * Optional accessibility checker. When provided, an "Accessibility check"
   * panel appears below the editing surface: it sends the current content to
   * this function as a complete HTML document, lists the issues it resolves to,
   * marks the affected content, and moves the caret to each one on request.
   *
   * The checker usually forwards the document to a server running
   * `@afixt/honu-engine` through the adapter in
   * `@afixt/lexic-a11y/dist/afixt-engine.js`. Omit it and no panel is rendered.
   */
  accessibilityChecker?: AccessibilityChecker;

  /**
   * The formatting the editor offers. When provided, only these controls appear
   * in the toolbar, and only their keyboard and Markdown shortcuts work; for
   * example `['bold', 'italic', 'bulletList', 'numberedList', 'link']` for a
   * field limited to text, lists and links. Undo, redo, clear formatting and
   * help are always available. Omit it for every format.
   *
   * This limits what an author can apply, not what the document can hold:
   * content arriving through paste or `initialValue` is not filtered, so
   * sanitize the output wherever the restriction matters.
   */
  allowedFormats?: readonly EditorFormat[];

  /**
   * Keep formatting that `initialValue` arrives with and the editor has no
   * control for: text and background colour (hex or `rgb()`, not fully
   * transparent), paragraph and heading alignment, paragraph indent, and an
   * ordered list's first number. HTML output only. Contrast is not checked.
   *
   * @default false
   */
  keepFormatting?: boolean;
}

/** What the editor sends to an {@link AccessibilityChecker}. */
export interface AccessibilityCheckRequest {
  /**
   * A complete HTML document (`<!DOCTYPE html>` … `</html>`) whose `<main>`
   * holds the editor's content. Content elements carry a
   * `data-lexic-a11y-ref` attribute the editor uses to place issues back on
   * them; checkers can ignore it.
   */
  html: string;
}

/** One finding, as returned by an {@link AccessibilityChecker}. */
export interface AccessibilityIssue {
  /** Stable identifier, unique within one check. */
  id: string;
  /** Identifier of the rule that produced the finding. */
  ruleId?: string;
  /** Short, human-readable summary. */
  title: string;
  /** Why this element failed. */
  description?: string;
  /** How to fix it. */
  remediation?: string;
  /** Severity label, e.g. `High`. */
  severity?: string;
  /** WCAG success criteria, e.g. `['1.1.1 Non-text Content']`. */
  wcag?: string[];
  /** True when a person must confirm the finding (assisted or manual rules). */
  needsReview?: boolean;
  /**
   * Where the finding is, in the submitted document. The editor tries `xpath`
   * first, then `selector`. Findings on the document wrapper itself (`html`,
   * `head`, `body`, `main`) are dropped: the wrapper is the editor's, not the
   * author's.
   */
  xpath?: string;
  selector?: string;
  /** A page explaining the rule. */
  helpUrl?: string;
}

/** Checks a document and resolves to the issues found in it. */
export type AccessibilityChecker = (
  request: AccessibilityCheckRequest,
) => Promise<AccessibilityIssue[]>;

/**
 * The accessible rich text editor. Self-contained: it creates its own Lexical
 * composer, so it does not need to be wrapped in one.
 */
declare function Editor(props: EditorProps): ReactElement;

export default Editor;

export interface ToolbarPluginProps {
  /** Whether the keyboard-shortcut help overlay is currently open. */
  showDocs: boolean;
  /** State setter used to toggle the help overlay (also bound to Ctrl/Cmd+D). */
  setShowDocs: Dispatch<SetStateAction<boolean>>;
  /** See {@link EditorProps.onImageUpload}. */
  onImageUpload?: (file: File) => Promise<string>;
  /** See {@link EditorProps.allowedFormats}. */
  allowedFormats?: readonly EditorFormat[];
}

/**
 * The editor toolbar.
 *
 * @deprecated It works only inside this package's {@link Editor}, which already
 * includes it. Lexical is bundled into the package, so a host's own
 * `LexicalComposer` is not found and the toolbar throws.
 */
export declare function ToolbarPlugin(props: ToolbarPluginProps): ReactElement;

/**
 * The package's pre-configured `i18next` instance, with the editor's English
 * strings registered. The editor uses it without a provider. Call
 * `addResourceBundle` and `changeLanguage` on it for another language. Do not
 * pass it to an `I18nextProvider` around your app: your own components would
 * get the editor's texts.
 */
export declare const i18n: I18n;
