// FormatControls.js
// The opt-in controls: text colour, highlight, alignment and indent. Native
// form controls in their own labelled group, outside the toolbar, so that their
// arrow keys stay theirs. Indent is not bound to Tab, which leaves the editor.
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isHeadingNode } from '@lexical/rich-text';
import { $getSelectionStyleValueForProperty, $patchStyleText } from '@lexical/selection';
import { $isGridSelection } from '@lexical/table';
import { mergeRegister } from '@lexical/utils';
import {
  $getSelection,
  $isElementNode,
  $isParagraphNode,
  $isRangeSelection,
  COMMAND_PRIORITY_LOW,
  FOCUS_COMMAND,
} from 'lexical';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { contrastRatio, HIGHLIGHT_COLOURS, TEXT_COLOURS, toHex } from '../utils/colours';

const MAX_INDENT = 6;
const ALIGNMENTS = ['', 'center', 'end'];
const NOTHING = { color: '', background: '', align: '', indent: 0, canIndent: false, key: null };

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

// Text, or selected table cells.
const $isFormattable = (selection) => $isRangeSelection(selection) || $isGridSelection(selection);

/** What the controls show for the current selection. */
function $readSelection() {
  const selection = $getSelection();
  if (!$isFormattable(selection)) return null;
  const [block] = $selectedBlocks(selection);
  return {
    color: $getSelectionStyleValueForProperty(selection, 'color', ''),
    background: $getSelectionStyleValueForProperty(selection, 'background-color', ''),
    // 'start' is what the first choice means.
    align: (block?.getFormatType() ?? '').replace(/^start$/, ''),
    canIndent: Boolean(block && $isParagraphNode(block)),
    indent: block?.getIndent() ?? 0,
    key: block?.getKey() ?? null,
  };
}

/** The hint names only the controls on offer. */
function hintKey(can) {
  if (!can('indent')) return 'alignBlocksOnly';
  return can('align') ? 'blocksOnly' : 'indentBlocksOnly';
}

function ColourSelect({ label, value, colours, onChange }) {
  const { t } = useTranslation();
  const hex = value ? toHex(value) : '';
  const isCustom = hex !== '' && !colours.some(([, colour]) => colour === hex);
  return (
    <label className="format-control">
      <span>{label}</span>
      <select value={hex} onChange={(event) => onChange(event.target, event.target.value || null)}>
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

// React before 18 has no useId. There the id is made after mounting: a number
// counted during rendering would differ between a server and the browser.
let instances = 0;
function useMountedId() {
  const [id, setId] = useState();
  useEffect(() => setId(`lexic-format-hint-${(instances += 1)}`), []);
  return id;
}
const useHintId = React.useId ?? useMountedId;

/**
 * @param {object} props
 * @param {(format: string) => boolean} props.can whether a format is allowed
 * @returns {JSX.Element}
 */
export function FormatControls({ can }) {
  const [editor] = useLexicalComposerContext();
  const { t } = useTranslation();
  const [state, setState] = useState(NOTHING);
  const [announced, setAnnounced] = useState(null);
  const hintId = useHintId();
  // A press in an editor that no selectionchange has followed yet.
  const pressed = useRef(false);

  useEffect(() => {
    const show = () => {
      const next = editor.getEditorState().read($readSelection);
      // Focus on a control can clear the selection; keep showing the last one.
      if (next) setState(next);
      return false;
    };
    // The caret of loaded content is at its end. Focus that leaves it there is
    // no update.
    return mergeRegister(
      editor.registerUpdateListener(show),
      editor.registerCommand(FOCUS_COMMAND, show, COMMAND_PRIORITY_LOW),
    );
  }, [editor]);

  useEffect(() => {
    const press = ({ target, pointerType }) => {
      // Lexical's mark is shared by every editor on the page, and skips touch.
      if (pointerType !== 'touch' && target.closest?.('[data-lexical-editor]')) {
        pressed.current = true;
      }
    };
    const settle = () => {
      pressed.current = false;
    };
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('selectionchange', settle);
    return () => {
      document.removeEventListener('pointerdown', press, true);
      document.removeEventListener('selectionchange', settle);
    };
  }, []);

  // Lexical moves focus into the editor when it applies a change. Give it back
  // to the control, so keyboard users stay where they were.
  const change = (control, apply) => {
    // After a press in the editor that moved no selection, Lexical treats the
    // next selectionchange as the mouse's. If that is the one this change
    // causes, Lexical focuses the editor and the control loses focus (#196).
    // Give it one now, while the focus is still given back below. Only then: it
    // also makes Lexical forget a style chosen at a caret and not yet typed in.
    if (pressed.current) document.dispatchEvent(new Event('selectionchange'));
    editor.update(
      () => {
        const selection = $getSelection();
        if ($isFormattable(selection)) apply(selection);
      },
      { onUpdate: () => control.focus() },
    );
  };

  const paint = (property) => (control, value) =>
    change(control, (selection) => $patchStyleText(selection, { [property]: value }));

  const alignTo = (control, value) =>
    change(control, (selection) => {
      for (const block of $selectedBlocks(selection)) block.setFormat(value);
    });

  const indentBy = (control, step) =>
    change(control, (selection) => {
      // Lexical carries a heading's indent neither in nor out of HTML.
      const blocks = $selectedBlocks(selection).filter($isParagraphNode);
      for (const block of blocks) {
        // A seeded indent can fall between levels; step from the nearest one.
        const level = Math.round(block.getIndent()) + step;
        block.setIndent(Math.min(MAX_INDENT, Math.max(0, level)));
      }
      const [first] = blocks;
      if (first) setAnnounced({ key: first.getKey(), level: first.getIndent() });
    });

  const isBlock = state.key !== null;
  // Said once, for the block it was about.
  const announcement =
    announced?.key === state.key ? t('indentLevel', { level: announced.level }) : '';

  const ratio =
    state.color || state.background ? contrastRatio(state.color, state.background) : null;

  return (
    <div
      className="format-controls"
      role="group"
      aria-label={t('formatControls')}
      // On macOS, Chromium and WebKit submit the host's <form> on Enter in a select.
      // Elsewhere Enter opens the select, so it is left alone.
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || event.target.tagName !== 'SELECT') return;
        if (/mac/i.test(navigator.platform)) event.preventDefault();
      }}
    >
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
            value={state.align}
            aria-disabled={!isBlock}
            aria-describedby={isBlock ? undefined : hintId}
            onChange={(event) => alignTo(event.target, event.target.value)}
          >
            <option value="">{t('alignStart')}</option>
            <option value="center">{t('alignCenter')}</option>
            <option value="end">{t('alignEnd')}</option>
            {ALIGNMENTS.includes(state.align) ? null : (
              <option value={state.align}>{t('alignCustom', { value: state.align })}</option>
            )}
          </select>
        </label>
      ) : null}
      {can('indent') ? (
        <>
          <button
            type="button"
            aria-disabled={!state.canIndent || state.indent >= MAX_INDENT}
            aria-describedby={state.canIndent ? undefined : hintId}
            onClick={(event) => indentBy(event.currentTarget, 1)}
          >
            {t('indentMore')}
          </button>
          <button
            type="button"
            aria-disabled={!state.canIndent || state.indent === 0}
            aria-describedby={state.canIndent ? undefined : hintId}
            onClick={(event) => indentBy(event.currentTarget, -1)}
          >
            {t('indentLess')}
          </button>
        </>
      ) : null}
      {(can('indent') ? state.canIndent : isBlock || !can('align')) ? null : (
        <span id={hintId} className="format-status">
          {t(hintKey(can))}
        </span>
      )}
      <span role="status" className="format-status">
        {announcement}
      </span>
      <span role="status" className="format-status">
        {ratio !== null && ratio < 4.5 ? t('lowContrast', { ratio: ratio.toFixed(1) }) : ''}
      </span>
    </div>
  );
}
