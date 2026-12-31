// HeadingOutlinePlugin.js
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isHeadingNode } from '@lexical/rich-text';
import { $getNodeByKey, $getRoot, $isElementNode } from 'lexical';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { headingLevel, validateHeadingStructure } from '../utils/heading-validation';

// Map a structured warning from validateHeadingStructure to an i18n message
function warningMessage(t, warning) {
  if (warning.type === 'skipped-level') {
    return t('headingSkippedLevel', { from: warning.from, to: warning.to });
  }
  if (warning.type === 'multiple-h1') {
    return t('headingMultipleH1', { count: warning.count });
  }
  return null;
}

export function HeadingOutlinePlugin() {
  const [editor] = useLexicalComposerContext();
  const { t } = useTranslation();
  const [headings, setHeadings] = useState([]);

  useEffect(() => {
    const readHeadings = (editorState) => {
      editorState.read(() => {
        const found = [];
        // A heading can also sit in a list item, a quote or a table cell.
        const visit = (node) => {
          if ($isHeadingNode(node)) {
            found.push({ key: node.getKey(), tag: node.getTag(), text: node.getTextContent() });
          } else if ($isElementNode(node)) {
            node.getChildren().forEach(visit);
          }
        };
        visit($getRoot());
        setHeadings(found);
      });
    };

    // Populate from the current state, then follow updates
    readHeadings(editor.getEditorState());
    return editor.registerUpdateListener(({ editorState }) => readHeadings(editorState));
  }, [editor]);

  // Move the caret to a heading and scroll it into view
  const navigateToHeading = (key) => {
    const element = editor.getElementByKey(key);
    if (element && typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ block: 'nearest' });
    }
    editor.update(() => {
      const node = $getNodeByKey(key);
      if (node) {
        node.selectStart();
      }
    });
    editor.focus();
  };

  const warnings = validateHeadingStructure(headings)
    .map((warning) => ({ warning, message: warningMessage(t, warning) }))
    .filter((entry) => entry.message);

  return (
    <section className="editor-outline">
      {/* This panel belongs to a single form control, so it deliberately adds
          nothing to the host page's document structure — neither a heading nor
          a landmark (issue #88).

          The <section> is intentionally left unnamed: HTML maps <section> to
          role="region" only when it has an accessible name, so omitting the
          label keeps it a generic element instead of a landmark in the host's
          landmark list. The outline's accessible name lives on the list below,
          where it names the thing a screen reader user actually lands in. */}
      <div className="editor-outline-title">{t('documentOutline')}</div>

      {/* Non-blocking, accessible warnings: announced politely, prefixed with
          a text marker so they are not conveyed by color alone */}
      <div role="status" aria-live="polite" className="editor-outline-warnings">
        {warnings.length > 0 ? (
          <ul>
            {warnings.map(({ warning, message }) => (
              <li
                key={`${warning.type}-${warning.index ?? 'h1'}`}
                className="editor-outline-warning"
              >
                <span aria-hidden="true">⚠ </span>
                {t('headingWarningPrefix')}: {message}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {headings.length === 0 ? (
        <p className="editor-outline-empty">{t('outlineEmpty')}</p>
      ) : (
        /* A plain named list, not a <nav>: this navigates the editor's content,
           not the host document, so it does not earn a navigation landmark in
           the page it is embedded in. The label keeps the list identifiable. */
        <ul className="editor-outline-list" aria-label={t('documentOutline')}>
          {headings.map((heading) => (
            <li
              key={heading.key}
              className="editor-outline-item"
              style={{ marginLeft: `${(headingLevel(heading.tag) - 1) * 16}px` }}
            >
              <button
                type="button"
                className="editor-outline-link"
                onClick={() => navigateToHeading(heading.key)}
              >
                <span className="editor-outline-tag">{heading.tag.toUpperCase()}</span>{' '}
                {heading.text || t('outlineUntitled')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
