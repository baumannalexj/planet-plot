// Pure geometry/break-detection helpers extracted from PlotInstance
// (plotPanel.js) so they're unit-testable without instantiating a real plot
// (which builds a Three.js/WebGL Plot3D in its constructor). Behavior is
// unchanged from the inline versions — see plotPanel.js's _computeCircularPlan
// and _isBreak for the original context/comments.

/**
 * Decide which active axis slot (if any) becomes the periodic "ring" and
 * which become radius/height. See plotPanel.js's _computeCircularPlan for
 * the full rationale.
 * @param {('x'|'y'|'z')[]} activeSlots
 * @param {(slot: 'x'|'y'|'z') => boolean} isPeriodicSlot
 * @returns {{ringSlot: 'x'|'y'|'z', radiusSlot: ('x'|'y'|'z')|null, heightSlot: ('x'|'y'|'z')|null} | null}
 */
export function computeCircularPlan(activeSlots, isPeriodicSlot) {
  const periodicSlots = activeSlots.filter(isPeriodicSlot);
  if (periodicSlots.length === 0) return null;
  const ringSlot = periodicSlots[0];
  const otherSlots = activeSlots.filter((s) => s !== ringSlot);
  return { ringSlot, radiusSlot: otherSlots[0] ?? null, heightSlot: otherSlots[1] ?? null };
}

/** Euclidean distance between two normalized 3D points exceeds `threshold`. */
export function isLargeStep(point, prevPoint, threshold) {
  const dx = point[0] - prevPoint[0];
  const dy = point[1] - prevPoint[1];
  const dz = point[2] - prevPoint[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz) > threshold;
}

/**
 * Whether two consecutive RAW (unembedded) angle samples flipped across the
 * atan2 ±π branch cut. Only meaningful for a periodic metric that ISN'T the
 * ring slot (the ring slot is embedded via cos/sin and never needs this).
 */
export function isBranchCutJump(prevRawValue, rawValue) {
  return Math.abs(rawValue - prevRawValue) > Math.PI;
}

/** Largest real angular change between two ring samples still drawn as a connected line. */
export const MAX_RING_ANGLE_STEP = Math.PI / 2;

/**
 * Whether two consecutive samples of the RING slot's angle should not be
 * joined (issue #8). The ring embeds the angle via cos/sin, so a ±π
 * branch-cut wrap is already continuous there; what it can't handle is a
 * REAL jump — e.g. a body passing through the origin, where its azimuth
 * turns by π in one step (a coordinate singularity). Measured as the
 * wrapped difference, so a wrap with a tiny real move is not a jump.
 * Non-finite samples can't be connected either.
 */
export function isRingAngleJump(prevRawValue, rawValue) {
  if (!Number.isFinite(prevRawValue) || !Number.isFinite(rawValue)) return true;
  const d = rawValue - prevRawValue;
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > MAX_RING_ANGLE_STEP;
}
