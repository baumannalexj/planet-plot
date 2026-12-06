import { describe, it, expect } from 'vitest';
import { formatValue, coordinateReadout } from '../../viewport/bodyCardFormat.js';

// Issue #10: show 4 significant digits (full value stays in state), and the
// read-only coordinate readout follows the selected coordinate system.

describe('formatValue (4 significant digits)', () => {
  it.each([
    [-1.0785056127262052, '-1.079'],
    [-0.03922631802809256, '-0.03923'],
    [0.6307340220422841, '0.6307'],
    [12345.678, '12350'],
    [1, '1'],
    [0, '0'],
    [-0, '0'],
    [1e-7, '1e-7'],
    [2.5e30, '2.5e+30'],
  ])('%s → %s', (value, text) => {
    expect(formatValue(value)).toBe(text);
  });

  it('non-finite values render as an em dash', () => {
    expect(formatValue(NaN)).toBe('—');
    expect(formatValue(Infinity)).toBe('—');
  });

  it('the formatted text parses back as a number (usable as an <input type=number> value)', () => {
    for (const v of [-1.0785056127262052, 1e-7, 2.5e30]) {
      expect(Number.isFinite(Number(formatValue(v)))).toBe(true);
    }
  });
});

describe('coordinateReadout', () => {
  const p = [3, 4, 0];

  it('cartesian: x, y, z', () => {
    expect(coordinateReadout(p, 'cartesian')).toEqual([
      { id: 'x', label: 'x', value: 3 },
      { id: 'y', label: 'y', value: 4 },
      { id: 'z', label: 'z', value: 0 },
    ]);
  });

  it('cylindrical: ρ, φ, z', () => {
    const [rho, phi, z] = coordinateReadout(p, 'cylindrical');
    expect(rho).toMatchObject({ id: 'rho', label: 'ρ' });
    expect(rho.value).toBeCloseTo(5, 12);
    expect(phi).toMatchObject({ id: 'phi', label: 'φ' });
    expect(phi.value).toBeCloseTo(Math.atan2(4, 3), 12);
    expect(z).toMatchObject({ id: 'z', label: 'z', value: 0 });
  });

  it('spherical: r, θ, φ', () => {
    expect(coordinateReadout(p, 'spherical').map((c) => c.label)).toEqual(['r', 'θ', 'φ']);
  });

  it('elliptical: μ, ν, z', () => {
    expect(coordinateReadout(p, 'elliptical').map((c) => c.label)).toEqual(['μ', 'ν', 'z']);
  });

  it('every component has a finite value (no "—" for the selected system)', () => {
    for (const sys of ['cartesian', 'cylindrical', 'spherical', 'elliptical']) {
      for (const c of coordinateReadout(p, sys)) expect(Number.isFinite(c.value)).toBe(true);
    }
  });

  it('unknown system falls back to cartesian', () => {
    expect(coordinateReadout(p, 'nope').map((c) => c.id)).toEqual(['x', 'y', 'z']);
  });
});
