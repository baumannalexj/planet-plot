// User edits to a body's live state (issue #10). Each editable field has a
// small validator; a value that fails it is rejected and the body is left
// untouched. Simulation reads body.position/velocity/mass every step, so an
// accepted edit takes effect on the next step.

/** Parse user input: a finite number, or a non-blank numeric string. Else NaN. */
function toNumber(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || value.trim() === '') return NaN;
  return Number(value);
}

const finite = (v) => Number.isFinite(v);

/** field → { valid(v), apply(body, v) } */
const FIELDS = {
  mass: {
    valid: (v) => finite(v) && v > 0,
    apply: (b, v) => {
      b.mass = v;
    },
  },
  // |v|: rescale keeping direction. A body at rest has no direction, so it
  // starts moving along +x.
  speed: {
    valid: (v) => finite(v) && v >= 0,
    apply: (b, v) => {
      const cur = b.speed;
      b.velocity = cur > 0 ? b.velocity.map((c) => (c * v) / cur) : [v, 0, 0];
    },
  },
  x: { valid: finite, apply: (b, v) => { b.position[0] = v; } },
  y: { valid: finite, apply: (b, v) => { b.position[1] = v; } },
  z: { valid: finite, apply: (b, v) => { b.position[2] = v; } },
  spinRate: {
    valid: finite,
    apply: (b, v) => {
      b.spinRate = v;
    },
  },
};

/** Fields whose edit changes the system's total energy (spin is kinematic only). */
export const ENERGY_FIELDS = new Set(['mass', 'speed', 'x', 'y', 'z']);

/**
 * Validate and apply one edit to a body.
 * @param {import('./Body.js').Body} body
 * @param {'mass'|'speed'|'x'|'y'|'z'|'spinRate'} field
 * @param {number|string} value  raw user input
 * @returns {boolean} true if applied, false if the value was rejected
 */
export function applyBodyEdit(body, field, value) {
  const spec = FIELDS[field];
  if (!spec) throw new Error(`Unknown body field '${field}'`);
  const v = toNumber(value);
  if (!spec.valid(v)) return false;
  spec.apply(body, v);
  return true;
}
