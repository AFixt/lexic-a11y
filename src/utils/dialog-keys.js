// dialog-keys.js

// Keys of an open dialog. Enter in a field must not submit a form of the host page,
// and Tab stays inside, as aria-modal says it does. Every Tab is moved here:
// Safari would skip the buttons and leave the dialog.
export function onDialogKeyDown(event, close) {
  // Escape ends an input method's composition, not the dialog (#395). It is not
  // for a dialog of the host either.
  if (event.key === 'Escape' && event.nativeEvent?.isComposing) {
    event.stopPropagation();
    return;
  }
  if (event.key === 'Enter' && event.target.tagName === 'INPUT') event.preventDefault();
  if (event.key === 'Escape') {
    // For this dialog only: the editor may itself be in a dialog of the host.
    event.preventDefault();
    event.stopPropagation();
    close();
  }
  if (event.key !== 'Tab') return;
  event.preventDefault();
  const items = [
    ...event.currentTarget.querySelectorAll(
      'button:not(:disabled), input:not(:disabled, [tabindex="-1"])',
    ),
  ];
  const at = items.indexOf(event.target);
  const next = event.shiftKey ? (at <= 0 ? items.length : at) - 1 : (at + 1) % items.length;
  items[next].focus();
}

const isBeside = (event) => event.target === event.currentTarget;

// For the overlay of a dialog. A click beside the dialog closes it, a drag that
// starts or ends inside does not: what was typed would be lost. The focus stays
// in the dialog, also with a focusable element of the host around it (#395).
export const closeBeside = (close) => ({
  onMouseDown: (event) => {
    event.currentTarget.dataset.inside = isBeside(event) ? '' : 'true';
    if (isBeside(event)) event.preventDefault();
  },
  onMouseUp: (event) => {
    if (!isBeside(event)) event.currentTarget.dataset.inside = 'true';
  },
  onClick: (event) => {
    if (isBeside(event) && !event.currentTarget.dataset.inside) close();
  },
});
