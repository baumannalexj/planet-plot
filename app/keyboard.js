// Keyboard shortcuts (issue #9). Kept free of DOM globals so the rules can be
// unit-tested with plain fake events; main.js binds them to `window`.

/** Elements where Space means "type a space" or "change this control". */
const TEXT_ENTRY_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/**
 * Whether a keydown should toggle pause/play.
 * - Space only, no modifiers (Ctrl/Alt/Meta/Shift + Space stay with the browser/OS).
 * - Not while typing: inputs, textareas, selects, contenteditable.
 * - Not on a focused button: the browser already clicks it on Space (would
 *   double-toggle the Pause button, or hijack Space on e.g. Reset).
 * - Not on auto-repeat: holding Space toggles once.
 * @param {KeyboardEvent} event
 */
export function isTogglePauseKey(event) {
  if (event.code !== 'Space') return false;
  if (event.repeat) return false;
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return false;
  const target = event.target;
  if (target) {
    if (TEXT_ENTRY_TAGS.has(target.tagName) || target.isContentEditable) return false;
    if (target.tagName === 'BUTTON') return false;
  }
  return true;
}

/**
 * Listen for shortcuts on `target` (normally `window`).
 * @param {{addEventListener: Function, removeEventListener: Function}} target
 * @param {{onTogglePause: () => void}} handlers
 * @returns {() => void} unbind
 */
export function bindKeyboardShortcuts(target, { onTogglePause }) {
  const onKeyDown = (event) => {
    if (!isTogglePauseKey(event)) return;
    event.preventDefault(); // Space would otherwise scroll the page
    onTogglePause();
  };
  target.addEventListener('keydown', onKeyDown);
  return () => target.removeEventListener('keydown', onKeyDown);
}
