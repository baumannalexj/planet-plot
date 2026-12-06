import { describe, it, expect } from 'vitest';
import { Body } from '../../simulation/Body.js';
import { applyBodyEdit, ENERGY_FIELDS } from '../../simulation/bodyEdits.js';

// Issue #10: m, |v| and x/y/z are editable and change the live body state.
// A field's validator rejects anything that isn't a valid value for it; a
// rejected edit leaves the body untouched.

const body = () =>
  new Body({ name: 'A', mass: 1, color: '#fff', position: [1, 2, 3], velocity: [3, 4, 0], spinRate: 0.5 });

describe('applyBodyEdit: mass', () => {
  it('applies a positive number (number or numeric string)', () => {
    const b = body();
    expect(applyBodyEdit(b, 'mass', 2)).toBe(true);
    expect(b.mass).toBe(2);
    expect(applyBodyEdit(b, 'mass', '0.5')).toBe(true);
    expect(b.mass).toBe(0.5);
  });

  it.each([0, -1, NaN, Infinity, '', '  ', 'abc', '1e', null, undefined])('rejects %s and keeps the mass', (bad) => {
    const b = body();
    expect(applyBodyEdit(b, 'mass', bad)).toBe(false);
    expect(b.mass).toBe(1);
  });
});

describe('applyBodyEdit: speed', () => {
  it('rescales |v| keeping the direction', () => {
    const b = body(); // |v| = 5 along (0.6, 0.8, 0)
    expect(applyBodyEdit(b, 'speed', 10)).toBe(true);
    expect(b.velocity[0]).toBeCloseTo(6, 12);
    expect(b.velocity[1]).toBeCloseTo(8, 12);
    expect(b.velocity[2]).toBe(0);
  });

  it('0 stops the body', () => {
    const b = body();
    expect(applyBodyEdit(b, 'speed', 0)).toBe(true);
    expect(b.velocity).toEqual([0, 0, 0]);
  });

  it('a body at rest has no direction to keep: it moves along +x', () => {
    const b = body();
    applyBodyEdit(b, 'speed', 0);
    expect(applyBodyEdit(b, 'speed', 2)).toBe(true);
    expect(b.velocity).toEqual([2, 0, 0]);
  });

  it.each([-1, NaN, '', 'fast'])('rejects %s and keeps the velocity', (bad) => {
    const b = body();
    expect(applyBodyEdit(b, 'speed', bad)).toBe(false);
    expect(b.velocity).toEqual([3, 4, 0]);
  });
});

describe('applyBodyEdit: position', () => {
  it('sets x, y, z individually (negative and zero allowed)', () => {
    const b = body();
    expect(applyBodyEdit(b, 'x', -1.5)).toBe(true);
    expect(applyBodyEdit(b, 'y', 0)).toBe(true);
    expect(applyBodyEdit(b, 'z', '2.25')).toBe(true);
    expect(b.position).toEqual([-1.5, 0, 2.25]);
  });

  it.each(['', NaN, 'x', Infinity])('rejects %s (no teleport to 0) and keeps the position', (bad) => {
    const b = body();
    expect(applyBodyEdit(b, 'x', bad)).toBe(false);
    expect(b.position).toEqual([1, 2, 3]);
  });
});

describe('applyBodyEdit: spin rate', () => {
  it('applies any finite number, including negative', () => {
    const b = body();
    expect(applyBodyEdit(b, 'spinRate', -2)).toBe(true);
    expect(b.spinRate).toBe(-2);
  });

  it('rejects non-numbers', () => {
    const b = body();
    expect(applyBodyEdit(b, 'spinRate', '')).toBe(false);
    expect(b.spinRate).toBe(0.5);
  });
});

describe('applyBodyEdit: misc', () => {
  it('throws on an unknown field (programming error, not user input)', () => {
    expect(() => applyBodyEdit(body(), 'color', 'red')).toThrow();
  });

  it('ENERGY_FIELDS lists the fields that change total energy (not spin: kinematic only)', () => {
    expect([...ENERGY_FIELDS].sort()).toEqual(['mass', 'speed', 'x', 'y', 'z']);
  });
});
