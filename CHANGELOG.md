# Changelog

Releases up to 3.0.0 are described in the
[GitHub releases](https://github.com/AFixt/lexic-a11y/releases).

## Unreleased

### Changed

- The tooltip of the button that has the keyboard focus stays while the pointer
  passes over the toolbar. Escape still dismisses it. (#395)
- An image address with a `javascript:` or other unsafe scheme is refused, with
  a message. `http(s)`, relative, `data:image/` and `blob:` addresses are taken.
  (#395)
- A wrong table size gets a message at the field, which is also read out. (#395)
- Two new strings to translate: `tableSizeInvalid` and `imageUrlInvalid`.
  (#395)

### Fixed

- Copied table cells put each text into the plain text once. (#403)
- Dialogs: a drag that starts or ends inside no longer closes them, Help gives
  the focus back after a click beside it, Escape during input method composition
  leaves them open, and a new address for a link keeps its `rel` and `target`.
  (#395)
- The heading, block quote and code block buttons work on selected table cells,
  and show their state. (#441)
- After a toolbar button on selected table cells, the focus goes back to the
  text. (#443)
- A list item or block quote that starts with a rule or a table can be split,
  pasted into and changed with the block buttons. (#419)

## 3.1.0 - 2027-01-01

### Changed

- The saved HTML keeps an ordered list's first number (`<ol start="3">`), with
  or without `keepFormatting`. If you compare or filter the saved HTML, allow
  the `start` attribute. (#339)
- The header cells of a header column are saved with `scope="row"`. (#199)
- A nested list is saved inside the item it belongs to (`<li>a<ul>…</ul></li>`),
  not in an item of its own. (#248)
- A table's `<caption>` is kept in the saved HTML. If you filter it, allow the
  element. (#215)
- A block quote is saved without `dir="ltr"`. (#224)
- Two `<div>` blocks that you load or paste stay two paragraphs. Their text was
  joined into one word. (#247)
- **Action may be needed:** in the editing area, the `display`, `margin`,
  `padding`, `font-size` and `list-style` that your page sets for plain `h1` to
  `h6`, `p`, `ul`, `ol`, `li`, `blockquote`, `hr` or `img` no longer apply. To
  set these five there, use selectors such as `.editor-input h2`. Colour, font
  family, line height and border are not reset. (#378)
- Keyboard shortcuts act only on keys pressed in the editor, not anywhere in
  your page. Letter and digit shortcuts also work on other keyboard layouts.
  (#245, #330, #332)
- `onContentChange` is no longer called when only the caret moves, or because
  you passed a new inline callback. (#268, #274)
- An `initialValue` that arrives late loads only while the editor is empty.
  (#361)
- Markdown output keeps more of the words and their meaning, including the text
  of table cells. It leaves out links with unsafe URLs, and it is still not safe
  to render without sanitizing. (#240, #253, #397)
- The accessibility check example and demo use `@afixt/honu-engine`. (#227)

### Deprecated

- The `ToolbarPlugin` export. It works only inside this package's `Editor`.

### Fixed

- Toolbar tooltips close with Escape wherever the focus is, stay open under the
  pointer, and stay inside the window (WCAG 1.4.13). While a tooltip shows,
  Escape closes only the tooltip, not a dialog of your page. (#301)
- The editor no longer submits the form around it, and it no longer closes a
  host's dialog from its own dialogs. (#223, #364)
- Dialogs keep the focus, scroll in a zoomed window and have readable button
  labels. (#245, #263, #290, #394)
- Enter, arrow keys and inserting no longer freeze the page, lose the caret or
  replace content in tables, lists and beside rules and images. (#354, #366,
  #388, #390, #413, #415, #417, #437)
- Backspace, Delete and pasting no longer remove text, images or tables that
  were not selected. (#250, #312, #324, #373, #399)
- Pasting from Google Docs and Word keeps formats and lists. (#335, #336)
- Filtering of dropped and pasted HTML is stricter. (#240, #287)
- The editor no longer crashes on a React version without `useId`. (#269)
- Lists and headings keep their look under a CSS reset such as Tailwind's.
  (#378)
