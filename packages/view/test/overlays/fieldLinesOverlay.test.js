import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { FieldLinesOverlay } from '../../overlays/fieldLinesOverlay.js';
import { displaySettings } from '../../settings/displaySettings.js';

// Issue #7: the overlay disposed and re-created ~4,000 three.js objects
// (a Line per streamline, a Cone mesh per arrow) on EVERY frame.

// Same mapping and calling convention as viewport.js: returns a NEW vector
// and ignores any `out` argument, so the overlay must use the return value.
const toThree = (v) => new THREE.Vector3(v[0], v[2], -v[1]);

function snapshotObjects(group) {
  const objects = [];
  group.traverse((o) => {
    objects.push(o);
    if (o.geometry) objects.push(o.geometry);
    if (o.material) objects.push(o.material);
  });
  return objects;
}

function linePositions(overlay) {
  const out = [];
  overlay.group.traverse((o) => {
    if (o.isLineSegments || o.isLine) {
      const attr = o.geometry.getAttribute('position');
      const count = Math.min(attr.count, o.geometry.drawRange.count);
      out.push(...attr.array.slice(0, count * 3));
    }
  });
  return out;
}

describe('FieldLinesOverlay', () => {
  const saved = {};
  let overlay;

  beforeEach(() => {
    for (const k of ['showFieldLines', 'drawRadius', 'fieldLineArrowStyle']) saved[k] = displaySettings[k];
    displaySettings.set('showFieldLines', true);
    displaySettings.set('drawRadius', 5);
    displaySettings.set('fieldLineArrowStyle', 'cone');
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 10, 10);
    camera.updateMatrixWorld();
    overlay = new FieldLinesOverlay(new THREE.Scene(), toThree, camera);
    overlay.minIntervalMs = 0; // no throttling in tests
  });

  afterEach(() => {
    for (const [k, v] of Object.entries(saved)) displaySettings.set(k, v);
  });

  it('draws the lines where the streamlines are (not all at the origin)', () => {
    overlay.update([{ position: [0, 0, 0], mass: 1 }]);
    const positions = linePositions(overlay);
    expect(positions.length).toBeGreaterThan(0);
    expect(positions.some((c) => Math.abs(c) > 1)).toBe(true);
  });

  it('second update with unchanged bodies and settings creates no new three.js objects', () => {
    const bodies = [{ position: [0, 0, 0], mass: 1 }];
    overlay.update(bodies);
    const before = snapshotObjects(overlay.group);
    overlay.update(bodies);
    const after = snapshotObjects(overlay.group);
    expect(after.length).toBe(before.length);
    after.forEach((o, i) => expect(o).toBe(before[i]));
  });

  it('moving bodies updates buffers in place instead of rebuilding objects', () => {
    overlay.update([{ position: [0, 0, 0], mass: 1 }]);
    const before = snapshotObjects(overlay.group);
    const posBefore = linePositions(overlay);

    overlay.update([{ position: [0.5, 0, 0], mass: 1 }]);
    const after = snapshotObjects(overlay.group);

    after.forEach((o, i) => expect(o).toBe(before[i]));
    expect(linePositions(overlay)).not.toEqual(posBefore);
  });
});
