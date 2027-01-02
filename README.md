# lexic-a11y: An accessible Lexical Rich Text Editor Package

An accessible and internationalized rich text editor built with React and
Lexical. This package provides a modular editor focused on accessibility that
supports core formatting options. It is designed to be easily integrated into
any React application and to serve as a reusable component for projects that
need keyboard-accessible text editing with ARIA roles and semantic output.

## Overview

lexic-a11y is a self-contained, React-based editor that emphasizes
accessibility, extensibility, and internationalization. It leverages the modern
Lexical framework by Meta to provide a headless editing experience that can be
easily extended and customized. Designed with the WCAG success criteria in mind,
it provides keyboard shortcuts and accessibility features that make rich text
editing more accessible to all users.

## What It Does

- Rich Text Editing: Offers essential text formatting including bold, italic,
  underline, strikethrough, inline code, and a full range of headings (H1–H6).
- Block Content: Blockquotes, fenced code blocks, horizontal rules, tables with
  a real header row, and images that require alt text (or an explicit
  "decorative" opt-out).
- List Support: Create and manage ordered and unordered lists with proper
  semantic structure.
- Link Management: Insert and edit hyperlinks with an accessible dialog
  interface, with URL scheme validation that rejects unsafe protocols.
- Markdown Shortcuts: Type `#`, `>`, `-`, `1.`, `**bold**`, `` `code` ``,
  ` ``` ` fences, and friends to format as you go; content can also be
  serialized to Markdown.
- Live Document Outline: Opt in with `showOutline` for a running list of the
  document's headings, with WCAG-aligned warnings for skipped heading levels and
  multiple H1s. It is a labelled list, so it contributes neither a heading nor a
  landmark to the host page's structure.
- Word and Character Count: Debounced counts surfaced in a polite live region.
- Paste Sanitization: Pasted markup from Word or Google Docs is cleaned to
  semantic HTML; Ctrl/Cmd+Shift+V pastes as plain text.
- Keyboard Shortcuts: Implements a variety of keyboard shortcuts for quick
  formatting actions (e.g., Ctrl/Cmd+B for bold, Ctrl/Cmd+Alt+1 for Heading 1)
  and efficient navigation.
- Documentation: Provides an overlay with available keyboard shortcuts and usage
  tips (Ctrl/Cmd+D).
- Internationalization (i18n): Integrated with react-i18next to allow
  localization of toolbar labels and prompts, making it adaptable for
  multi-language projects.
- Accessibility: Designed with accessibility in mind, including ARIA roles,
  keyboard navigability, and semantic output, to support WCAG conformance in the
  pages that use it. Conformance is a property of the whole page, not of a
  component on its own, and this package makes no conformance claim.

## Features

- Core Formatting Options:
  - Text Styling: Bold, Italic, Underline, Strikethrough, inline code.
  - Headings: H1 through H6 with both toolbar buttons and keyboard shortcuts.
- List Formatting:
  - Ordered Lists: Create numbered lists with proper semantic structure.
  - Unordered Lists: Create bullet lists with proper semantic structure.
- Content Elements:
  - Links: Insert and edit hyperlinks with an accessible dialog.
  - Images: Insert by URL, or via the optional `onImageUpload` handler with a
    drag-and-drop zone and file picker. Alt text is required before the image
    can be inserted, unless it is explicitly marked decorative (`alt=""`).
  - Tables: Insert with a header row; exported with `scope="col"`, or
    `scope="row"` for the header cells of a header column.
  - Blockquotes, fenced code blocks, and horizontal rules.
- Output Formats:
  - Clean HTML (utility classes and Lexical's sizing markup stripped) or
    Markdown, selected with the `outputFormat` prop.
- Internationalization (i18n):
  - Built-in support using react-i18next.
  - Easy to add new languages and localize toolbar and prompt texts.
- Accessibility:
  - ARIA roles and labels throughout the UI.
  - Fully keyboard accessible, including a roving-tabindex toolbar.
  - Optional in-context accessibility checking with @afixt/honu-engine (see the
    `accessibilityChecker` prop).
  - Semantic HTML output for screen readers and other assistive technologies.

### Keyboard shortcuts

On macOS use <kbd>Cmd</kbd> wherever <kbd>Ctrl</kbd> is shown. The same list is
available in-app from the help overlay (<kbd>Ctrl</kbd>+<kbd>D</kbd>).

Where a key types another script, or a letter outside ASCII, its place on a US
keyboard counts: <kbd>Ctrl</kbd>+<kbd>K</kbd> works on a Russian or Greek
keyboard.

| Shortcut             | Action                                 |
| -------------------- | -------------------------------------- |
| `Ctrl+B` / `I` / `U` | Bold / Italic / Underline              |
| `Ctrl+Shift+X`       | Strikethrough                          |
| `Ctrl+E`             | Inline code                            |
| `Ctrl+Shift+E`       | Code block                             |
| `Down arrow`         | Leave a code block, from its last line |
| `Ctrl+\`             | Clear formatting                       |
| `Ctrl+Alt+[1–6]`     | Heading 1–6                            |
| `Ctrl+Shift+7`       | Ordered (numbered) list                |
| `Ctrl+Shift+8`       | Unordered (bullet) list                |
| `Ctrl+Shift+Q`       | Blockquote                             |
| `Ctrl+K`             | Insert / edit link                     |
| `Ctrl+Shift+M`       | Insert image                           |
| `Ctrl+Shift+L`       | Insert table                           |
| `Ctrl+Shift+-`       | Horizontal rule                        |
| `Ctrl+Shift+V`       | Paste as plain text                    |
| `Ctrl+D`             | Toggle the help overlay                |
| `Escape`             | Close the open dialog                  |

The toolbar is a single tab stop with arrow-key roving focus; `Home` and `End`
jump to the first and last control.

## Installation

### Prerequisites

- Node.js — `package.json` declares `engines.node` as
  `^22.22.2 || ^24.15.0 || >=26.0.0`, the real floor of the dev toolchain
  (`@afixt/a11y-assert` → `@afixt/test-utils` needs ≥ 22.22.2). `.nvmrc` /
  `.node-version` pin **22.22.2** and CI runs the current LTS (`lts/*`, Node 24)
  plus a dedicated Node 22.22.2 floor job. With `engine-strict=true` in
  `.npmrc`, an out-of-range Node makes `npm ci` fail hard (`EBADENGINE`), not
  just warn. Note this floor is driven by the **test tooling**, not the shipped
  runtime: the published bundle (`dist/`) is a browser React library and doesn't
  itself need Node 22 — a consumer with `engine-strict` on an older Node will
  nonetheless be refused the install, a deliberate, conservative trade-off
  (#109).
- npm v10+ (enforced via `engine-strict=true` in `.npmrc`)
- React (v16.8+, v17.0.0+, or v18.0.0+ for Hooks support)
- Homebrew (macOS/Linux) — used by the bootstrap script to install security and
  lint binaries (`trufflehog`, `osv-scanner`, `semgrep`, `lychee`, `actionlint`,
  `shellcheck`)

### Steps

1. Clone the Repository:

```bash
git clone https://github.com/AFixt/lexic-a11y.git
cd lexic-a11y
```

1. Bootstrap (installs required Homebrew binaries and npm deps):

```bash
bash scripts/bootstrap.sh
```

Or, if you already have the security binaries installed, run the plain install:

```bash
npm install
```

1. Build the Package:

If you plan to reuse this package in other projects, you can build it as a
library:

```bash
npm run build
```

This will generate a bundled version of the editor that can be imported into
your projects.

## Usage

### Integration in a React Project

#### 1. Import the Editor Component

In your React application, import the main Editor component:

The stylesheet comes with it. The ESM bundle imports `dist/styles.css` itself,
so Vite, webpack, Rollup, Parcel and anything else that reads the `module` entry
load it for you. There is no second import to remember — and forgetting one is
no longer a way to end up with an editor whose toolbar groups stack vertically
and whose editing box has no border.

Import the stylesheet yourself only when loading the CommonJS build
(`require('@afixt/lexic-a11y')`), since Node cannot `require()` a stylesheet.
Both bundles expect a bundler either way: they import `react` and `react-dom` by
bare specifier, which a browser cannot resolve on its own.

```javascript
import React, { useState } from 'react';
import Editor from '@afixt/lexic-a11y';
// CommonJS or no bundler? Add:
// import '@afixt/lexic-a11y/dist/styles.css';

// Resolve an uploaded File to a hosted URL (POST to your backend in a real app).
async function uploadImage(file) {
  const url = await myBackend.upload(file);
  return url;
}

export default function App() {
  const [content, setContent] = useState('');

  return (
    <div>
      <h1>My Application with Lexical Editor</h1>
      <Editor
        onContentChange={setContent}
        outputFormat="html"
        onImageUpload={uploadImage}
        initialValue="<p>Pre-filled <strong>draft</strong> content.</p>"
        showOutline
      />
      <h2>Output HTML</h2>
      <pre>{content}</pre>
    </div>
  );
}
```

#### Editor props

| Prop                   | Type                                                           | Default  | Description                                                                                                                                                                                                                                                                                                            |
| ---------------------- | -------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `onContentChange`      | `(content: string) => void`                                    | —        | Called on every edit with the serialized content, in the format chosen by `outputFormat`; not when only the caret or the selection moves. The first call comes when `initialValue` is loaded, before any edit. React 18's StrictMode, in development only, adds a call with `<p><br></p>` before it.                   |
| `outputFormat`         | `'html' \| 'markdown'`                                         | `'html'` | Format passed to `onContentChange`: cleaned HTML or Markdown. Images and horizontal rules are omitted from Markdown output; the text of table cells is written cell by cell.                                                                                                                                           |
| `onImageUpload`        | `(file: File) => Promise<string>`                              | —        | Optional. When provided, the Insert Image dialog gains a drag-and-drop zone and file picker; the handler receives the chosen `File` and must resolve to the URL to embed.                                                                                                                                              |
| `initialValue`         | `string`                                                       | —        | Optional trusted HTML used to seed the editor once, on mount (e.g. a saved draft or template). Images, tables, and code blocks are preserved. A value that arrives later loads only while the editor is still empty, and later changes are ignored, so user edits are never clobbered.                                 |
| `showOutline`          | `boolean`                                                      | `false`  | Whether to render the Document Outline panel below the editing surface. Off by default, which suits short-form embedded fields (a reply box, a ticket description). Pass `true` for long-form authoring.                                                                                                               |
| `accessibilityChecker` | `(request: { html: string }) => Promise<AccessibilityIssue[]>` | —        | Optional. Adds an Accessibility check panel that sends the content to this function and shows the issues in context. See [Accessibility checking](#accessibility-checking-with-honu-engine).                                                                                                                           |
| `allowedFormats`       | `EditorFormat[]`                                               | all      | Optional. Limits the toolbar, keyboard shortcuts and Markdown shortcuts to these formats. Omit it for every format. See [Limiting the formatting](#limiting-the-formatting).                                                                                                                                           |
| `keepFormatting`       | `boolean`                                                      | `false`  | Optional. Keeps what `initialValue` arrives with and the editor has no control for: text and background colour, a table cell's own colour, alignment and indent (a header cell's default colour is not its own). HTML output only; contrast is not checked. An ordered list's first number is kept with or without it. |

#### Limiting the formatting

By default the toolbar offers every format. A short-form field often should not:
a description that is stored as plain paragraphs has no use for images, tables
or headings. Pass `allowedFormats` to offer only some:

```jsx
<Editor
  onContentChange={setContent}
  allowedFormats={[
    'bold',
    'italic',
    'underline',
    'strikethrough',
    'bulletList',
    'numberedList',
    'link',
  ]}
/>
```

The names are `bold`, `italic`, `underline`, `strikethrough`, `code` (inline
code), `codeBlock`, `h1` to `h6`, `blockquote`, `link`, `image`, `table`,
`bulletList`, `numberedList` and `horizontalRule`. Unknown names are ignored.

- **The toolbar** renders only the allowed controls. Undo, redo, clear
  formatting and help are not formats and always render. The toolbar keeps a
  single tab stop, and the arrow keys, Home and End move across the remaining
  controls.
- **Keyboard shortcuts** for a disallowed format do nothing, including
  <kbd>Ctrl</kbd>+<kbd>B</kbd>/<kbd>I</kbd>/<kbd>U</kbd>, and the editor leaves
  the key event to the browser.
- **Markdown auto-formatting** is limited the same way: with headings
  disallowed, typing `#` and a space stays plain text. Allowing only some levels
  (say `['h2', 'h3']`) limits both the heading buttons and the `#` shortcuts to
  those levels.
- **The shortcut help** lists only what is allowed.

Four more formats appear only when `allowedFormats` names them: `textColor`,
`highlightColor`, `align` (start, center, end; paragraphs and headings) and
`indent` (paragraphs; buttons, not Tab; output as `padding-inline-start`).
Naming any of them implies `keepFormatting`. A message warns when the selected
colours fall below 4.5 to 1.

Colour must never be the only way a cell, or any text, carries meaning (WCAG
1.4.1). `keepFormatting` keeps a cell's colour; it does not check contrast or
what the colour is for, so the content has to say it in words too.

`allowedFormats` limits what an author can apply, not what the document can
hold. Pasted content and `initialValue` are not filtered, so sanitize the output
wherever the restriction matters.

#### Clean the output before you render it

Pasted, dropped and yanked HTML is filtered (what was copied or cut in the same
editor is pasted as it was), and Markdown output leaves out a link whose URL is
not safe. The Markdown is still not safe to render as it is: text is not
escaped, so what an author types, such as `<img onerror=...>` or
`[x](javascript:...)` as plain text, reaches the Markdown as written. Sanitize
what you render from `onContentChange`.

#### Accessibility checking with honu-engine

Pass `accessibilityChecker` and an **Accessibility check** panel appears below
the editing surface. The author presses **Check accessibility**. The panel then:

- announces the result in a polite status message;
- lists each issue with its severity, WCAG criteria, the reason it failed, and
  how to fix it;
- outlines the affected content in place.

Each issue has a **Show in content** button that moves the caret onto the
affected content and scrolls it into view, so keyboard and screen-reader users
land on it directly. Any edit clears the outlines and marks the results out of
date, so a stale result is never shown as current.

The checker receives the content as a complete HTML document and resolves to an
array of issues, each with a `title` and an `xpath` or `selector` into that
document (see `AccessibilityIssue` in `dist/index.d.ts`). Issues found on the
wrapper the editor adds around the content (`<html>`, `<head>`, `<body>`,
`<main>`) are not shown.

[`@afixt/honu-engine`](https://www.npmjs.com/package/@afixt/honu-engine) is free
and open source. It runs a headless browser, so it runs on your server, not in
the page. The package ships an adapter for it at
`@afixt/lexic-a11y/dist/afixt-engine.js` (ESM: `dist/afixt-engine.esm.js`). The
adapter doesn't import the engine. You create the engine, own it, and pass it
in:

```js
// server.js
const { AccessibilityEngine } = require('@afixt/honu-engine');
const {
  createAfixtEngineChecker,
} = require('@afixt/lexic-a11y/dist/afixt-engine.js');

const engine = new AccessibilityEngine();
const check = createAfixtEngineChecker(engine); // engine default: WCAG 2.2 AA
// Or also report findings that are not level A or AA failures:
// createAfixtEngineChecker(engine, { standards: '*' });

app.post(
  '/api/a11y-check',
  express.json({ limit: '1mb' }),
  async (req, res) => {
    res.json(await check({ html: req.body.html }));
  },
);
process.on('SIGTERM', () => engine.close());
```

**By default the engine runs only the free rules**, from `@afixt/honu-tests`,
and they check little on their own. In 1.0.1, 23 of 125 rules have an automatic
check, and none of those reports an image without alt text or a heading problem,
so "no issues" says very little about the content. If you have the restricted
`@afixt/afixt-tests` package, install it beside the engine and name it:

```js
const engine = new AccessibilityEngine({ corpus: { source: 'package' } });
```

```jsx
// In the page
const checkAccessibility = async (request) => {
  const response = await fetch('/api/a11y-check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

<Editor
  onContentChange={setContent}
  accessibilityChecker={checkAccessibility}
/>;
```

Treat the endpoint like any other that renders submitted HTML in a browser on
your server:

- put it behind your authentication;
- cap the request size;
- run the engine where the pages it renders can't reach internal services. An
  `<img src>` in the content is fetched from the server.

Automated checks don't find every problem, and the panel says so when it finds
nothing. The check covers the content's structure and semantics as the editor
renders them. It doesn't cover the styling your page adds when it publishes the
content.

`npm start` runs the demo with a development-only endpoint (in `vite.config.js`)
that runs the engine installed as a dev dependency, so you can try the whole
flow locally. The demo reports every level (`standards: '*'`) so there is
something to see: the editor already prevents some common failures an author
could type, such as an image without alt text.

#### Upgrading

Coming from 3.0.0, the HTML output keeps an ordered list's first number:
`<ol start="3">`, where it was `<ol>` before unless `keepFormatting` was on. A
list that starts at 1 is saved as before. If you compare or filter the saved
HTML, allow the `start` attribute.

Coming from 1.1.x, the Document Outline panel changed in two ways that affect
existing consumers:

- **It no longer renders by default.** It used to always render; it is now
  opt-in. If you want it, pass `showOutline`:

  ```jsx
  <Editor onContentChange={setContent} showOutline />
  ```

- **It no longer adds a heading or a landmark to the host page.** The title is a
  `<div>` rather than an `<h2>`, the panel's `<section>` is unnamed (so it stays
  generic instead of becoming a `region` landmark), and the heading list is a
  labelled `<ul>` rather than a `<nav>`. An embedded editor therefore leaves the
  host page's heading hierarchy and landmark structure alone. Class names
  (`.editor-outline`, `.editor-outline-title`, `.editor-outline-list`) are
  unchanged, but CSS or queries that relied on the old elements —
  `.editor-outline h2`, or a `nav` inside the panel — need updating.

#### TypeScript

The package ships hand-maintained declarations at `dist/index.d.ts` (the source
is JavaScript — see [ADR 0002](./docs/adr/0002-remain-on-javascript.md)). No
`@types/...` package is needed:

```typescript
import Editor, { i18n } from '@afixt/lexic-a11y';
import type { EditorProps, OutputFormat } from '@afixt/lexic-a11y';
```

`npm run types:check` compiles the declarations under `strict`, and
`src/tests/public-api.test.js` fails if they drift from the library's real
exports.

#### 2. i18n Setup

The editor brings its own `i18next` instance with English texts, and needs no
provider. Do not wrap your app in an `I18nextProvider` with this instance: your
own components would then get the editor's texts instead of yours.

To show the editor in another language, add the texts to the exported instance:

```javascript
import { i18n } from '@afixt/lexic-a11y';

i18n.addResourceBundle('de', 'translation', {
  undo: 'Rückgängig',
  redo: 'Wiederholen',
});
i18n.changeLanguage('de');
```

`i18n.getResourceBundle('en', 'translation')` gives every key with its English
text. Keys without a text stay English. In the texts of the help:

- `<kbd>…</kbd>` marks a key, or what to type. Put the pair wherever your
  sentence needs it.
- `{{keys}}` in `helpHintHeadings` stands for the `#` signs, and `{{level}}` in
  `helpHeadingLevel` for the number of a heading. Keep both.
- `keyCtrl`, `keyShift`, `keyAlt`, `keyEsc`, `keyHome` and `keyEnd` are the
  names on the keys, for example `Strg` and `Umschalt` in German.

#### 3. Styling

The CSS is included when you import the styles as shown above. This provides
styling for the toolbar and editor components.

#### 4. Light and dark themes

The stylesheet ships a light and a dark colour set. By default the editor
follows the operating system: the dark set applies under
`prefers-color-scheme: dark`. To pin one regardless of the OS, set `data-theme`
on any ancestor of the editor — usually `<html>`:

```html
<html data-theme="dark">
  <!-- always dark -->
</html>
<html data-theme="light">
  <!-- always light, even on a dark OS -->
</html>
```

Every colour is a CSS custom property (`--lexic-background`,
`--lexic-text-color`, `--lexic-primary-color`, `--lexic-surface`,
`--lexic-control-border`, …) defined at the top of `src/styles/Editor.css`, so a
host can also restyle either theme by redefining them. Up to 2.7.1 the names had
no `--lexic-` prefix, so they also changed any host page that used the same
names. If you redefined `--primary-color` for the editor, redefine
`--lexic-primary-color` now. That includes `--a11y-issue-color`, the outline of
a flagged accessibility issue: it is `--lexic-a11y-issue-color` now, and has no
default in the stylesheet's list. Both shipped sets meet the WCAG 2.2 contrast
thresholds in the idle, hover, pressed and focus toolbar states, the dialogs and
the word count — SC 1.4.3 text contrast (4.5:1, or 3:1 for large-scale text),
and SC 1.4.11 at least 3:1 for icons, focus rings and state-carrying borders —
which `e2e/theme-contrast.spec.js` measures in a real browser. Disabled controls
are exempt from both criteria; their icons and text are still checked to stay
legible. If you redefine the variables, re-check those pairings for your values.

### Customizing the Editor

- **Theme**: Lexical class names for each node type are defined in the `theme`
  object in `src/components/Editor.js`. It is not currently exposed as a prop —
  change it in source (or fork) to rename the classes.
- **Custom Styling**: Customize colors, fonts, and spacing by overriding the CSS
  classes from `dist/styles.css` (built from `src/styles/Editor.css`) to match
  your project's design guidelines. In the editing area, headings, paragraphs,
  lists, quotes, rules and images keep the browser's own look even where your
  page resets it (Tailwind does). So font size, spacing and list markers that
  you set for plain `h2` or `ul` do not reach them; those for `.editor-input h2`
  do.

### Extending the Editor

- **Keyboard Shortcuts**: The shortcuts are registered in
  `src/components/ToolbarPlugin.js`. They act only on keys pressed in the editor
  (its toolbar, dialogs, text area and panels), so the rest of your page keeps
  those keys. You can modify the key combinations or add new ones as needed.
  (Bold, italic, and underline are deliberately left to Lexical's
  `RichTextPlugin` — handling them again there applies the format twice.)
- **Internationalization**: Update `src/utils/i18n.js` to add additional
  languages or modify existing translations. Use the `useTranslation` hook
  within any component to localize additional UI elements.
- **Adding Features**: The editor ships with images (insert by URL or via the
  optional `onImageUpload` handler), horizontal rules, and tables built in. To
  add further formatting options, follow Lexical's modular architecture to
  create and register new nodes.

## Development

### Running the Editor Locally

To run the editor in a development environment:

1. Start the Development Server:

```bash
npm start
```

This launches the Vite dev server (configured in `vite.config.js`) and opens
<http://localhost:4001> automatically.

1. Making Changes:

- Edit the source files in the /src directory.
- The development server supports hot reloading, so your changes will appear
  automatically.

1. Running the Example Demo:

The repository includes a feature-tour example in `examples/` that imports the
editor straight from `src/` (no build step required) and seeds it with sample
content exercising every block type — headings, blockquote, lists, a table with
a header row, an image with alt text, inline and block code, and a horizontal
rule. It also surfaces a "Try this" panel of keyboard shortcuts and Markdown
triggers, and the live serialized output.

```bash
npm run example
```

This starts the Vite dev server and opens the example at
<http://localhost:4001/examples/index.html>. Because it imports from `src/`,
your edits to the source are reflected immediately with hot reloading — there is
no stale pre-built bundle to rebuild. See
[`examples/README.md`](examples/README.md) for details.

### Try it on CodeSandbox

You can also try the editor directly on CodeSandbox without installing anything
locally:

[![Edit lexic-a11y](https://codesandbox.io/static/img/play-codesandbox.svg)](https://codesandbox.io/p/sandbox/github/AFixt/lexic-a11y/tree/develop/sandbox)

This opens the `sandbox/` demo. Note that it is a **deliberately simplified,
standalone** rebuild of the editor (bold/italic/underline/strikethrough, H1–H3,
lists) rather than the packaged component — it exists so CodeSandbox can run
without building the library. For the full feature set (tables, images, code
blocks, horizontal rules, the link dialog, and every keyboard shortcut), run
`npm run example` locally.

### End-to-end tests

The E2E suite runs the demo app in a real browser with
[Playwright](https://playwright.dev/). A rich-text editor's correctness is
largely real-browser behavior (keyboard handling, selection, contenteditable
quirks, ARIA state), which Jest unit tests cannot exercise.

```bash
# One-time: install the Playwright browsers
npx playwright install chromium firefox webkit

# Run the suite (starts the Vite dev server automatically)
npm run test:e2e

# Debug with a visible browser
npm run test:e2e:headed
```

The suite covers typing, formatting (toolbar and keyboard), lists, the link
dialog, keyboard navigation, and ARIA state assertions. CI runs it on pull
requests via `.github/workflows/e2e.yml`.

### Built-bundle smoke tests

`npm test` imports from `src/`, so it cannot see a bug introduced by the build
itself. `npm run test:dist` mounts the real `dist/` artifacts — both the ESM and
CJS bundles — in jsdom and asserts they render:

```bash
npm run build      # test:dist needs the artifacts
npm run test:dist
```

This guards the class of regression that shipped in v1.1.2, where the bundles
referenced an unbound global `React` and threw `React is not defined` on mount
while the source suite stayed green. `npm run check:all` runs it after `build`.

### Building for Production

Once you are satisfied with your changes, build the package for production:

```bash
npm run build
```

The production-ready files will be output to the /dist directory.

## Contributing

We welcome contributions from the community! If you'd like to contribute:

- **Fork & branch:** Branch off `develop` (`feature/<issue>-<slug>`).
- **Before pushing:** Run `npm run check:all` — this runs lint, tests, build,
  duplication check, bundle size, license compliance, `npm audit`, and the
  secret scan. The secret scan (`npm run security:secrets`) reads the **staged**
  blobs, so outside the pre-commit hook it usually reports "nothing staged"; the
  CI `Secret Scan` job covers committed history.
- **Dead code:** `npm run knip` reports unused files, exports, and dependencies,
  and runs as part of `npm run check` and the `Lint & Format` CI job. Its report
  is at zero, so any finding is something this change introduced. Fix it rather
  than silencing it; when a finding really is a false positive, add a narrow
  rule to [`knip.json`](knip.json) with a comment saying why, as the existing
  entries do. `ts-api-utils` is the instructive one — it looks unused and is
  not, because `eslint-plugin-sonarjs` requires it without declaring it.
- **Commit style:** [Conventional Commits](https://www.conventionalcommits.org/)
  (enforced by commitlint via the `commit-msg` hook).
- **Open issues:** Use the repository's issue tracker for bugs or feature
  requests.

### Available scripts

| Script                         | Purpose                                             |
| ------------------------------ | --------------------------------------------------- |
| `npm start`                    | Start Vite dev server (demo, port 4001)             |
| `npm run example`              | Open the feature-tour example                       |
| `npm run build`                | Build the library (Rollup → `dist/`)                |
| `npm run build:analyze`        | Build with bundle visualizer report                 |
| `npm test`                     | Run the Jest test suite                             |
| `npm run test:dist`            | Smoke-test the built bundles (needs `build`)        |
| `npm run test:e2e`             | Run the Playwright E2E suite                        |
| `npm run lint`                 | Run ESLint                                          |
| `npm run lint:css`             | Run Stylelint                                       |
| `npm run lint:md`              | Run markdownlint-cli2                               |
| `npm run types:check`          | Typecheck the published `.d.ts` under `strict`      |
| `npm run format`               | Run Prettier (write mode)                           |
| `npm run format:check`         | Run Prettier in check mode                          |
| `npm run dupes`                | Run jscpd duplication check                         |
| `npm run knip`                 | Find unused files, exports, and dependencies        |
| `npm run size`                 | Enforce `size-limit` budgets                        |
| `npm run lint:workflows`       | Lint workflows (actionlint, else YAML parse)        |
| `npm run links`                | Check markdown links with `lychee`                  |
| `npm run security`             | Run npm audit + OSV + Semgrep + staged secret scan  |
| `npm run license:check`        | Verify production dependency licenses               |
| `npm run security:banned-deps` | Fail if a banned package resolves                   |
| `npm run check`                | Lint + stylelint + markdown + format + types + knip |
| `npm run check:all`            | Full local gate (used by the `pre-push` hook)       |

> **Accessibility test tooling:** `npm test` runs automated WCAG assertions via
> [`@afixt/a11y-assert`](https://www.npmjs.com/package/@afixt/a11y-assert), a
> first-party Afixt dev dependency. It declares `engines.node >= 22`, so run the
> test suite on Node 22.22.2+ (the version CI uses); with `engine-strict=true`
> an out-of-range Node fails `npm ci` hard (`EBADENGINE`), it does not merely
> warn. It is a `devDependency` and is not part of the published package or its
> production `license:check`.
>
> **`axe-core` is banned in this project**, directly and transitively. A
> `package.json` `overrides` entry resolves it to an empty stub so it can never
> be installed, and `npm run security:banned-deps` fails the build naming the
> dependency that asked for it. Before adding a dependency, check it does not
> pull in `axe-core` (`eslint-plugin-jsx-a11y`, `lighthouse`, `pa11y`,
> `jest-axe`, and `cypress-axe` all do). Use `@afixt/a11y-assert` instead.

### Releasing

Releases are cut from `main` and published by tag:

1. Land the version bump (`chore(release): vX.Y.Z`) on `develop`, then open the
   release PR from `develop` to `main`.
2. After it merges, tag the merge commit `vX.Y.Z` and push the tag.
3. Pushing that tag runs
   [`.github/workflows/publish.yml`](./.github/workflows/publish.yml), which
   verifies the tag matches `package.json`, skips the run if the version is
   already on npm, then builds, tests, smoke-tests the built bundles, and runs
   `npm publish`.

The floating major pointers (`v1`, `v2`) do not match the workflow's `v*.*.*`
filter, so moving one never triggers a publish.

Publishing by hand is the fallback, not the routine: while it _was_ the routine,
`v2.2.0` and `v2.3.0` were both tagged and released without ever reaching npm
([#131][issue-131]). If you do publish manually, run `npm run check:all` first;
`npm publish` itself runs `prepublishOnly` (`npm run build`), so the tarball can
never carry a stale `dist/`. A prerelease version publishes under the `next`
dist-tag rather than `latest`.

[issue-131]: https://github.com/AFixt/lexic-a11y/issues/131

### Architecture decisions

See [`docs/adr/`](./docs/adr/) for architectural decision records. Use
[`docs/templates/ADR.md`](./docs/templates/ADR.md) to draft new ones.

## License

This project is licensed under the MIT License. See the LICENSE file for more
details.
