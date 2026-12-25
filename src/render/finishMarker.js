import * as THREE from 'three';

export const BEAM_HEIGHT = 60;
const VOLUME_COLOR = 0x35e0ff;
const EDGE_COLOR = 0x9ff3ff;
const BASE_OPACITY = 0.18;
const PULSE_AMOUNT = 0.07;
const PULSE_RATE = 2.2; // rad/s
const BAND_HEIGHT = 1.0;
const CELL = 0.5;

/** Chequered ring of quads around the box's four side faces, near the top. Vertex colours, box-local metres. */
function buildBandGeometry(hx, hy, hz, bandH) {
  const pos = [], col = [];
  const e = 0.02; // stand just outside the faces
  const rows = Math.max(1, Math.round(bandH / CELL));
  const rh = bandH / rows;
  const quad = (a, b, c, d, white) => {
    for (const p of [a, b, c, a, c, d]) { pos.push(p[0], p[1], p[2]); const v = white ? 1 : 0.05; col.push(v, v, v); }
  };
  // [fixed axis value, along-axis half extent, orientation]
  const faces = [
    (u, y) => [u, y, hz + e], (u, y) => [-u, y, -hz - e],
    (u, y) => [hx + e, y, -u], (u, y) => [-hx - e, y, u],
  ];
  const halves = [hx, hx, hz, hz];
  faces.forEach((at, f) => {
    const half = halves[f];
    const cells = Math.max(2, Math.round((half * 2) / CELL));
    const cw = (half * 2) / cells;
    for (let i = 0; i < cells; i++) for (let r = 0; r < rows; r++) {
      const u0 = -half + i * cw, u1 = u0 + cw;
      const y1 = hy + e - r * rh, y0 = y1 - rh;
      quad(at(u0, y0), at(u1, y0), at(u1, y1), at(u0, y1), (i + r) % 2 === 0);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Tall thin open tube with per-vertex alpha fading from 0.55 at the base to 0 at the top. */
function buildBeamGeometry(radius, height) {
  const g = new THREE.CylinderGeometry(radius, radius, height, 8, 1, true);
  const p = g.getAttribute('position');
  const c = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / height + 0.5; // 0 at base, 1 at top
    c.set([0.6, 0.95, 1, 0.55 * (1 - t)], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 4));
  return g;
}

/**
 * The finish trigger of a stunt world: translucent volume with bright edges, a
 * chequered band, and a tall beacon beam. Children sit in world space.
 * tick(dt) pulses the volume's opacity without allocating.
 */
export function createFinishMarker(finish) {
  const { pos, size, quat } = finish; // Vec3 objects; quat is an array
  const group = new THREE.Group();
  group.name = 'finish-marker';
  const geometries = [], materials = [];
  const q = new THREE.Quaternion(quat[0], quat[1], quat[2], quat[3]).normalize();

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const volumeMat = new THREE.MeshBasicMaterial({
    color: VOLUME_COLOR, transparent: true, opacity: BASE_OPACITY, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const volume = new THREE.Mesh(boxGeo, volumeMat);
  volume.name = 'finish-box';
  volume.position.set(pos.x, pos.y, pos.z);
  volume.quaternion.copy(q);
  volume.scale.set(size.x, size.y, size.z);
  volume.renderOrder = 2;

  const edgeGeo = new THREE.EdgesGeometry(boxGeo);
  const edgeMat = new THREE.LineBasicMaterial({ color: EDGE_COLOR, transparent: true, opacity: 1, depthWrite: false, fog: false });
  const edges = new THREE.LineSegments(edgeGeo, edgeMat);
  edges.name = 'finish-edges';
  edges.position.copy(volume.position);
  edges.quaternion.copy(q);
  edges.scale.copy(volume.scale);
  edges.renderOrder = 3;

  const bandH = Math.min(BAND_HEIGHT, size.y);
  const bandGeo = buildBandGeometry(size.x / 2, size.y / 2, size.z / 2, bandH);
  // Band cells are in metres, so no scale; it follows the box's position and rotation.
  // The band is placed at the top of the box in local space (y = +hy).
  const bandMat = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const band = new THREE.Mesh(bandGeo, bandMat);
  band.name = 'finish-band';
  band.position.copy(volume.position);
  band.quaternion.copy(q);
  band.renderOrder = 3;

  // Beam rises BEAM_HEIGHT above the box's highest point, from its top.
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q).elements; // column-major
  const halfUp = (Math.abs(m[1]) * size.x + Math.abs(m[5]) * size.y + Math.abs(m[9]) * size.z) / 2;
  const beamGeo = buildBeamGeometry(0.6, BEAM_HEIGHT);
  const beamMat = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.name = 'finish-beam';
  beam.position.set(pos.x, pos.y + halfUp + BEAM_HEIGHT / 2, pos.z);
  beam.frustumCulled = false;
  beam.renderOrder = 1;

  group.add(volume, edges, band, beam);
  geometries.push(boxGeo, edgeGeo, bandGeo, beamGeo);
  materials.push(volumeMat, edgeMat, bandMat, beamMat);

  let time = 0;
  return {
    group,
    geometries,
    materials,
    tick(dt) {
      if (!Number.isFinite(dt) || dt < 0) return;
      time = (time + dt) % (Math.PI * 2 / PULSE_RATE * 1000);
      const s = Math.sin(time * PULSE_RATE);
      volumeMat.opacity = BASE_OPACITY + PULSE_AMOUNT * s;
      edgeMat.opacity = 0.8 + 0.2 * s;
    },
  };
}
