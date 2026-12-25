import * as THREE from 'three';
import { buildTreeGeometries } from './builders.js';
import { buildBlockMeshes } from './blocks.js';
import { createFinishMarker } from './finishMarker.js';
import { createLaunchMarkers } from './launchMarker.js';

const FOLIAGE = [0x2f7d32, 0x3a8f3c, 0x276b30];
export const CLEAR_MARGIN = 20; // no scenery within this distance of the world's bounds

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A sparse ring of trees outside the world's bounds expanded by CLEAR_MARGIN.
 * Deterministic. Every tree lies outside the expanded rectangle.
 */
export function buildWorldScenery(bounds) {
  const { min, max } = bounds;
  // StuntWorld.bounds.min and .max are Vec3 objects ({x, y, z}).
  const cx = (min.x + max.x) / 2, cz = (min.z + max.z) / 2;
  const hx = (max.x - min.x) / 2 + CLEAR_MARGIN;
  const hz = (max.z - min.z) / 2 + CLEAR_MARGIN;
  const inner = Math.hypot(hx, hz) + 6; // a circle of this radius clears the rectangle's corners
  const count = Math.max(40, Math.min(140, Math.round((inner * 2 * Math.PI) / 30)));
  const rand = rng(Math.round(cx * 7 + cz * 13 + inner * 101));
  const trees = [];
  for (let i = 0; i < count; i++) {
    const a = ((i + rand() * 0.8) / count) * Math.PI * 2;
    const r = inner + rand() * 70;
    trees.push({
      x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r,
      rot: rand() * Math.PI * 2, scale: 1.1 + rand() * 0.9, shade: Math.floor(rand() * 3) % 3,
    });
  }
  return trees;
}

/** Everything that depends on a stunt world: block meshes and a ring of trees. dispose() frees it all. */
export function createWorldScene(world) {
  const group = new THREE.Group();
  group.name = 'stunt-world';
  const geometries = [];
  const materials = [];
  const meshes = [];

  const blocks = buildBlockMeshes(world.blocks);
  for (const mesh of blocks.meshes) group.add(mesh);
  meshes.push(...blocks.meshes);
  geometries.push(...blocks.geometries);
  materials.push(...blocks.materials);

  const trees = buildWorldScenery(world.bounds);
  const { trunk, foliage } = buildTreeGeometries();
  geometries.push(trunk, foliage);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2b });
  const foliageMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  materials.push(trunkMat, foliageMat);
  const trunks = new THREE.InstancedMesh(trunk, trunkMat, trees.length);
  const leaves = new THREE.InstancedMesh(foliage, foliageMat, trees.length);
  trunks.name = 'scenery-trunks';
  leaves.name = 'scenery-foliage';
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  trees.forEach((t, i) => {
    dummy.position.set(t.x, 0, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    leaves.setMatrixAt(i, dummy.matrix);
    leaves.setColorAt(i, col.set(FOLIAGE[t.shade]));
  });
  trunks.frustumCulled = leaves.frustumCulled = false;
  group.add(trunks, leaves);
  meshes.push(trunks, leaves);

  let marker = null;
  if (world.finish) {
    marker = createFinishMarker(world.finish);
    group.add(marker.group);
    geometries.push(...marker.geometries);
    materials.push(...marker.materials);
  }

  const pads = createLaunchMarkers(world.blocks);
  if (pads) {
    group.add(pads.group);
    geometries.push(...pads.geometries);
    materials.push(...pads.materials);
  }

  return {
    group,
    setHighlight() {},
    tick(dt) {
      if (marker) marker.tick(dt);
      if (pads) pads.tick(dt);
    },
    dispose() {
      for (const m of meshes) m.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
