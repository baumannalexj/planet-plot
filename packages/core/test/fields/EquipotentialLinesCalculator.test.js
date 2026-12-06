import { describe, it, expect } from 'vitest';
import { EquipotentialLinesCalculator } from '../../fields/EquipotentialLinesCalculator.js';
import { G } from '../../simulation/Simulation.js';
import { config } from '../../simulation/Config.js';

// Issue #6: equipotential lines rendered as squares. For a single point mass
// Φ(r) = -G m / sqrt(r² + ε²) is radially symmetric, so every equipotential
// in the plane is a circle centered on the body.
describe('EquipotentialLinesCalculator: single body', () => {
  const bodies = [{ position: [0, 0, 0], mass: 1 }];
  const R = 5;
  const level = (-G * 1) / Math.sqrt(R * R + config.softening ** 2);
  const defaults = { drawRadius: 20, radiusIterations: 12, thetaIterations: 24, skew: 1.5, z: 0 };

  const [{ segments }] = new EquipotentialLinesCalculator().compute(bodies, { ...defaults, levels: [level] });
  const vertices = segments.flatMap((s) => [s.slice(0, 3), s.slice(3, 6)]);

  it('contour is a circle: every vertex within 2% of r = 5', () => {
    expect(vertices.length).toBeGreaterThan(0);
    for (const [x, y] of vertices) {
      expect(Math.abs(Math.hypot(x, y) - R) / R).toBeLessThan(0.02);
    }
  });

  it('contour is smooth: at least 24 segments', () => {
    expect(segments.length).toBeGreaterThanOrEqual(24);
  });
});
