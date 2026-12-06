import { FieldCalculator } from '@api/strategies/FieldCalculator.js';
import { potentialAt, centerOfMass } from './PotentialFieldCalculator.js';

/** Cells per side of the contouring grid. Cell size = 2·drawRadius / resolution. */
export const DEFAULT_GRID_RESOLUTION = 96;

/**
 * Point where the potential crosses `level` on the edge a→b (linear
 * interpolation), or null if both ends are on the same side.
 */
function edgeCrossing(ax, ay, av, bx, by, bv, level, z) {
  if ((av < level) === (bv < level)) return null;
  const t = (level - av) / (bv - av);
  return [ax + (bx - ax) * t, ay + (by - ay) * t, z];
}

export class EquipotentialLinesCalculator extends FieldCalculator {
  /**
   * Equipotential contours of the gravitational potential on the plane
   * z = `z`, by marching squares over a uniform square grid centered on the
   * bodies' center of mass.
   *
   * Deliberately NOT the adaptive shell grid the other overlays sample
   * (DiscretizationGrid): its density skew shrinks outer rings to as few as 4
   * points, which turned every contour into a square (issue #6), and rings of
   * different sizes don't form proper cells. A contour needs even resolution
   * everywhere, so it gets its own grid. Only cells whose center lies within
   * `drawRadius` of the center of mass are contoured, so lines stop at the
   * draw radius like the other overlays.
   *
   * @param {{position: number[], mass: number}[]} bodies
   * @param {{drawRadius?: number, z?: number, levels?: number[], gridResolution?: number}} opts
   *   Other discretization options (radiusIterations, skew, ...) are accepted and ignored.
   * @returns {{level: number, segments: number[][]}[]} each segment is [x1, y1, z1, x2, y2, z2]
   */
  compute(bodies, { drawRadius = 20, z = 0, levels = [], gridResolution = DEFAULT_GRID_RESOLUTION } = {}) {
    if (bodies.length === 0) return [];

    const n = Math.max(2, Math.round(gridResolution));
    const stride = n + 1;
    const [cx, cy] = centerOfMass(bodies);
    const h = (2 * drawRadius) / n;
    const x0 = cx - drawRadius;
    const y0 = cy - drawRadius;

    // Sample the potential once per grid node; every level reuses it.
    const values = new Float64Array(stride * stride);
    const position = [0, 0, z];
    for (let j = 0; j <= n; j++) {
      position[1] = y0 + j * h;
      for (let i = 0; i <= n; i++) {
        position[0] = x0 + i * h;
        values[j * stride + i] = potentialAt(position, bodies);
      }
    }

    const r2Max = drawRadius * drawRadius;

    return levels.map((level) => {
      const segments = [];
      for (let j = 0; j < n; j++) {
        const ya = y0 + j * h;
        const yb = ya + h;
        const cyCell = ya + h / 2 - cy;
        for (let i = 0; i < n; i++) {
          const xa = x0 + i * h;
          const cxCell = xa + h / 2 - cx;
          if (cxCell * cxCell + cyCell * cyCell > r2Max) continue; // outside the draw radius

          const v00 = values[j * stride + i];
          const v10 = values[j * stride + i + 1];
          const v01 = values[(j + 1) * stride + i];
          const v11 = values[(j + 1) * stride + i + 1];
          // Quick reject: the level doesn't pass through this cell.
          if (Math.min(v00, v10, v01, v11) >= level || Math.max(v00, v10, v01, v11) < level) continue;

          const xb = xa + h;
          // Perimeter order: bottom, right, top, left.
          const crossings = [
            edgeCrossing(xa, ya, v00, xb, ya, v10, level, z),
            edgeCrossing(xb, ya, v10, xb, yb, v11, level, z),
            edgeCrossing(xb, yb, v11, xa, yb, v01, level, z),
            edgeCrossing(xa, yb, v01, xa, ya, v00, level, z),
          ];
          const valid = crossings.filter((c) => c !== null);
          if (valid.length === 2) {
            segments.push([...valid[0], ...valid[1]]);
          } else if (valid.length === 4) {
            // Saddle cell: pair adjacent edges.
            segments.push([...crossings[0], ...crossings[1]], [...crossings[2], ...crossings[3]]);
          }
        }
      }
      return { level, segments };
    });
  }
}
