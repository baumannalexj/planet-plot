import { describe, it, expect } from 'vitest';
import { FieldLinesCalculator } from '../../fields/FieldLinesCalculator.js';

// Issue #7: field lines show long spikes along a few fixed axes. Seeds on
// different shells shared the same directions (every shell started at θ = 0,
// outer shells collapsed to 4×4 directions, poles seeded once per azimuth),
// so lines traced inward from them overlapped into one line per shared ray.
describe('FieldLinesCalculator seeding', () => {
  const bodies = [{ position: [0, 0, 0], mass: 1 }];
  const defaults = { drawRadius: 20, radiusIterations: 12, thetaIterations: 24, phiIterations: 12, skew: 1.5 };
  const lines = new FieldLinesCalculator().compute(bodies, defaults);
  const dirs = lines.map(({ points: [seed] }) => {
    const m = Math.hypot(...seed);
    return seed.map((c) => c / m);
  });

  it('no two seeds share a direction (all pairwise angles > 0.1°)', () => {
    const cosLimit = Math.cos((0.1 * Math.PI) / 180);
    let shared = 0;
    for (let a = 0; a < dirs.length; a++) {
      for (let b = a + 1; b < dirs.length; b++) {
        const dot = dirs[a][0] * dirs[b][0] + dirs[a][1] * dirs[b][1] + dirs[a][2] * dirs[b][2];
        if (dot > cosLimit) shared++;
      }
    }
    expect(dirs.length).toBeGreaterThan(100);
    expect(shared).toBe(0);
  });
});
