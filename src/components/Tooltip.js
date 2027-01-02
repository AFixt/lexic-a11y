// Tooltip.js
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// A single shared tooltip element is reused for whichever trigger is active, so
// only one tooltip is ever visible and one id is enough for aria-describedby.
export const TOOLTIP_ID = 'editor-toolbar-tooltip';
export const TOOLTIP_DELAY_MS = 500;
// Time to move the pointer from the button onto the tooltip.
const LEAVE_DELAY_MS = 150;

// The pointer can rest on the tooltip, so keep it off the buttons of a wrapped
// toolbar: above the button in the first row when other rows follow it.
function tooltipTop(rect, toolbar, height) {
  const above = rect.top - height - 6;
  const firstRowOfMore =
    toolbar && rect.top - toolbar.top < rect.height && toolbar.bottom - rect.bottom > rect.height;
  return firstRowOfMore && above >= 0 ? above : rect.bottom + 6;
}

/**
 * Toolbar tooltip controller.
 *
 * Returns spreadable trigger props plus the tooltip element to render. The
 * tooltip is a real element (role="tooltip"), not a `title` attribute, and
 * follows the WAI-ARIA tooltip pattern: it appears on hover *and* keyboard
 * focus after a short delay, and is dismissed on pointer-leave, blur, or
 * Escape. The active trigger points at it via aria-describedby so screen
 * readers announce the description too.
 *
 * Trigger DOM structure is left untouched (no wrapper element), so existing
 * toolbar layout and roving-tabindex queries keep working.
 *
 * @param {number} [delay] Milliseconds to wait before showing.
 * @returns {{ getTriggerProps: (key: string, text: string) => object, tooltip: React.ReactNode }}
 */
export function useTooltip(delay = TOOLTIP_DELAY_MS) {
  // { key, text, element } for the active tooltip, or null when hidden
  const [active, setActive] = useState(null);
  const timerRef = useRef(null);
  const tooltipRef = useRef(null);
  // The tooltip of the button that the keyboard focus is on.
  const focusedRef = useRef(null);

  const hide = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setActive(null);
  }, []);

  const show = useCallback(
    (key, text, element) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      // Not the previous button's text on this one
      setActive((current) => (current?.key === key ? current : null));
      timerRef.current = setTimeout(() => {
        setActive({ key, text, element });
      }, delay);
    },
    [delay],
  );

  const dismiss = useCallback(() => {
    focusedRef.current = null;
    hide();
  }, [hide]);

  // The pointer is gone: what the focus is on keeps its tooltip (#395).
  const leave = useCallback(() => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setActive(focusedRef.current), LEAVE_DELAY_MS);
  }, []);

  // While it shows: by its button, inside the window, and closed by Escape
  // wherever the focus is (WCAG 1.4.13).
  useLayoutEffect(() => {
    if (!active) return undefined;
    const place = () => {
      const { style, offsetWidth, offsetHeight } = tooltipRef.current;
      const rect = active.element.getBoundingClientRect();
      const toolbar = active.element.closest('[role="toolbar"]')?.getBoundingClientRect();
      const max = document.documentElement.clientWidth - offsetWidth - 4;
      style.left = `${Math.max(4, Math.min(rect.left + (rect.width - offsetWidth) / 2, max))}px`;
      style.top = `${tooltipTop(rect, toolbar, offsetHeight)}px`;
    };
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      dismiss();
      if (event.target !== active.element) return;
      // Only the tooltip closes, not a dialog of the host around the editor.
      event.preventDefault();
      event.stopPropagation();
    };
    // On top of everything, a dialog of the host included.
    tooltipRef.current.showPopover?.();
    place();
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', place, true);
    };
  }, [active, dismiss]);

  // Clear any pending timer if the toolbar unmounts mid-delay
  useEffect(() => () => timerRef.current && clearTimeout(timerRef.current), []);

  const getTriggerProps = useCallback(
    (key, text) => ({
      'aria-describedby': active && active.key === key ? TOOLTIP_ID : undefined,
      'onMouseEnter': (event) => show(key, text, event.currentTarget),
      'onMouseLeave': leave,
      'onFocus': (event) => {
        const element = event.currentTarget;
        // Not after a click: that focus is not seen, so nor is a tooltip for it.
        if (element.matches(':focus-visible')) focusedRef.current = { key, text, element };
        show(key, text, element);
      },
      'onBlur': dismiss,
      // Also before it shows.
      'onKeyDown': (event) => {
        if (event.key === 'Escape') dismiss();
      },
    }),
    [active, show, dismiss, leave],
  );

  const tooltip = active
    ? createPortal(
        <div
          id={TOOLTIP_ID}
          role="tooltip"
          popover="manual"
          ref={tooltipRef}
          className="editor-tooltip"
          onMouseEnter={() => clearTimeout(timerRef.current)}
          // A click on it must not take the focus out of the editor
          onMouseDown={(event) => event.preventDefault()}
          onMouseLeave={leave}
        >
          {active.text}
        </div>,
        // Outside a modal dialog the pointer could not reach it.
        active.element.closest('dialog') || document.body,
      )
    : null;

  return { getTriggerProps, tooltip };
}
