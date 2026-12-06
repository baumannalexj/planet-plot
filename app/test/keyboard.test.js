import { describe, it, expect } from 'vitest';
import { isTogglePauseKey, bindKeyboardShortcuts } from '../keyboard.js';

// Issue #9: Space toggles pause/play.

/** Minimal stand-in for a KeyboardEvent. */
function key({ code = 'Space', key: k = ' ', repeat = false, target = { tagName: 'BODY' }, ...mods } = {}) {
  return {
    code,
    key: k,
    repeat,
    target,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    shiftKey: false,
    ...mods,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
}

describe('isTogglePauseKey', () => {
  it('Space on the page toggles', () => {
    expect(isTogglePauseKey(key())).toBe(true);
  });

  it('other keys do not', () => {
    expect(isTogglePauseKey(key({ code: 'KeyP', key: 'p' }))).toBe(false);
    expect(isTogglePauseKey(key({ code: 'Enter', key: 'Enter' }))).toBe(false);
  });

  it.each(['INPUT', 'TEXTAREA', 'SELECT'])('ignored while focus is in a %s', (tagName) => {
    expect(isTogglePauseKey(key({ target: { tagName } }))).toBe(false);
  });

  it('ignored in a contenteditable element', () => {
    expect(isTogglePauseKey(key({ target: { tagName: 'DIV', isContentEditable: true } }))).toBe(false);
  });

  it('ignored on a focused button (browser already clicks it on Space)', () => {
    expect(isTogglePauseKey(key({ target: { tagName: 'BUTTON' } }))).toBe(false);
  });

  it('ignored on auto-repeat (holding Space toggles once)', () => {
    expect(isTogglePauseKey(key({ repeat: true }))).toBe(false);
  });

  it.each(['ctrlKey', 'altKey', 'metaKey', 'shiftKey'])('ignored with %s held', (mod) => {
    expect(isTogglePauseKey(key({ [mod]: true }))).toBe(false);
  });

  it('missing target (e.g. synthetic event) still toggles', () => {
    expect(isTogglePauseKey(key({ target: null }))).toBe(true);
  });
});

describe('bindKeyboardShortcuts', () => {
  function fakeTarget() {
    const listeners = {};
    return {
      addEventListener: (type, fn) => (listeners[type] = fn),
      removeEventListener: (type, fn) => {
        if (listeners[type] === fn) delete listeners[type];
      },
      fire: (type, event) => listeners[type]?.(event),
      listeners,
    };
  }

  it('calls onTogglePause and prevents page scroll on Space', () => {
    const target = fakeTarget();
    let toggles = 0;
    bindKeyboardShortcuts(target, { onTogglePause: () => toggles++ });
    const event = key();
    target.fire('keydown', event);
    expect(toggles).toBe(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('does nothing (and leaves the event alone) when the key is ignored', () => {
    const target = fakeTarget();
    let toggles = 0;
    bindKeyboardShortcuts(target, { onTogglePause: () => toggles++ });
    const event = key({ target: { tagName: 'INPUT' } });
    target.fire('keydown', event);
    expect(toggles).toBe(0);
    expect(event.defaultPrevented).toBe(false);
  });

  it('returns an unbind function', () => {
    const target = fakeTarget();
    let toggles = 0;
    const unbind = bindKeyboardShortcuts(target, { onTogglePause: () => toggles++ });
    unbind();
    target.fire('keydown', key());
    expect(toggles).toBe(0);
  });
});
