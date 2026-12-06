import { describe, it, expect } from 'vitest';
import { CircularEmbeddingCorrection } from '../../plotCorrections/circularEmbedding.js';

// Issue #8: an angle metric on the ring axis jumps by π when a body passes
// through the origin (its position vector reverses). The ring embedding drew
// that as a chord straight across the plot instead of breaking the line.

const correction = new CircularEmbeddingCorrection();
const plan = { ringSlot: 'z', radiusSlot: 'x', heightSlot: 'y' };
const THRESHOLD = 0.5;
const SAME = [0, 0, 0]; // identical normalized points: isolates the angle check from the large-step check

/** isBreak for two consecutive samples with ring angle phi0 → phi1. */
function breaksOnRing(phi0, phi1, { periodic = ['z'] } = {}) {
  return correction.isBreak({
    buf: { x: [1, 1], y: [1, 1], z: [phi0, phi1] },
    idx: 1,
    point: SAME,
    prevPoint: SAME,
    plan,
    isPeriodicSlot: (s) => periodic.includes(s),
    threshold: THRESHOLD,
  });
}

describe('CircularEmbeddingCorrection.isBreak: ring-axis angle boundaries', () => {
  it('breaks on a π jump through the origin (figure-8 sample: 2.39 → -0.75)', () => {
    expect(breaksOnRing(2.39, -0.75)).toBe(true);
  });

  it('breaks on a π jump that also crosses the ±π cut (3.0 → -0.14)', () => {
    expect(breaksOnRing(3.0, -0.14)).toBe(true);
  });

  it('does NOT break on a branch-cut wrap with a tiny real move (3.13 → -3.13)', () => {
    expect(breaksOnRing(3.13, -3.13)).toBe(false);
  });

  it('does NOT break on an ordinary step (0.10 → 0.12)', () => {
    expect(breaksOnRing(0.1, 0.12)).toBe(false);
  });

  it('threshold: wrapped Δ just under π/2 does not break, just over π/2 breaks', () => {
    expect(breaksOnRing(0, Math.PI / 2 - 1e-6)).toBe(false);
    expect(breaksOnRing(0, Math.PI / 2 + 1e-6)).toBe(true);
    // same threshold measured across the cut
    expect(breaksOnRing(3, 3 + Math.PI / 2 - 1e-6 - 2 * Math.PI)).toBe(false);
    expect(breaksOnRing(3, 3 + Math.PI / 2 + 1e-6 - 2 * Math.PI)).toBe(true);
  });

  it('breaks when either angle sample is not finite', () => {
    expect(breaksOnRing(NaN, 0.1)).toBe(true);
    expect(breaksOnRing(0.1, NaN)).toBe(true);
  });
});

describe('CircularEmbeddingCorrection.isBreak: existing behavior kept', () => {
  it('still breaks on a branch-cut wrap of a periodic NON-ring axis', () => {
    const result = correction.isBreak({
      buf: { x: [-3.1406, 3.1406], y: [1, 1], z: [0.1, 0.1] },
      idx: 1,
      point: SAME,
      prevPoint: SAME,
      plan,
      isPeriodicSlot: (s) => s === 'x' || s === 'z',
      threshold: THRESHOLD,
    });
    expect(result).toBe(true);
  });

  it('still breaks on a large step in normalized space', () => {
    const result = correction.isBreak({
      buf: { x: [1, 1], y: [1, 1], z: [0.1, 0.1] },
      idx: 1,
      point: [1, 1, 1],
      prevPoint: [0, 0, 0],
      plan,
      isPeriodicSlot: (s) => s === 'z',
      threshold: THRESHOLD,
    });
    expect(result).toBe(true);
  });

  it('no plan (no periodic axis): only the large-step rule applies', () => {
    const result = correction.isBreak({
      buf: { x: [2.39, -0.75], y: [1, 1], z: [1, 1] },
      idx: 1,
      point: SAME,
      prevPoint: SAME,
      plan: null,
      isPeriodicSlot: () => false,
      threshold: THRESHOLD,
    });
    expect(result).toBe(false);
  });
});
