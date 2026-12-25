import * as THREE from 'three';

// Stunt-world blocks: one InstancedMesh per shape, one matrix and one colour per block.

export const TONE_TOP = 1.0;
export const TONE_SIDE = 0.82;
export const TONE_BOTTOM = 0.6;

/** Per-vertex tone from the face normal, so stacked blocks read without textures. */
function tone(ny) {
  return ny > 0.4 ? TONE_TOP : ny < -0.4 ? TONE_BOTTOM : TONE_SIDE;
}

/** Give a non-indexed geometry flat normals and a grey vertex-colour tone per face. */
function finish(geo) {
  geo.computeVertexNormals(); // non-indexed: one normal per triangle, i.e. flat
  const n = geo.getAttribute('normal');
  const c = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const t = tone(n.getY(i));
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = t;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

export function buildBoxGeometry() {
  return finish(new THREE.BoxGeometry(1, 1, 1).toNonIndexed());
}

export function buildCylinderGeometry() {
  return finish(new THREE.CylinderGeometry(0.5, 0.5, 1, 16).toNonIndexed());
}

/**
 * Unit wedge. Bounding box -0.5..0.5. The slope rises from the bottom edge at
 * z = -0.5 to the top edge at z = +0.5; the z = +0.5 face is vertical.
 */
export function buildWedgeGeometry() {
  const A = [-0.5, -0.5, -0.5], B = [0.5, -0.5, -0.5], C = [0.5, -0.5, 0.5];
  const D = [-0.5, -0.5, 0.5], E = [-0.5, 0.5, 0.5], F = [0.5, 0.5, 0.5];
  const s = Math.SQRT1_2;
  // [outward normal, polygon (fan-triangulated)]
  const faces = [
    [[0, -1, 0], [A, B, C, D]], // bottom
    [[0, 0, 1], [D, C, F, E]], // vertical back
    [[0, s, -s], [A, B, F, E]], // slope
    [[-1, 0, 0], [A, D, E]], // left triangle
    [[1, 0, 0], [B, C, F]], // right triangle
  ];
  const pos = [];
  for (const [nrm, poly] of faces) {
    for (let i = 1; i < poly.length - 1; i++) {
      let [p0, p1, p2] = [poly[0], poly[i], poly[i + 1]];
      // wind counter-clockwise seen from outside: cross(p1-p0, p2-p0) must face nrm
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      if (cx * nrm[0] + cy * nrm[1] + cz * nrm[2] < 0) [p1, p2] = [p2, p1];
      pos.push(...p0, ...p1, ...p2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  return finish(geo);
}

const GEOMETRY = { box: buildBoxGeometry, ramp: buildWedgeGeometry, cylinder: buildCylinderGeometry };

/**
 * Build the instanced meshes for a list of resolved blocks.
 * @returns {{ meshes: THREE.InstancedMesh[], geometries: THREE.BufferGeometry[], materials: THREE.Material[] }}
 */
export function buildBlockMeshes(blocks) {
  const byShape = { box: [], ramp: [], cylinder: [] };
  for (const b of blocks) (byShape[b.shape] || byShape.box).push(b);

  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const meshes = [];
  const geometries = [];
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const col = new THREE.Color();

  for (const shape of Object.keys(byShape)) {
    const list = byShape[shape];
    if (!list.length) continue;
    const geo = GEOMETRY[shape]();
    geometries.push(geo);
    const mesh = new THREE.InstancedMesh(geo, material, list.length);
    mesh.name = 'blocks-' + shape;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      // Block.pos and Block.size are Vec3 objects ({x, y, z}); only quat is an array.
      pos.set(b.pos.x, b.pos.y, b.pos.z);
      quat.set(b.quat[0], b.quat[1], b.quat[2], b.quat[3]);
      if (shape === 'cylinder') scale.set(b.size.x, b.size.y, b.size.x);
      else scale.set(b.size.x, b.size.y, b.size.z);
      m.compose(pos, quat, scale);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, col.setHex(b.color));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false; // one bounding sphere per mesh would be wrong anyway; no per-frame cost either way
    meshes.push(mesh);
  }
  return { meshes, geometries, materials: [material] };
}
