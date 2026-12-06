// Shared adaptive spherical-shell sample-point discretization, used by all 4
// field/streamline calculators instead of each having its own grid-building
// loop. Power-law radial spacing + skew-driven per-shell density both derive
// from "shell volume ~ r^2 dr" (or ~r dr for a planar/2D ring) — see
// .WORK_ITEMS/WORK_QUEUE.md Task 25 for the full research verdict.

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~137.5°, irrational fraction of a turn

export function computeShellGrid(center, { drawRadius, radiusIterations, thetaIterations, phiIterations, skew, planar = false }) {
  const points = [];
  for (let s = 1; s <= radiusIterations; s++) {
    const p = skew === 0 ? 1 : 1 / ((planar ? 2 : 3) - skew);
    const r = drawRadius * Math.pow(s / radiusIterations, p);
    const r1 = drawRadius * Math.pow(1 / radiusIterations, p);
    const falloff = skew === 0 ? 1 : Math.pow(r1 / r, skew);
    const thetaCount = Math.max(4, Math.round((skew === 0 ? thetaIterations : thetaIterations * falloff)));

    if (planar) {
      // Planar rings keep their fixed θ layout: PotentialFieldOverlay rebuilds
      // ring adjacency from it (see shellRingSizes).
      for (let ti = 0; ti < thetaCount; ti++) {
        const theta = (ti / thetaCount) * 2 * Math.PI;
        points.push({ position: [center[0] + r * Math.cos(theta), center[1] + r * Math.sin(theta), center[2]], r });
      }
      continue;
    }

    // 3D shells: thetaCount × phiCount directions spread evenly on the sphere
    // (Fibonacci / golden-spiral), rotated by a golden-angle step per shell.
    // A θ×φ lattice put every shell on the same few rays (θ = 0, 90°, ... once
    // the skew floored the counts at 4) and seeded each pole once per θ, which
    // made field lines collapse into axis-aligned spikes (issue #7).
    const phiCount = Math.max(4, Math.round((skew === 0 ? phiIterations : phiIterations * falloff)));
    const count = thetaCount * phiCount;
    for (let k = 0; k < count; k++) {
      const zUnit = 1 - (2 * (k + 0.5)) / count; // never ±1: no poles
      const ring = Math.sqrt(1 - zUnit * zUnit);
      const azimuth = (k + s) * GOLDEN_ANGLE;
      points.push({
        position: [
          center[0] + r * ring * Math.cos(azimuth),
          center[1] + r * ring * Math.sin(azimuth),
          center[2] + r * zUnit,
        ],
        r,
      });
    }
  }
  return points; // { position:[x,y,z], r }[]
}

/**
 * Per-shell ring point counts for `planar` shell grids, in the same shell
 * order `computeShellGrid` produces them — lets a consumer slice the flat
 * `points` array it returns back into per-shell rings (needed for
 * PotentialFieldOverlay's surface triangulation, which can't rely
 * on a flat rectangular `points[i*resolution+j]` index once sampling moved
 * from a rectangular grid to shells of rings). Mirrors `computeShellGrid`'s
 * theta-count formula exactly; independent of `drawRadius` since it cancels
 * out of the `r1/r` falloff ratio.
 */
export function shellRingSizes(radiusIterations, thetaIterations, skew, planar = true) {
  const sizes = [];
  for (let s = 1; s <= radiusIterations; s++) {
    const p = skew === 0 ? 1 : 1 / ((planar ? 2 : 3) - skew);
    const rRatio = Math.pow(s / radiusIterations, p);
    const r1Ratio = Math.pow(1 / radiusIterations, p);
    const falloff = skew === 0 ? 1 : Math.pow(r1Ratio / rRatio, skew);
    sizes.push(Math.max(4, Math.round(skew === 0 ? thetaIterations : thetaIterations * falloff)));
  }
  return sizes;
}

/**
 * Evenly stride-decimate `points` down to at most `limit` entries — the
 * `iconCount` hard render-count ceiling (Task 25). Sampling density/skew is
 * a separate knob from this; this only trims how many of the sampled points
 * actually get turned into rendered instances/lines.
 */
export function decimateToLimit(points, limit) {
  if (!Number.isFinite(limit) || limit <= 0 || points.length <= limit) return points;
  const stride = points.length / limit;
  const result = [];
  for (let i = 0; i < limit; i++) {
    result.push(points[Math.floor(i * stride)]);
  }
  return result;
}
