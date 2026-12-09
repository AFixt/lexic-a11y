// FormatControls.js
// The opt-in controls: text colour, highlight, alignment and indent. Native
// form controls in their own labelled group, outside the toolbar, so that their
// arrow keys stay theirs. Indent is not bound to Tab, which leaves the editor.
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isHeadingNode } from '@lexical/rich-text';
import { $getSelectionStyleValueForProperty, $patchStyleText } from '@lexical/selection';
import {
  $getSelection,
  $isElementNode,
  $isParagraphNode,
  $isRangeSelection,
  FORMAT_ELEMENT_COMMAND,
} from 'lexical';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { contrastRatio, HIGHLIGHT_COLOURS, TEXT_COLOURS, toHex } from '../utils/colours';

const MAX_INDENT = 6;
const ALIGNMENTS = ['', 'center', 'end'];
const NOTHING = { color: '', background: '', align: '', indent: 0, isBlock: false };

/** The paragraphs and headings the selection touches. */
function $selectedBlocks(selection) {
  const blocks = new Set();
  for (const node of selection.getNodes()) {
    let block = node;
    while (block && !($isElementNode(block) && !block.isInline())) block = block.getParent();
    if (block && ($isParagraphNode(block) || $isHeadingNode(block))) blocks.add(block);
  }
  return [...blocks];
}

/** What the controls show for the current selection. */
function $readSelection() {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  const [block] = $selectedBlocks(selection);
  return {
    color: $getSelectionStyleValueForProperty(selection, 'color', ''),
    background: $getSelectionStyleValueForProperty(selection, 'background-color', ''),
    align: block?.getFormatType() ?? '',
    indent: block?.getIndent() ?? 0,
    isBlock: Boolean(block),
  };
}

function ColourSelect({ label, value, colours, onChange }) {
  const { t } = useTranslation();
  const hex = value ? toHex(value) : '';
  const isCustom = hex !== '' && !colours.some(([, colour]) => colour === hex);
  return (
    <label className="format-control">
      <span>{label}</span>
      <select value={hex} onChange={(event) => onChange(event.target.value || null)}>
        <option value="">{t('colourDefault')}</option>
        {colours.map(([name, colour]) => (
          <option key={name} value={colour}>
            {t(`colour_${name}`)}
          </option>
        ))}
        {isCustom ? <option value={hex}>{t('colourCustom', { value: hex })}</option> : null}
      </select>
    </label>
  );
}

/**
 * @param {object} props
 * @param {(format: string) => boolean} props.can whether a format is allowed
 * @returns {JSX.Element}
 */
export function FormatControls({ can }) {
  const [editor] = useLexicalComposerContext();
  const { t } = useTranslation();
  const [state, setState] = useState(NOTHING);
  const [announcement, setAnnouncement] = useState('');

  useEffect(
    () =>
      editor.registerUpdateListener(({ editorState }) => {
        const next = editorState.read($readSelection);
        // Focus on a control can clear the selection; keep showing the last one.
        if (next) setState(next);
      }),
    [editor],
  );

  const paint = (property) => (value) => {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) $patchStyleText(selection, { [property]: value });
    });
  };

  const indentBy = (step) => {
    editor.update(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      let level = null;
      for (const block of $selectedBlocks(selection)) {
        const next = Math.min(MAX_INDENT, Math.max(0, block.getIndent() + step));
        block.setIndent(next);
        level ??= next;
      }
      if (level !== null) setAnnouncement(t('indentLevel', { level }));
    });
  };

  const ratio =
    state.color || state.background ? contrastRatio(state.color, state.background) : null;

  return (
    <div className="format-controls" role="group" aria-label={t('formatControls')}>
      {can('textColor') ? (
        <ColourSelect
          label={t('textColour')}
          value={state.color}
          colours={TEXT_COLOURS}
          onChange={paint('color')}
        />
      ) : null}
      {can('highlightColor') ? (
        <ColourSelect
          label={t('highlightColour')}
          value={state.background}
          colours={HIGHLIGHT_COLOURS}
          onChange={paint('background-color')}
        />
      ) : null}
      {can('align') ? (
        <label className="format-control">
          <span>{t('alignment')}</span>
          <select
            value={ALIGNMENTS.includes(state.align) ? state.align : ''}
            disabled={!state.isBlock}
            onChange={(event) => editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, event.target.value)}
          >
            <option value="">{t('alignStart')}</option>
            <option value="center">{t('alignCenter')}</option>
            <option value="end">{t('alignEnd')}</option>
          </select>
        </label>
      ) : null}
      {can('indent') ? (
        <>
          <button
            type="button"
            aria-disabled={!state.isBlock || state.indent >= MAX_INDENT}
            onClick={() => indentBy(1)}
          >
            {t('indentMore')}
          </button>
          <button
            type="button"
            aria-disabled={!state.isBlock || state.indent === 0}
            onClick={() => indentBy(-1)}
          >
            {t('indentLess')}
          </button>
        </>
      ) : null}
      <span role="status" className="format-status">
        {announcement}
      </span>
      <span role="status" className="format-status">
        {ratio !== null && ratio < 4.5 ? t('lowContrast', { ratio: ratio.toFixed(1) }) : ''}
      </span>
    </div>
  );
}
