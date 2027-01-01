// dialog-keys.js

// Keys of an open dialog. Enter in a field must not submit a form of the host page,
// and Tab stays inside, as aria-modal says it does. Every Tab is moved here:
// Safari would skip the buttons and leave the dialog.
export function onDialogKeyDown(event, close) {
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
