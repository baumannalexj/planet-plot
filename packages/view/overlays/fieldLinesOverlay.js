// Gravitational field-line overlay — streamlines traced from shell-grid seeds
// around the bodies, flowing toward the attracting mass (see
// FieldLinesCalculator for the integration; this file just draws its output).
//
// Performance (issue #7): everything is drawn with a FIXED set of three.js
// objects — one LineSegments for all streamlines and one InstancedMesh per
// arrow style — whose buffers are rewritten in place. Nothing is created or
// disposed per frame (buffers only grow, by doubling, when a bigger capacity
// is needed). Streamlines are only re-traced when the bodies or the relevant
// settings changed, and body-driven re-traces are throttled to minIntervalMs.

import * as THREE from 'three';
import { OverlayRenderer } from '@api/strategies/OverlayRenderer.js';
import { displaySettings } from '../settings/displaySettings.js';
import { FieldLinesCalculator } from '@core/fields/FieldLinesCalculator.js';

const LINE_COLOR = 0x9f7aea;
const ARROW_SPACING = 8;
const ARROW_RADIUS = 0.025; // diameter 0.05, height 0.15 -> 3:1 length:width
const ARROW_HEIGHT = 0.15;
const BARB_SIZE = 0.18; // world-space quad edge at scale 1x, roughly cone-sized
const DEFAULT_MIN_INTERVAL_MS = 100; // max ~10 body-driven re-traces per second

const UP = new THREE.Vector3(0, 1, 0);

// Small open chevron/barb (not a filled triangle), drawn once and rasterized
// to a texture — same "SVG string -> Image -> drawImage onto a
// CanvasTexture" technique as billboardArrowOverlay.js's makeArrowTexture,
// just sourced from SVG markup instead of canvas-path drawing.
const BARB_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
  '<path d="M12 14 L50 32 L12 50" fill="none" stroke="#ffffff" ' +
  'stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** Rasterize BARB_SVG onto an offscreen canvas and return a CanvasTexture. */
function makeBarbTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  const img = new Image();
  img.onload = () => {
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    texture.needsUpdate = true;
  };
  img.src = 'data:image/svg+xml;base64,' + btoa(BARB_SVG);
  return texture;
}

function nextCapacity(needed, current) {
  let cap = Math.max(current, 256);
  while (cap < needed) cap *= 2;
  return cap;
}

export class FieldLinesOverlay extends OverlayRenderer {
  constructor(scene, toThree, camera) {
    super();
    this.scene = scene;
    this.toThree = toThree; // (v) => THREE.Vector3; use the RETURN value
    this.camera = camera;
    this.calculator = new FieldLinesCalculator();
    this.minIntervalMs = DEFAULT_MIN_INTERVAL_MS;

    this.group = new THREE.Group();
    this.group.visible = displaySettings.showFieldLines;
    scene.add(this.group);

    // All streamlines as one LineSegments (pairs of vertices).
    this._lineCapacity = 0; // vertices
    this.lineSegments = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: LINE_COLOR, transparent: true, opacity: 0.6 })
    );
    this.lineSegments.frustumCulled = false; // bounds change every re-trace
    this._ensureLineCapacity(1);
    this.group.add(this.lineSegments);

    // Arrow anchors (position + unit tangent, in three.js space) from the last re-trace.
    this._arrowCount = 0;
    this._arrowCapacity = 0;
    this._anchors = new Float32Array(0);
    this._tangents = new Float32Array(0);

    // One InstancedMesh per style, created on first use and only rebuilt to grow.
    this._coneMesh = null;
    this._barbMesh = null;
    this._barbTexture = null; // built on first use of the 'svg-barb' style (needs a DOM)

    this._lastComputeAt = -Infinity;
    this._lastBodiesKey = null;
    this._lastSettingsKey = null;

    this._position = new THREE.Vector3();
    this._tangent = new THREE.Vector3();
    this._quaternion = new THREE.Quaternion();
    this._scale = new THREE.Vector3();
    this._matrix = new THREE.Matrix4();
    this._basisMatrix = new THREE.Matrix4();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._axisX = new THREE.Vector3();
    this._axisY = new THREE.Vector3();
    this._toCameraDir = new THREE.Vector3();

    displaySettings.onChange((s) => {
      this.group.visible = s.showFieldLines;
    });
  }

  /**
   * Camera-facing quaternion for a quad whose in-plane X axis follows
   * `direction`'s screen-space projection — same basis-from-camera-axes
   * construction as BillboardArrowOverlay.update() (see that file's comment
   * for why setFromUnitVectors(normal, toCameraDir) is insufficient: it
   * leaves roll unconstrained, so the quad's on-screen angle would drift
   * from `direction` as the camera orbits).
   */
  _billboardQuaternion(position, direction) {
    this._right.setFromMatrixColumn(this.camera.matrixWorld, 0);
    this._up.setFromMatrixColumn(this.camera.matrixWorld, 1);

    const vx = direction.dot(this._right);
    const vy = direction.dot(this._up);
    const angle = Math.atan2(vy, vx);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    this._axisX.set(
      this._right.x * cosA + this._up.x * sinA,
      this._right.y * cosA + this._up.y * sinA,
      this._right.z * cosA + this._up.z * sinA
    );
    this._axisY.set(
      this._up.x * cosA - this._right.x * sinA,
      this._up.y * cosA - this._right.y * sinA,
      this._up.z * cosA - this._right.z * sinA
    );
    this._toCameraDir.subVectors(this.camera.position, position).normalize();
    this._basisMatrix.makeBasis(this._axisX, this._axisY, this._toCameraDir);
    this._quaternion.setFromRotationMatrix(this._basisMatrix);
    return this._quaternion;
  }

  _ensureLineCapacity(vertices) {
    if (vertices <= this._lineCapacity) return;
    this._lineCapacity = nextCapacity(vertices, this._lineCapacity);
    const attr = new THREE.BufferAttribute(new Float32Array(this._lineCapacity * 3), 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    this.lineSegments.geometry.setAttribute('position', attr);
  }

  _ensureArrowCapacity(count) {
    if (count <= this._arrowCapacity) return;
    this._arrowCapacity = nextCapacity(count, this._arrowCapacity);
    this._anchors = new Float32Array(this._arrowCapacity * 3);
    this._tangents = new Float32Array(this._arrowCapacity * 3);
    // Instanced meshes are sized by capacity; drop them so they rebuild at the new size.
    this._disposeMesh('_coneMesh');
    this._disposeMesh('_barbMesh');
  }

  _disposeMesh(field) {
    const mesh = this[field];
    if (!mesh) return;
    this.group.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
    mesh.dispose();
    this[field] = null;
  }

  _instancedMesh(field, makeGeometry, makeMaterial) {
    if (!this[field]) {
      const mesh = new THREE.InstancedMesh(makeGeometry(), makeMaterial(), this._arrowCapacity || 1);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
      this[field] = mesh;
    }
    return this[field];
  }

  _settingsKey() {
    const s = displaySettings;
    return [s.drawRadius, s.radiusIterations, s.thetaIterations, s.phiIterations,
      s.magnitudeModSkewAll, s.iconCount, s.fieldLinesScale, s.fieldLineArrowStyle].join('|');
  }

  update(relBodies) {
    if (!displaySettings.showFieldLines) return;

    const settingsKey = this._settingsKey();
    const bodiesKey = relBodies.map((b) => `${b.position[0]},${b.position[1]},${b.position[2]},${b.mass}`).join(';');
    const now = performance.now();
    const settingsChanged = settingsKey !== this._lastSettingsKey;
    const bodiesChanged = bodiesKey !== this._lastBodiesKey;
    const due = now - this._lastComputeAt >= this.minIntervalMs;

    if (settingsChanged || (bodiesChanged && due)) {
      this._retrace(relBodies);
      this._lastSettingsKey = settingsKey;
      this._lastBodiesKey = bodiesKey;
      this._lastComputeAt = now;
    }

    // Billboarded barbs face the camera, which moves independently of the bodies.
    if (displaySettings.fieldLineArrowStyle === 'svg-barb') this._writeArrowMatrices();
  }

  _retrace(relBodies) {
    const streamlines = this.calculator.compute(relBodies, {
      drawRadius: displaySettings.drawRadius,
      radiusIterations: displaySettings.radiusIterations,
      thetaIterations: displaySettings.thetaIterations,
      phiIterations: displaySettings.phiIterations,
      skew: displaySettings.magnitudeModSkewAll,
      iconCount: displaySettings.iconCount,
    });

    let vertexCount = 0;
    let arrowCount = 0;
    for (const { points } of streamlines) {
      if (points.length < 2) continue;
      vertexCount += (points.length - 1) * 2;
      arrowCount += Math.ceil((points.length - 1) / ARROW_SPACING);
    }
    this._ensureLineCapacity(vertexCount);
    this._ensureArrowCapacity(arrowCount);

    const positions = this.lineSegments.geometry.getAttribute('position');
    const pos = positions.array;
    let v = 0;
    let a = 0;
    for (const { points } of streamlines) {
      if (points.length < 2) continue;
      // Map once per point; reuse for both ends of the adjacent segments.
      let prev = this.toThree(points[0]);
      for (let i = 1; i < points.length; i++) {
        const cur = this.toThree(points[i]);
        pos[v++] = prev.x; pos[v++] = prev.y; pos[v++] = prev.z;
        pos[v++] = cur.x; pos[v++] = cur.y; pos[v++] = cur.z;

        if ((i - 1) % ARROW_SPACING === 0) {
          this._tangent.subVectors(cur, prev);
          if (this._tangent.lengthSq() > 1e-20) {
            this._tangent.normalize();
            this._anchors[a * 3] = prev.x; this._anchors[a * 3 + 1] = prev.y; this._anchors[a * 3 + 2] = prev.z;
            this._tangents[a * 3] = this._tangent.x; this._tangents[a * 3 + 1] = this._tangent.y; this._tangents[a * 3 + 2] = this._tangent.z;
            a++;
          }
        }
        prev = cur;
      }
    }
    this.lineSegments.geometry.setDrawRange(0, v / 3);
    positions.needsUpdate = true;
    this._arrowCount = a;

    this._writeArrowMatrices();
  }

  _writeArrowMatrices() {
    const style = displaySettings.fieldLineArrowStyle;
    const scale = displaySettings.fieldLinesScale;

    const cone = style === 'svg-barb' ? null : this._instancedMesh(
      '_coneMesh',
      () => new THREE.ConeGeometry(ARROW_RADIUS, ARROW_HEIGHT, 6),
      () => new THREE.MeshBasicMaterial({ color: LINE_COLOR })
    );
    const barb = style !== 'svg-barb' ? null : this._instancedMesh(
      '_barbMesh',
      () => new THREE.PlaneGeometry(1, 1),
      () => new THREE.MeshBasicMaterial({
        map: (this._barbTexture ??= makeBarbTexture()),
        color: LINE_COLOR,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    if (this._coneMesh) this._coneMesh.visible = !!cone;
    if (this._barbMesh) this._barbMesh.visible = !!barb;

    const mesh = cone ?? barb;
    const size = cone ? scale : BARB_SIZE * scale;
    if (size <= 1e-6) {
      mesh.count = 0; // degenerate zero-size arrows: draw none
      return;
    }

    for (let i = 0; i < this._arrowCount; i++) {
      this._position.fromArray(this._anchors, i * 3);
      this._tangent.fromArray(this._tangents, i * 3);
      if (cone) {
        this._quaternion.setFromUnitVectors(UP, this._tangent);
        this._scale.set(size, size, size);
      } else {
        this._billboardQuaternion(this._position, this._tangent);
        this._scale.set(size, size, 1);
      }
      this._matrix.compose(this._position, this._quaternion, this._scale);
      mesh.setMatrixAt(i, this._matrix);
    }
    mesh.count = this._arrowCount;
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this._disposeMesh('_coneMesh');
    this._disposeMesh('_barbMesh');
    this.lineSegments.geometry.dispose();
    this.lineSegments.material.dispose();
    this._barbTexture?.dispose();
    this.scene.remove(this.group);
  }
}
