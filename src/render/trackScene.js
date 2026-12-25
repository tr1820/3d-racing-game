import * as THREE from 'three';
import {
  buildRoadGeometry, buildGateGeometry, buildSceneryLayout,
  buildTreeGeometries, buildPostGeometry, buildTerrainGeometry, buildRampGeometry, BANK_COLOR,
} from './builders.js';

const FOLIAGE = [0x2f7d32, 0x3a8f3c, 0x276b30];

/** Everything that depends on the track: road, gates, scenery. dispose() frees it all. */
export function createTrackScene(track) {
  const group = new THREE.Group();
  const geometries = [];
  const materials = [];
  const track_ = (g) => { geometries.push(g); return g; };
  const mat = (m) => { materials.push(m); return m; };

  // road
  const roadMat = mat(new THREE.MeshLambertMaterial({
    vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  group.add(new THREE.Mesh(track_(buildRoadGeometry(track)), roadMat));

  // grass banks beside raised road
  const terrain = buildTerrainGeometry(track);
  if (terrain) {
    const bankMat = mat(new THREE.MeshLambertMaterial({ color: BANK_COLOR }));
    group.add(new THREE.Mesh(track_(terrain), bankMat));
  }

  // jump ramps
  const rampGeo = buildRampGeometry(track);
  if (rampGeo) {
    const rampMat = mat(new THREE.MeshLambertMaterial({
      vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    }));
    group.add(new THREE.Mesh(track_(rampGeo), rampMat));
  }

  // gates
  const dim = mat(new THREE.MeshBasicMaterial({ color: 0x5d6b7a, vertexColors: true }));
  const bright = mat(new THREE.MeshBasicMaterial({ color: 0xffd21f, vertexColors: true }));
  const finishDim = mat(new THREE.MeshBasicMaterial({ color: 0xc4c9cf, vertexColors: true }));
  const finishBright = mat(new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }));
  const gates = track.checkpoints.map((cp) => {
    const mesh = new THREE.Mesh(track_(buildGateGeometry(cp, track)), cp.isFinish ? finishDim : dim);
    group.add(mesh);
    return { mesh, isFinish: cp.isFinish };
  });
  let highlighted = -1;
  function setHighlight(index) {
    if (index === highlighted) return;
    highlighted = index;
    gates.forEach((g, i) => {
      const on = i === index;
      g.mesh.material = g.isFinish ? (on ? finishBright : finishDim) : (on ? bright : dim);
    });
  }

  // scenery
  const layout = buildSceneryLayout(track);
  const { trunk, foliage } = buildTreeGeometries();
  track_(trunk); track_(foliage);
  const trunkMat = mat(new THREE.MeshLambertMaterial({ color: 0x6b4a2b }));
  const foliageMat = mat(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const nt = layout.trees.length;
  const trunks = new THREE.InstancedMesh(trunk, trunkMat, Math.max(1, nt));
  const leaves = new THREE.InstancedMesh(foliage, foliageMat, Math.max(1, nt));
  trunks.count = leaves.count = nt;
  layout.trees.forEach((t, i) => {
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

  const postGeo = track_(buildPostGeometry());
  const postMat = mat(new THREE.MeshLambertMaterial({ color: 0xff7a1a }));
  const posts = new THREE.InstancedMesh(postGeo, postMat, Math.max(1, layout.posts.length));
  posts.count = layout.posts.length;
  layout.posts.forEach((p, i) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
  });
  posts.frustumCulled = false;
  group.add(posts);

  return {
    group,
    setHighlight,
    dispose() {
      trunks.dispose(); leaves.dispose(); posts.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
