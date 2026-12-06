// Display helpers for the Bodies panel cards (issue #10). Pure, so they're
// unit-testable without a DOM.

import { COORD_SYSTEMS, DEFAULT_COORD_SYSTEM } from '@core/simulation/coordinates.js';

/**
 * A value for display: 4 significant digits, trailing zeros dropped. The
 * full-precision value stays in state; this is display only. The result
 * parses back as a number, so it can be an <input type=number> value.
 */
export function formatValue(value) {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0'; // also turns -0 into 0
  return String(Number(value.toPrecision(4)));
}

/** 'ρ (radial)' → 'ρ': the symbol part of an axis label. */
function shortLabel(label) {
  return label.split(' ')[0];
}

/**
 * Components of `position` in a coordinate system, for the read-only readout.
 * @param {number[]} position  cartesian [x, y, z] (relative to the chosen origin)
 * @param {string} coordSystemId  cartesian | cylindrical | spherical | elliptical
 * @returns {{id: string, label: string, value: number}[]}
 */
export function coordinateReadout(position, coordSystemId) {
  const system = COORD_SYSTEMS[coordSystemId] ?? COORD_SYSTEMS[DEFAULT_COORD_SYSTEM];
  const components = system.convert(position);
  return system.axes.map(({ id, label }) => ({ id, label: shortLabel(label), value: components[id] }));
}
