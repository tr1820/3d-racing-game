import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildRoadGeometry, buildGateGeometry, buildSceneryLayout,
  buildTreeGeometries, buildPostGeometry,
} from '../src/render/builders.js';
import { createChaseCamera, YAW_K } from '../src/render/chaseCamera.js';
import { createCarModel } from '../src/render/carMesh.js';
import { SURFACES, surfaceOf } from '../src/sim/surfaces.js';
import { carShake, cameraShake, shakeIntensity } from '../src/render/shake.js';

function stubTrack(radius = 60, hw = 5) {
  const n = Math.round(2 * Math.PI * radius);
  const samples = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    // counter-clockwise seen from above is turning left; yaw measured as in the contract
    const pos = { x: Math.cos(a) * radius, y: 0, z: Math.sin(a) * radius };
    const tangent = { x: -Math.sin(a), y: 0, z: Math.cos(a) };
    const right = { x: -tangent.z, y: 0, z: tangent.x }; // (-cos yaw, 0, sin yaw) with yaw = atan2(tx, tz)
    samples.push({ s: (i / n) * 2 * Math.PI * radius, pos, tangent, right, halfWidth: hw });
  }
  const length = 2 * Math.PI * radius;
  const mk = (i, index, isFinish) => ({ ...samples[i], index, isFinish });
  return {
    id: 'stub', length, samples,
    checkpoints: [mk(Math.floor(n / 2), 0, false), mk(0, 1, true)],
  };
}

function noNaN(geo) {
  const p = geo.getAttribute('position');
  assert.ok(p.count > 0, 'vertex count');
  for (let i = 0; i < p.array.length; i++) assert.ok(Number.isFinite(p.array[i]), 'finite position');
}

test('right vector convention matches the contract', () => {
  const t = stubTrack();
  const s = t.samples[10];
  const yaw = Math.atan2(s.tangent.x, s.tangent.z);
  assert.ok(Math.abs(s.right.x - -Math.cos(yaw)) < 1e-9);
  assert.ok(Math.abs(s.right.z - Math.sin(yaw)) < 1e-9);
});

test('road geometry is valid, faces up', () => {
  const g = buildRoadGeometry(stubTrack());
  noNaN(g);
  const n = g.getAttribute('normal');
  let up = 0;
  for (let i = 0; i < n.count; i++) if (n.getY(i) > 0.9) up++;
  assert.equal(up, n.count, 'every road normal points up');
});

test('gate geometry is valid for normal and finish gates', () => {
  const t = stubTrack();
  for (const cp of t.checkpoints) {
    const g = buildGateGeometry(cp);
    noNaN(g);
    g.computeBoundingBox();
    assert.ok(g.boundingBox.max.y >= 5, 'tall enough to drive under');
  }
});

test('scenery: deterministic, off the road, within range', () => {
  const t = stubTrack();
  const a = buildSceneryLayout(t);
  const b = buildSceneryLayout(t);
  assert.deepEqual(a, b);
  assert.ok(a.trees.length > 50 && a.trees.length <= 400);
  assert.ok(a.posts.length > 0);
  for (const item of [...a.trees, ...a.posts]) {
    let min = Infinity;
    for (const s of t.samples) {
      min = Math.min(min, Math.hypot(item.x - s.pos.x, item.z - s.pos.z) - s.halfWidth);
    }
    assert.ok(min >= 6, `item ${min} m from road edge`);
    assert.ok(min <= 160);
  }
  const { trunk, foliage } = buildTreeGeometries();
  noNaN(trunk); noNaN(foliage); noNaN(buildPostGeometry());
});

test('car model builds with four wheels and two steering pivots', () => {
  const m = createCarModel();
  assert.equal(m.wheels.length, 4);
  assert.equal(m.frontPivots.length, 2);
  assert.ok(m.frontPivots.every((p) => p.position.z > 0));
  const box = new THREE.Box3().setFromObject(m.root);
  assert.ok(Math.abs(box.max.z - box.min.z - 4.2) < 0.1);
  assert.ok(box.max.x - box.min.x < 2.1);
});

test('chase camera ends up behind the car, looking at it', () => {
  for (const yaw of [0, 1, -2.5, 3]) {
    const cam = new THREE.PerspectiveCamera(60, 1.6, 0.3, 1500);
    const chase = createChaseCamera(cam);
    const pose = { x: 10, y: 0, z: -20, yaw, pitch: 0, roll: 0 };
    chase.reset(pose);
    for (let i = 0; i < 300; i++) chase.update(pose, 30, 1 / 60);
    cam.updateMatrixWorld();
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const toCar = new THREE.Vector3(pose.x, pose.y, pose.z).sub(cam.position);
    assert.ok(toCar.dot(fwd) > 6, 'camera is behind the car');
    assert.ok(cam.position.y > 2);
    const look = cam.getWorldDirection(new THREE.Vector3());
    assert.ok(look.dot(toCar.normalize()) > 0.95, 'camera looks toward the car');
    if (yaw === 0) assert.ok(cam.position.z < pose.z);
    assert.ok(cam.fov > 60 && cam.fov < 78);
  }
});

test('chase camera lags the yaw and wraps the shortest way', () => {
  const cam = new THREE.PerspectiveCamera(60, 1.6, 0.3, 1500);
  const chase = createChaseCamera(cam);
  chase.reset({ x: 0, y: 0, z: 0, yaw: 3, pitch: 0, roll: 0 });
  chase.update({ x: 0, y: 0, z: 0, yaw: -3, pitch: 0, roll: 0 }, 0, 1 / 60);
  assert.ok(Math.abs(chase.yaw) > 2.9, 'went through pi, not through 0');
});

// ---------------------------------------------------------------- surfaces

function mixedTrack() {
  const t = stubTrack();
  // tarmac, dirt [100,160), sand [200,230), ice [300,340)
  t.samples.forEach((s, i) => {
    s.surface = i >= 100 && i < 160 ? 'dirt' : i >= 200 && i < 230 ? 'sand' : i >= 300 && i < 340 ? 'ice' : 'tarmac';
  });
  return t;
}

/** Colours of the road-ribbon vertices (y = 0.02) at the outer edge of a sample. */
function edgeColoursAt(g, sample) {
  const pos = g.getAttribute('position'), col = g.getAttribute('color');
  const out = [];
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getY(i) - 0.02) > 1e-6) continue;
    const dx = pos.getX(i) - sample.pos.x, dz = pos.getZ(i) - sample.pos.z;
    const o = dx * sample.right.x + dz * sample.right.z;
    if (Math.hypot(dx, dz) - sample.halfWidth > 1e-4 || Math.abs(Math.abs(o) - sample.halfWidth) > 1e-4) continue;
    out.push([col.getX(i), col.getY(i), col.getZ(i)]);
  }
  return out;
}

const is = (c, hex) => {
  const e = new THREE.Color(hex);
  return Math.abs(c[0] - e.r) + Math.abs(c[1] - e.g) + Math.abs(c[2] - e.b) < 1e-5;
};

test('road colours follow the surface table, with a hard line at the boundary', () => {
  const t = mixedTrack();
  const g = buildRoadGeometry(t);
  assert.ok(g.getAttribute('color'));
  noNaN(g);
  for (const [i, id] of [[120, 'dirt'], [210, 'sand'], [320, 'ice'], [50, 'tarmac']]) {
    const cs = edgeColoursAt(g, t.samples[i]);
    assert.ok(cs.length >= 2);
    assert.ok(cs.every((c) => is(c, SURFACES[id].color)), `sample ${i} is ${id}`);
  }
  // tarmac -> dirt at sample 100: vertices duplicated at the same place, two colours
  const a = edgeColoursAt(g, t.samples[100]);
  assert.ok(a.some((c) => is(c, SURFACES.tarmac.color)) && a.some((c) => is(c, SURFACES.dirt.color)));
  // dirt -> tarmac at sample 160
  const b = edgeColoursAt(g, t.samples[160]);
  assert.ok(b.some((c) => is(c, SURFACES.tarmac.color)) && b.some((c) => is(c, SURFACES.dirt.color)));
});

test('a missing surface is tarmac', () => {
  const t = stubTrack();
  const cs = edgeColoursAt(buildRoadGeometry(t), t.samples[10]);
  assert.ok(cs.length && cs.every((c) => is(c, SURFACES.tarmac.color)));
});

test('edge and centre lines only appear on tarmac', () => {
  const t = mixedTrack();
  const g = buildRoadGeometry(t);
  const pos = g.getAttribute('position'), col = g.getAttribute('color');
  assert.ok(pos.count < buildRoadGeometry(stubTrack()).getAttribute('position').count, 'fewer vertices than an all-tarmac track');
  const nearest = (x, z) => {
    let best = 0, bd = Infinity;
    for (let k = 0; k < t.samples.length; k++) {
      const d = Math.hypot(x - t.samples[k].pos.x, z - t.samples[k].pos.z);
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  };
  let whiteOnTarmac = 0;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getY(i) - 0.045) > 1e-6 || !is([col.getX(i), col.getY(i), col.getZ(i)], 0xf2f2f2)) continue;
    const k = nearest(pos.getX(i), pos.getZ(i));
    assert.ok(!(k > 101 && k < 159) && !(k > 201 && k < 229) && !(k > 301 && k < 339), `line at sample ${k}`);
    whiteOnTarmac++;
  }
  assert.ok(whiteOnTarmac > 0, 'lines still drawn on tarmac');
});

// ---------------------------------------------------------------- shake

test('shake is zero at rest and on tarmac, bounded on the roughest surface', () => {
  assert.equal(shakeIntensity('tarmac', 40), 0);
  assert.equal(shakeIntensity('dirt', 0), 0);
  assert.ok(Math.abs(shakeIntensity('dirt', 10) - surfaceOf('dirt').roughness * 0.5) < 1e-9);
  assert.equal(shakeIntensity('dirt', 30), surfaceOf('dirt').roughness);
  const o = { x: 0, y: 0, roll: 0 };
  let maxY = 0, maxR = 0, maxCamY = 0, maxCamX = 0;
  for (let i = 0; i < 20000; i++) {
    const t = i / 600;
    carShake(o, t, 1); maxY = Math.max(maxY, Math.abs(o.y)); maxR = Math.max(maxR, Math.abs(o.roll));
    cameraShake(o, t, 1); maxCamY = Math.max(maxCamY, Math.abs(o.y)); maxCamX = Math.max(maxCamX, Math.abs(o.x));
  }
  assert.ok(maxY <= 0.04 + 1e-9 && maxY > 0.015, `car y ${maxY}`);
  assert.ok(maxR <= 0.012 + 1e-9 && maxR > 0.004);
  assert.ok(maxCamY <= 0.02 + 1e-9 && maxCamY > 0.008 && maxCamX <= 0.01 + 1e-9);
  carShake(o, 1.234, 0);
  assert.equal(o.y, 0);
  assert.equal(o.roll, 0);
});

test('camera shake is off at zero intensity and small otherwise', () => {
  const run = (k) => {
    const cam = new THREE.PerspectiveCamera(60, 1.6, 0.3, 1500);
    const chase = createChaseCamera(cam);
    const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
    chase.reset(pose);
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < 300; i++) {
      chase.update(pose, 0, 1 / 60, k);
      min = Math.min(min, cam.position.y); max = Math.max(max, cam.position.y);
    }
    return max - min;
  };
  assert.equal(run(0), 0);
  const r = run(1);
  assert.ok(r > 0.005 && r <= 0.04 + 1e-9, `range ${r}`);
});

// ---------------------------------------------------------------- camera framing

function projectedBox(cam, pose) {
  const m = createCarModel();
  m.root.position.set(pose.x, pose.y, pose.z);
  m.root.rotation.y = pose.yaw;
  m.root.updateMatrixWorld(true);
  cam.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m.root);
  const r = { top: -Infinity, bottom: Infinity, left: Infinity, right: -Infinity };
  const v = new THREE.Vector3();
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    v.set(x, y, z).project(cam);
    r.top = Math.max(r.top, v.y); r.bottom = Math.min(r.bottom, v.y);
    r.left = Math.min(r.left, v.x); r.right = Math.max(r.right, v.x);
  }
  return r;
}

test('at standstill the whole car sits in the lower-middle of the frame with road ahead', () => {
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 1500);
  const chase = createChaseCamera(cam);
  const pose = { x: 5, y: 0, z: 5, yaw: 0.7, pitch: 0, roll: 0 };
  chase.reset(pose);
  chase.update(pose, 0, 1 / 60);
  const r = projectedBox(cam, pose);
  assert.ok(r.top < 0.05, `car top at ndc ${r.top}`);
  assert.ok(r.bottom > -0.9, `car bottom at ndc ${r.bottom}`);
  assert.ok(r.top - r.bottom < 0.8, 'car does not fill the frame');
  assert.ok(r.left > -0.5 && r.right < 0.5);
  const v = new THREE.Vector3(pose.x + Math.sin(pose.yaw) * 40, 0, pose.z + Math.cos(pose.yaw) * 40).project(cam);
  assert.ok(v.y > r.top && v.y < 1, 'road 40 m ahead is visible above the car');
});

test('camera yaw lag at a sustained 1.5 rad/s turn is visible and the car stays in frame', () => {
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 1500);
  const chase = createChaseCamera(cam);
  const rate = 1.5, dt = 1 / 60;
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  chase.reset(pose);
  let lag = 0;
  for (let i = 0; i < 300; i++) {
    pose.yaw += rate * dt;
    pose.x += Math.sin(pose.yaw) * 25 * dt;
    pose.z += Math.cos(pose.yaw) * 25 * dt;
    chase.update(pose, 25, dt);
    lag = pose.yaw - chase.yaw;
  }
  assert.ok(Math.abs(lag - rate / YAW_K) < 0.03, `lag ${lag}`);
  assert.ok(lag > 0.15 && lag < 0.35, 'visible but not extreme');
  const r = projectedBox(cam, pose);
  assert.ok(r.left > -0.9 && r.right < 0.9 && r.bottom > -0.95 && r.top < 0.95, JSON.stringify(r));
});

// ---------------------------------------------------------------- milestone 3: elevation

import {
  buildTerrainGeometry, buildRampGeometry, KERB_WIDTH,
} from '../src/render/builders.js';
import { createBlob, placeBlob, BLOB_FADE_HEIGHT } from '../src/render/carMesh.js';

/**
 * A circular track (turning right: the centre of curvature is on the right) with
 * a hill, a banked stretch, one ramp and a surfaceAt that follows the contract.
 */
function stub3d({ radius = 60, hw = 5, hill = 4, bankMax = 0.15, slopeK = 1.5 } = {}) {
  const L = 2 * Math.PI * radius;
  const n = Math.round(L);
  const yc = (s) => hill * Math.sin((Math.PI * s) / L) ** 2;
  const bankAt = (s) => bankMax * Math.exp(-(((s - 0.25 * L) / (0.08 * L)) ** 2));
  const wrap = (s) => ((s % L) + L) % L;
  const surfaceAt = (s0, lat) => {
    const s = wrap(s0), a = s / radius;
    const rightX = -Math.cos(a), rightZ = -Math.sin(a);
    const cx = Math.cos(a) * radius, cz = Math.sin(a) * radius;
    const b = bankAt(s);
    const edge = (side) => yc(s) - side * hw * Math.sin(b);
    let y;
    if (Math.abs(lat) <= hw) y = yc(s) - lat * Math.sin(b);
    else {
      const side = Math.sign(lat), he = edge(side);
      y = Math.max(0, he - (Math.abs(lat) - hw) / slopeK);
    }
    return { x: cx + rightX * lat, y, z: cz + rightZ * lat };
  };
  const sampleAt = (s0) => {
    const s = wrap(s0), a = s / radius;
    const tangent = { x: -Math.sin(a), y: 0, z: Math.cos(a) };
    const right = { x: -Math.cos(a), y: 0, z: -Math.sin(a) };
    return {
      s, pos: { x: Math.cos(a) * radius, y: yc(s), z: Math.sin(a) * radius }, tangent, right,
      halfWidth: hw, surface: 'tarmac', slope: 0, bank: bankAt(s), curvature: -1 / radius,
    };
  };
  const samples = [];
  for (let i = 0; i < n; i++) samples.push(sampleAt((i / n) * L));
  const mk = (i, index, isFinish) => ({ ...samples[i], index, isFinish });
  return {
    id: 'stub3d', length: L, samples, sampleAt, surfaceAt, yc, bankAt, radius, hw,
    embankmentSlope: slopeK, maxHeight: hill,
    ramps: [{ sStart: 0.5 * L, sLip: 0.5 * L + 12, height: 1.5 }],
    checkpoints: [mk(Math.floor(n / 4), 0, false), mk(Math.floor(n / 2), 1, false), mk(0, 2, true)],
  };
}

const vtx = (g, i) => [g.getAttribute('position').getX(i), g.getAttribute('position').getY(i), g.getAttribute('position').getZ(i)];
function allAbove0(g, what) {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) assert.ok(p.getY(i) >= -1e-6, `${what} vertex ${i} below ground`);
}

test('3d road: vertices sit on surfaceAt plus the lift along the road up', () => {
  const t = stub3d();
  const g = buildRoadGeometry(t);
  noNaN(g); allAbove0(g, 'road');
  const n = t.samples.length;
  for (const i of [0, 40, 95, 100, 200, 300]) {
    // ribbon quad i: vertices 6i (a: -hw) and 6i+1 (b: +hw)
    for (const [k, lat] of [[6 * i, -t.hw], [6 * i + 1, t.hw]]) {
      const v = vtx(g, k), P = t.surfaceAt(t.samples[i].s, lat);
      const d = Math.hypot(v[0] - P.x, v[1] - P.y, v[2] - P.z);
      assert.ok(Math.abs(d - 0.02) < 1e-5, `lift ${d} at sample ${i}`);
      assert.ok(v[1] - P.y > 0.0195 && v[1] - P.y <= 0.02 + 1e-6);
    }
  }
  assert.ok(n > 300);
  // banked section: the right edge is lower than the left
  const i = Math.round(0.25 * n);
  assert.ok(vtx(g, 6 * i + 1)[1] < vtx(g, 6 * i)[1] - 0.5);
});

test('3d road still faces up on a hill and a bank', () => {
  const g = buildRoadGeometry(stub3d());
  const nrm = g.getAttribute('normal');
  for (let i = 0; i < nrm.count; i++) assert.ok(nrm.getY(i) > 0.7, `normal y ${nrm.getY(i)}`);
});

test('flat track without surfaceAt: no terrain, no ramps, road unchanged', () => {
  const t = stubTrack();
  assert.equal(buildTerrainGeometry(t), null);
  assert.equal(buildRampGeometry(t), null);
  const flat = stub3d({ hill: 0, bankMax: 0 });
  assert.equal(buildTerrainGeometry(flat), null);
});

test('grass banks are continuous with the kerb and reach y = 0 at the foot', () => {
  const t = stub3d();
  const g = buildTerrainGeometry(t);
  assert.ok(g && g.index);
  noNaN(g); allAbove0(g, 'terrain');
  const n = t.samples.length, C = 4;
  for (const [side, off] of [[-1, 0], [1, n * C]]) {
    for (const i of [30, 90, 150, 200, 280]) {
      const s = t.samples[i].s;
      const top = vtx(g, off + i * C), foot = vtx(g, off + i * C + C - 1);
      const K = t.surfaceAt(s, side * (t.hw + KERB_WIDTH));
      assert.ok(Math.hypot(top[0] - K.x, top[1] - K.y, top[2] - K.z) < 1e-3, 'joins the kerb edge');
      const he = t.surfaceAt(s, side * t.hw).y;
      const F = t.surfaceAt(s, side * (t.hw + Math.max(he * 1.5, KERB_WIDTH)));
      assert.ok(Math.abs(foot[1]) < 1e-9, 'foot on the plain');
      assert.ok(Math.hypot(foot[0] - F.x, foot[2] - F.z) < 1e-3, 'foot at edge height * slope');
      // monotone descent across the columns
      let prev = Infinity;
      for (let j = 0; j < C; j++) { const y = vtx(g, off + i * C + j)[1]; assert.ok(y <= prev + 1e-6); prev = y; }
    }
  }
  const nrm = g.getAttribute('normal');
  for (let i = 0; i < nrm.count; i++) assert.ok(nrm.getY(i) >= 0, 'terrain normals do not face down');
  let lit = 0;
  for (let i = 0; i < nrm.count; i++) if (nrm.getY(i) > 0.3 && nrm.getY(i) < 0.95) lit++;
  assert.ok(lit > 100, 'slopes are tilted, not flat');
});

test('terrain never crosses the centre of curvature on a tight inside corner', () => {
  const t = stub3d({ radius: 12, hw: 4, hill: 8 });
  const g = buildTerrainGeometry(t);
  noNaN(g); allAbove0(g, 'terrain');
  const n = t.samples.length, C = 4;
  let maxLat = 0;
  // the right side (centre of curvature at the origin) is the second half
  for (let v = n * C; v < 2 * n * C; v++) {
    const [x, , z] = vtx(g, v);
    const lat = t.radius - Math.hypot(x, z);
    maxLat = Math.max(maxLat, lat);
    assert.ok(lat < t.radius, `column at lateral ${lat} reaches the centre`);
  }
  assert.ok(maxLat <= 0.95 * t.radius + 1e-3);
  assert.ok(maxLat > 0.9 * t.radius, 'the clamp was exercised');
});

test('ramp wedge rises from the road at sStart to height at sLip across the full width', () => {
  const t = stub3d();
  const r = t.ramps[0];
  const g = buildRampGeometry(t);
  noNaN(g); allAbove0(g, 'ramp');
  const sOf = (x, z) => ((Math.atan2(z, x) + 2 * Math.PI) % (2 * Math.PI)) * t.radius;
  const atS = (s0, tol) => {
    const out = [];
    for (let i = 0; i < g.getAttribute('position').count; i++) {
      const [x, y, z] = vtx(g, i);
      if (Math.abs(sOf(x, z) - s0) < tol) out.push([x, y, z]);
    }
    return out;
  };
  const start = atS(r.sStart, 1e-3).filter((v) => v[1] > t.yc(r.sStart) + 0.04);
  assert.ok(start.length > 0);
  for (const v of start) assert.ok(v[1] - t.yc(r.sStart) < 0.06 && v[1] - t.yc(r.sStart) > 0.04, 'starts on the road');
  const lip = atS(r.sLip, 1e-3);
  const top = Math.max(...lip.map((v) => v[1]));
  assert.ok(Math.abs(top - (t.yc(r.sLip) + r.height)) < 0.08, `lip top ${top}`);
  const lats = lip.map(([x, , z]) => t.radius - Math.hypot(x, z));
  assert.ok(Math.abs(Math.min(...lats) + t.hw) < 1e-3 && Math.abs(Math.max(...lats) - t.hw) < 1e-3, 'full road width');
  // lip face is vertical: some lip vertices sit at road height
  assert.ok(lip.some((v) => Math.abs(v[1] - t.yc(r.sLip)) < 0.1));
  // top face is straight: halfway the surface is halfway up
  const mid = atS(r.sStart + 6, 1e-3);
  const midTop = Math.max(...mid.map((v) => v[1]));
  assert.ok(Math.abs(midTop - (t.yc(r.sStart + 6) + r.height / 2)) < 0.1);
});

test('gate banners clear the road and posts stand on the ground', () => {
  const t = stub3d({ hill: 6 });
  for (const cp of t.checkpoints) {
    const g = buildGateGeometry(cp, t);
    noNaN(g); allAbove0(g, 'gate');
    const p = g.getAttribute('position');
    let bannerMin = Infinity, postMin = Infinity;
    for (let i = 0; i < p.count; i++) {
      const lat = (p.getX(i) - cp.pos.x) * cp.right.x + (p.getZ(i) - cp.pos.z) * cp.right.z;
      if (Math.abs(lat) < cp.halfWidth) bannerMin = Math.min(bannerMin, p.getY(i));
      else postMin = Math.min(postMin, p.getY(i));
    }
    assert.ok(bannerMin - cp.pos.y >= 6, `banner ${bannerMin - cp.pos.y} m above the road`);
    const ground = Math.min(t.surfaceAt(cp.s, -(cp.halfWidth + 1)).y, t.surfaceAt(cp.s, cp.halfWidth + 1).y);
    assert.ok(Math.abs(postMin - ground) < 1e-6, 'post base on the ground');
  }
});

test('scenery stays off the road, kerbs and grass banks on a hill', () => {
  const t = stub3d({ hill: 6 });
  const a = buildSceneryLayout(t);
  assert.deepEqual(a, buildSceneryLayout(t));
  assert.ok(a.trees.length > 30 && a.posts.length > 0);
  for (const item of [...a.trees, ...a.posts]) {
    for (const s of t.samples) {
      const bank = Math.max(t.surfaceAt(s.s, -s.halfWidth).y, t.surfaceAt(s.s, s.halfWidth).y) * t.embankmentSlope;
      const d = Math.hypot(item.x - s.pos.x, item.z - s.pos.z);
      assert.ok(d >= s.halfWidth + bank + 6, `item ${d - s.halfWidth - bank} m from the bank`);
    }
  }
});

test('shadow stays on the ground while the car is higher, shrinks and fades', () => {
  const blob = createBlob();
  const base = blob.material.opacity;
  const pose = { x: 3, y: 9, z: -4, yaw: 0.5, pitch: 0.2, roll: -0.1 };
  placeBlob(blob, pose, false, 4, base);
  assert.ok(Math.abs(blob.root.position.y - 4.07) < 1e-9, 'at groundY');
  assert.equal(blob.root.rotation.x, 0);
  assert.equal(blob.root.rotation.z, 0);
  const small = blob.root.scale.x, faint = blob.material.opacity;
  assert.ok(small < 1 && faint < base);
  placeBlob(blob, { ...pose, y: 4 + BLOB_FADE_HEIGHT * 2 }, false, 4, base);
  assert.equal(blob.root.visible, false);
  placeBlob(blob, { ...pose, y: 4.5 }, false, 4, base);
  assert.ok(blob.root.scale.x > small && blob.material.opacity > faint);
  placeBlob(blob, { ...pose, y: 4 }, true, 4, base);
  assert.equal(blob.root.scale.x, 1);
  assert.equal(blob.material.opacity, base);
  assert.ok(Math.abs(blob.root.rotation.x - 0.2) < 1e-9 && Math.abs(blob.root.rotation.z + 0.1) < 1e-9, 'tilts while grounded');
  assert.ok(blob.root.visible);
});

test('chase camera on flat ground is exactly the milestone 2 framing', () => {
  const yaw = 0.7;
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 1500);
  const chase = createChaseCamera(cam);
  const pose = { x: 5, y: 0, z: 5, yaw, pitch: 0, roll: 0 };
  chase.reset(pose);
  for (let i = 0; i < 200; i++) chase.update(pose, 0, 1 / 60);
  const fx = Math.sin(chase.yaw), fz = Math.cos(chase.yaw);
  assert.equal(cam.position.y, 3.3);
  assert.ok(Math.abs(cam.position.x - (5 - fx * 8.5)) < 1e-12 && Math.abs(cam.position.z - (5 - fz * 8.5)) < 1e-12);
  const ref = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 1500);
  ref.position.copy(cam.position);
  ref.lookAt(5 + fx * 8, 1.0, 5 + fz * 8);
  assert.ok(cam.quaternion.angleTo(ref.quaternion) < 1e-12);
});

test('chase camera follows a climb, stays above the ground, and lags a jump', () => {
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 1500);
  const chase = createChaseCamera(cam);
  const dt = 1 / 60, grade = 0.12, v = 25;
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: -Math.atan(grade), roll: 0 };
  chase.reset(pose);
  const y0 = cam.position.y;
  let minAbove = Infinity;
  for (let i = 0; i < 300; i++) {
    pose.z += v * dt; pose.y += v * dt * grade;
    chase.update(pose, v, dt);
    const groundBehind = Math.max(0, pose.y - grade * 8.5);
    minAbove = Math.min(minAbove, cam.position.y - groundBehind, cam.position.y - 1);
    assert.ok(Number.isFinite(cam.position.y));
  }
  assert.ok(cam.position.y > y0 + 10, 'camera rose with the car');
  assert.ok(pose.y - cam.position.y < 3.3 + 1.5, 'and did not fall far behind');
  assert.ok(minAbove > 0, `camera above ground and 1 m (${minAbove})`);

  // a jump: the car rises 3 m and drops back, the camera follows loosely
  const jump = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  chase.reset(jump);
  const ndcY = () => { cam.updateMatrixWorld(true); return new THREE.Vector3(0, jump.y + 0.6, 0).project(cam).y; };
  const before = ndcY(), camBefore = cam.position.y;
  let apexNdc = -Infinity, apexCam = 0;
  for (let i = 0; i < 60; i++) {
    const t = i / 60;
    jump.y = Math.max(0, 3 * 4 * t * (1 - t)); // 3 m apex at 0.5 s
    chase.update(jump, 30, dt, 0, true);
    if (ndcY() > apexNdc) { apexNdc = ndcY(); apexCam = cam.position.y; }
    assert.ok(cam.position.y >= 1);
  }
  assert.ok(apexNdc > before + 0.05, 'the car visibly rises in the frame');
  assert.ok(apexCam - camBefore < 3 * 0.6, 'the camera follows less than the car');
  jump.y = 0;
  for (let i = 0; i < 300; i++) chase.update(jump, 30, dt, 0, false);
  assert.ok(Math.abs(cam.position.y - 3.3) < 0.01, 'settles back after the landing');
});

// ───────────────────────────── stunt mode ─────────────────────────────

import { buildWedgeGeometry, buildBoxGeometry, buildCylinderGeometry, buildBlockMeshes } from '../src/render/blocks.js';
import { createWorldScene, buildWorldScenery, CLEAR_MARGIN } from '../src/render/worldScene.js';
import { createContentSlot } from '../src/render/contentSlot.js';

function eulerQuat(x, y, z) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
  return [q.x, q.y, q.z, q.w];
}

function boundsOf(blocks) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const b of blocks) for (let i = 0; i < 3; i++) {
    const r = Math.max(b.size[0], b.size[1], b.size[2]);
    min[i] = Math.min(min[i], b.pos[i] - r); max[i] = Math.max(max[i], b.pos[i] + r);
  }
  return { min, max };
}

function stubWorld(extraBoxes = 0) {
  const blocks = [
    { shape: 'box', pos: [0, 1, 0], quat: [0, 0, 0, 1], size: [4, 2, 6], color: 0xff0000 },
    { shape: 'box', pos: [10, 0.5, 3], quat: eulerQuat(0, 0.7, 0), size: [2, 1, 2], color: 0x00ff00 },
    { shape: 'ramp', pos: [-8, 1, 5], quat: eulerQuat(0.1, 1.2, 0), size: [5, 2, 8], color: 0x0000ff },
    { shape: 'cylinder', pos: [3, 2, -9], quat: [0, 0, 0, 1], size: [3, 4, 3], color: 0xffaa00 },
  ];
  for (let i = 0; i < extraBoxes; i++) {
    blocks.push({
      shape: 'box', pos: [(i % 71) * 3 - 100, 0.5 + (i % 3), Math.floor(i / 71) * 3 - 100],
      quat: [0, 0, 0, 1], size: [2, 1 + (i % 3), 2], color: 0x808080 + (i % 200),
    });
  }
  // The contract's Block and StuntWorld use Vec3 objects for pos, size and
  // bounds (only quat is an array). The literals above are arrays for brevity.
  const v3 = (a) => ({ x: a[0], y: a[1], z: a[2] });
  const bb = boundsOf(blocks);
  blocks.forEach((b, index) => { b.index = index; b.pos = v3(b.pos); b.size = v3(b.size); });
  return {
    id: 'stub', name: 'Stub', blocks, spawn: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 },
    bounds: { min: v3(bb.min), max: v3(bb.max) },
  };
}

test('wedge: slope plane, vertical +z face, bottom, outward normals', () => {
  const g = buildWedgeGeometry();
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  assert.equal(p.count % 3, 0);
  assert.equal(p.count / 3, 8, 'slope 2 + back 2 + bottom 2 + two sides');
  let vertical = 0, slope = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    assert.ok(Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5 && Math.abs(z) <= 0.5 + 1e-6);
    assert.ok(y <= z + 1e-6, 'no vertex above the slope plane y = z');
    if (Math.abs(z - 0.5) < 1e-6 && n.getZ(i) > 0.99) { vertical++; assert.ok(y >= -0.5 && y <= 0.5); }
    if (Math.abs(n.getY(i) - Math.SQRT1_2) < 1e-6) { slope++; assert.ok(Math.abs(y - z) < 1e-6); }
  }
  assert.equal(vertical, 6, 'vertical face at z = +0.5');
  assert.equal(slope, 6);
  // each triangle: geometric winding normal equals the stored normal, and points away from the centre
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), cen = new THREE.Vector3();
  for (let t = 0; t < p.count; t += 3) {
    a.fromBufferAttribute(p, t); b.fromBufferAttribute(p, t + 1); c.fromBufferAttribute(p, t + 2);
    const face = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    for (let k = 0; k < 3; k++) {
      const sn = new THREE.Vector3().fromBufferAttribute(n, t + k);
      assert.ok(face.dot(sn) > 0.999, 'winding agrees with the normal');
    }
    cen.copy(a).add(b).add(c).divideScalar(3).sub(new THREE.Vector3(0, -1 / 6, 1 / 6)); // from the solid's centroid
    assert.ok(face.dot(cen) > 0, 'normal points outward');
  }
});

test('box and cylinder geometry: flat, outward, toned by face', () => {
  for (const g of [buildBoxGeometry(), buildCylinderGeometry()]) {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), c = g.getAttribute('color');
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
    for (let t = 0; t < p.count; t += 3) {
      a.fromBufferAttribute(p, t); b.fromBufferAttribute(p, t + 1); d.fromBufferAttribute(p, t + 2);
      const area = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a));
      if (area.lengthSq() < 1e-12) continue; // degenerate pole triangles
      const face = area.normalize();
      const centre = a.add(b).add(d).divideScalar(3);
      assert.ok(face.dot(centre) > -1e-9, 'outward');
      assert.ok(face.dot(new THREE.Vector3().fromBufferAttribute(n, t)) > 0.999);
    }
    for (let i = 0; i < p.count; i++) {
      const ny = n.getY(i);
      if (ny > 0.9) assert.ok(c.getX(i) > 0.99, 'top faces lightest');
      if (ny < -0.9) assert.ok(c.getX(i) < 0.7, 'bottom faces darkest');
    }
  }
});

test('instance counts, matrices and colours reproduce the blocks', () => {
  const w = stubWorld();
  const { meshes } = buildBlockMeshes(w.blocks);
  const by = Object.fromEntries(meshes.map((m) => [m.name, m]));
  assert.equal(by['blocks-box'].count, 2);
  assert.equal(by['blocks-ramp'].count, 1);
  assert.equal(by['blocks-cylinder'].count, 1);
  assert.equal(meshes.length, 3);

  const shapeLists = { box: [], ramp: [], cylinder: [] };
  w.blocks.forEach((b) => shapeLists[b.shape].push(b));
  const m = new THREE.Matrix4(), pos = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const col = new THREE.Color();
  for (const shape of Object.keys(shapeLists)) {
    const mesh = by['blocks-' + shape];
    shapeLists[shape].forEach((b, i) => {
      mesh.getMatrixAt(i, m);
      m.decompose(pos, q, s);
      const wantPos = [b.pos.x, b.pos.y, b.pos.z];
      for (let k = 0; k < 3; k++) assert.ok(Math.abs(pos.getComponent(k) - wantPos[k]) < 1e-5, 'position matches');
      const same = Math.abs(q.x * b.quat[0] + q.y * b.quat[1] + q.z * b.quat[2] + q.w * b.quat[3]);
      assert.ok(same > 1 - 1e-6, 'rotation matches');
      const want = shape === 'cylinder' ? [b.size.x, b.size.y, b.size.x] : [b.size.x, b.size.y, b.size.z];
      for (let k = 0; k < 3; k++) assert.ok(Math.abs(s.getComponent(k) - want[k]) < 1e-5, 'scale matches');
      mesh.getColorAt(i, col);
      assert.equal(col.getHex(), b.color);
    });
  }
});

test('5,000 boxes are one instanced mesh and build fast', () => {
  const w = stubWorld(5000);
  const boxes = w.blocks.filter((b) => b.shape === 'box').length;
  buildBlockMeshes(w.blocks); // warm up
  const t0 = performance.now();
  const r = buildBlockMeshes(w.blocks);
  const dt = performance.now() - t0;
  console.log(`5,000-box build: ${dt.toFixed(2)} ms (${w.blocks.length} blocks)`);
  const boxMeshes = r.meshes.filter((m) => m.name === 'blocks-box');
  assert.equal(boxMeshes.length, 1);
  assert.equal(boxMeshes[0].count, boxes);
  assert.ok(dt < 100, `took ${dt} ms`);
  const t1 = performance.now();
  const full = createWorldScene(w);
  console.log(`full world scene (5,000 boxes + scenery): ${(performance.now() - t1).toFixed(2)} ms`);
  full.dispose();
});

test('no scenery inside the world bounds expanded by 20 m', () => {
  for (const w of [stubWorld(), stubWorld(5000)]) {
    const { min, max } = w.bounds;
    const inside = (x, z) => x > min.x - CLEAR_MARGIN && x < max.x + CLEAR_MARGIN &&
      z > min.z - CLEAR_MARGIN && z < max.z + CLEAR_MARGIN;
    const trees = buildWorldScenery(w.bounds);
    assert.ok(trees.length >= 40, 'a ring of trees exists');
    for (const t of trees) assert.ok(!inside(t.x, t.z), 'tree outside expanded bounds');
    const scene = createWorldScene(w);
    const m = new THREE.Matrix4(), pos = new THREE.Vector3();
    for (const mesh of scene.group.children) {
      if (!mesh.name.startsWith('scenery')) continue;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m); pos.setFromMatrixPosition(m);
        assert.ok(!inside(pos.x, pos.z), 'instance outside expanded bounds');
      }
    }
    scene.dispose();
  }
});

function spyDisposals(root) {
  const log = new Set();
  root.traverse((o) => {
    if (o.geometry) { const f = o.geometry.dispose.bind(o.geometry); o.geometry.dispose = () => { log.add(o.geometry); f(); }; }
    if (o.material) {
      for (const mt of [].concat(o.material)) { const f = mt.dispose.bind(mt); mt.dispose = () => { log.add(mt); f(); }; }
    }
    if (o.isInstancedMesh) { const f = o.dispose.bind(o); o.dispose = () => { log.add(o); f(); }; }
  });
  return log;
}

test('setWorld after setTrack and setTrack after setWorld leave only the new content, disposing the old', () => {
  const scene = new THREE.Scene();
  const slot = createContentSlot(scene);
  slot.setTrack(stubTrack());
  const trackGroup = scene.children[0];
  assert.equal(scene.children.length, 1);
  const trackLog = spyDisposals(trackGroup);
  const trackThings = new Set();
  trackGroup.traverse((o) => { if (o.geometry) trackThings.add(o.geometry); if (o.isInstancedMesh) trackThings.add(o); });

  slot.setWorld(stubWorld());
  assert.equal(scene.children.length, 1);
  assert.notEqual(scene.children[0], trackGroup);
  assert.equal(scene.children[0].name, 'stunt-world');
  for (const t of trackThings) assert.ok(trackLog.has(t), 'track geometry / instanced mesh disposed');

  const worldGroup = scene.children[0];
  const worldLog = spyDisposals(worldGroup);
  const worldThings = new Set();
  worldGroup.traverse((o) => { if (o.geometry) worldThings.add(o.geometry); if (o.material) worldThings.add(o.material); if (o.isInstancedMesh) worldThings.add(o); });
  slot.setWorld(stubWorld(10)); // world replaced by world
  assert.equal(scene.children.length, 1);
  for (const t of worldThings) assert.ok(worldLog.has(t), 'world resource disposed');

  const w2 = scene.children[0];
  const log2 = spyDisposals(w2);
  slot.setTrack(stubTrack());
  assert.equal(scene.children.length, 1);
  assert.notEqual(scene.children[0].name, 'stunt-world');
  assert.ok(log2.size >= 5, 'second world disposed');
  slot.setHighlight(-1); // nothing to highlight, must not throw
  slot.setHighlight(0);
});

test('stunt camera: sits behind cameraYaw, not car.yaw; undefined behaves as before', () => {
  const run = (cameraYaw) => {
    const cam = new THREE.PerspectiveCamera(60, 1.6, 0.3, 1500);
    const chase = createChaseCamera(cam);
    const pose = { x: 5, y: 3, z: -4, yaw: 0, pitch: 0, roll: 0 };
    chase.reset(pose);
    for (let i = 0; i < 400; i++) chase.update(pose, 20, 1 / 60, 0, false, cameraYaw);
    return { cam, chase, pose };
  };
  const { cam, pose } = run(Math.PI / 2);
  // behind +x travel means camera x < car x
  assert.ok(cam.position.x < pose.x - 7, 'behind the camera yaw');
  assert.ok(Math.abs(cam.position.z - pose.z) < 0.5, 'not behind car.yaw');
  assert.ok(Math.abs(cam.position.y - (3 + 3.3)) < 0.1, 'height follows the car y');
  const a = run(undefined), b = run(undefined);
  assert.ok(a.cam.position.distanceTo(b.cam.position) === 0);
  assert.ok(a.cam.position.z < a.pose.z - 7, 'undefined: behind car.yaw = 0');
});

test('stunt camera ignores car pitch when airborne or steeply pitched, uses it otherwise', () => {
  const look = (pitch, airborne, cameraYaw) => {
    const cam = new THREE.PerspectiveCamera(60, 1.6, 0.3, 1500);
    const chase = createChaseCamera(cam);
    const pose = { x: 0, y: 5, z: 0, yaw: 0, pitch, roll: 0 };
    chase.reset({ ...pose, pitch: 0 });
    for (let i = 0; i < 600; i++) chase.update(pose, 10, 1 / 60, 0, airborne, cameraYaw);
    return cam.getWorldDirection(new THREE.Vector3()).y;
  };
  const level = look(0, false, 0);
  assert.ok(Math.abs(look(1.2, false, 0) - level) < 1e-3, 'steep pitch ignored');
  assert.ok(Math.abs(look(0.3, true, 0) - level) < 1e-3, 'airborne ignored');
  assert.ok(look(0.3, false, 0) < level - 0.01, 'gentle pitch on the ground still followed');
  assert.ok(look(1.2, true, undefined) < level - 0.01, 'race mode still follows pitch');
});

// ───────────────────────────── finish marker ─────────────────────────────

function finishWorld(finish) {
  const w = stubWorld();
  w.finish = finish;
  return w;
}
const q4 = (x, y, z) => eulerQuat(x, y, z);
const FIN = () => ({ pos: { x: 20, y: 3, z: -15 }, quat: [0, 0, 0, 1], size: { x: 8, y: 4, z: 6 } });
const marker = (sc) => sc.group.getObjectByName('finish-marker');

test('finish marker: box matches position, rotation and size; translucent, no depth write', () => {
  const plain = createWorldScene(stubWorld());
  const base = (function count(o) { let n = 0; o.traverse(() => n++); return n; })(plain.group);
  plain.dispose();
  const f = { pos: { x: 20, y: 3, z: -15 }, quat: q4(0.1, 0.9, 0.2), size: { x: 8, y: 4, z: 6 } };
  const sc = createWorldScene(finishWorld(f));
  let n = 0; sc.group.traverse(() => n++);
  assert.ok(n > base, 'scene gained the marker');
  const mk = marker(sc);
  assert.ok(mk);
  const box = mk.getObjectByName('finish-box');
  box.updateMatrix();
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  box.matrix.decompose(p, q, s);
  assert.ok(p.distanceTo(new THREE.Vector3(20, 3, -15)) < 1e-5);
  assert.ok(s.distanceTo(new THREE.Vector3(8, 4, 6)) < 1e-5);
  assert.ok(Math.abs(q.x * f.quat[0] + q.y * f.quat[1] + q.z * f.quat[2] + q.w * f.quat[3]) > 1 - 1e-6, 'rotated finish gives rotated marker');
  assert.ok(Math.abs(q.w) < 0.999, 'actually rotated');
  let mats = 0;
  mk.traverse((o) => {
    if (!o.material) return;
    mats++;
    assert.equal(o.material.transparent, true);
    assert.equal(o.material.depthWrite, false);
  });
  assert.ok(mats >= 3);
  assert.ok(box.material.opacity > 0.1 && box.material.opacity < 0.3);
  assert.equal(box.material.side, THREE.DoubleSide);
  assert.ok(mk.getObjectByName('finish-edges').isLineSegments);
  const band = mk.getObjectByName('finish-band');
  assert.ok(band.geometry.getAttribute('color').count > 0, 'chequered band');
  sc.dispose();
});

test('finish marker: beam stands above the box centre and is at least 50 m tall', () => {
  const f = { pos: { x: 20, y: 3, z: -15 }, quat: q4(0.3, 0.5, 0.1), size: { x: 8, y: 4, z: 6 } };
  const sc = createWorldScene(finishWorld(f));
  const beam = marker(sc).getObjectByName('finish-beam');
  beam.geometry.computeBoundingBox();
  const bb = beam.geometry.boundingBox.clone().applyMatrix4((beam.updateMatrix(), beam.matrix));
  assert.ok(bb.max.y - bb.min.y >= 50);
  assert.ok(bb.min.y >= 3 - 1e-6, 'beam starts at or above the box centre');
  assert.ok(bb.max.y >= 3 + 50);
  const c = bb.getCenter(new THREE.Vector3());
  assert.ok(Math.abs(c.x - 20) < 1e-5 && Math.abs(c.z + 15) < 1e-5, 'over the box centre');
  sc.dispose();
});

test('finish null or absent: no marker objects', () => {
  for (const w of [finishWorld(null), stubWorld()]) {
    const sc = createWorldScene(w);
    let found = false;
    sc.group.traverse((o) => { if (o.name.startsWith('finish')) found = true; });
    assert.equal(found, false);
    assert.doesNotThrow(() => sc.tick(0.016));
    sc.dispose();
  }
});

test('finish marker: replacing the world disposes its geometries and materials', () => {
  const scene = new THREE.Scene();
  const slot = createContentSlot(scene);
  slot.setWorld(finishWorld(FIN()));
  const mk = marker(slot.current);
  const log = spyDisposals(mk);
  const things = new Set();
  mk.traverse((o) => { if (o.geometry) things.add(o.geometry); if (o.material) things.add(o.material); });
  assert.ok(things.size >= 8);
  slot.setWorld(stubWorld());
  for (const t of things) assert.ok(log.has(t), 'marker resource disposed');
});

test('finish marker: tick pulses the box opacity, never NaN, and survives bad dt', () => {
  const sc = createWorldScene(finishWorld(FIN()));
  const mat = marker(sc).getObjectByName('finish-box').material;
  const seen = new Set([mat.opacity]);
  for (let i = 0; i < 200; i++) {
    sc.tick(0.016);
    assert.ok(Number.isFinite(mat.opacity) && mat.opacity > 0 && mat.opacity < 0.5);
    seen.add(mat.opacity);
  }
  assert.ok(seen.size > 20, 'opacity changes over time');
  const before = mat.opacity;
  sc.tick(NaN); sc.tick(undefined); sc.tick(-1);
  assert.equal(mat.opacity, before);
  sc.tick(0.016);
  assert.ok(Number.isFinite(mat.opacity));
  sc.dispose();
});

// ───────────────────────────── stunt view: boom, vertical speed, distance, shadow ─────────────────────────────

import {
  BOOM_TAU_IN, FALL_RAISE,
} from '../src/render/chaseCamera.js';
import { createGround } from '../src/render/ground.js';
import {
  applyViewDistance, viewDistances, RACE_FOG_NEAR, RACE_FOG_FAR, RACE_CAMERA_FAR,
} from '../src/render/viewDistance.js';
import { BLOB_FADE_HEIGHT_STUNT } from '../src/render/carMesh.js';

const SDT = 1 / 60;
function stuntRig(y = 100) {
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 1500);
  const chase = createChaseCamera(cam);
  const pose = { x: 0, y, z: 0, yaw: 0, pitch: 0, roll: 0 };
  chase.reset(pose);
  const step = (n, { boom = 1, airborne = false, vy = 0 } = {}) => {
    for (let i = 0; i < n; i++) {
      pose.y += vy * SDT;
      chase.update(pose, 10, SDT, 0, airborne, 0, boom);
    }
  };
  const off = () => Math.hypot(cam.position.x - pose.x, cam.position.y - pose.y, cam.position.z - pose.z);
  const dirY = () => cam.getWorldDirection(new THREE.Vector3()).y;
  return { cam, chase, pose, step, off, dirY };
}

test('stunt camera boom: settles at the fraction, pulls in fast, eases out slowly', () => {
  const r = stuntRig();
  r.step(120);
  const full = r.off();
  assert.ok(Math.abs(full - Math.hypot(8.5, 3.3)) < 1e-6);
  r.step(6, { boom: 0.4 }); // 0.1 s
  assert.ok(r.off() < full * 0.4 + (full * 0.6) * 0.08, `pulled in within 0.1 s: ${r.off() / full}`);
  r.step(120, { boom: 0.4 });
  assert.ok(Math.abs(r.off() / full - 0.4) < 0.005, `settled at ${r.off() / full}`);
  // same line: distance behind and height above both scale
  assert.ok(Math.abs(r.cam.position.z + 8.5 * 0.4) < 0.05 && Math.abs(r.cam.position.y - r.pose.y - 3.3 * 0.4) < 0.05);
  r.step(6, { boom: 1 }); // 0.1 s later: still mostly in
  assert.ok(r.off() / full < 0.7, `eases out slowly: ${r.off() / full}`);
  r.step(30, { boom: 1 }); // 0.6 s total
  assert.ok(r.off() / full > 0.9, `back out by about 0.6 s: ${r.off() / full}`);
  r.step(120, { boom: 1 });
  assert.ok(Math.abs(r.off() / full - 1) < 1e-3);
  assert.ok(BOOM_TAU_IN < 0.05);
});

test('stunt camera: a fall lifts it and tilts down, a climb lowers it and tilts up, wiggles do nothing', () => {
  const level = stuntRig(); level.step(240);
  const lvlRel = level.cam.position.y - level.pose.y, lvlDir = level.dirY();
  const fall = stuntRig(500); fall.step(240, { vy: -25, airborne: true });
  assert.ok(fall.cam.position.y - fall.pose.y > lvlRel + FALL_RAISE * 0.8, 'higher over the car');
  assert.ok(fall.dirY() < lvlDir - 0.4, `steeper down: ${fall.dirY()} vs ${lvlDir}`);
  // the car is still in view while looking down past it
  fall.cam.updateMatrixWorld(true);
  const carNdc = new THREE.Vector3(fall.pose.x, fall.pose.y, fall.pose.z).project(fall.cam);
  assert.ok(Math.abs(carNdc.y) < 0.6 && Math.abs(carNdc.x) < 0.2, JSON.stringify(carNdc));
  const climb = stuntRig(100); climb.step(240, { vy: 25, airborne: true });
  assert.ok(climb.cam.position.y - climb.pose.y < lvlRel - 0.3, 'lower under the car');
  assert.ok(climb.dirY() > lvlDir + 0.05, 'tilted up');
  // small vertical wiggles of a few cm per frame
  const w = stuntRig(); w.step(60);
  let ymin = Infinity, ymax = -Infinity;
  for (let i = 0; i < 300; i++) {
    w.pose.y += (i % 2 ? -1 : 1) * 0.04;
    w.chase.update(w.pose, 10, SDT, 0, false, 0, 1);
    const rel = w.cam.position.y - w.pose.y;
    ymin = Math.min(ymin, rel); ymax = Math.max(ymax, rel);
  }
  assert.ok(ymax - ymin < 0.2 && Math.abs(w.dirY() - lvlDir) < 0.01, `wiggle range ${ymax - ymin}`);
  // saturation: 40 m/s is no stronger than 20 m/s
  const f20 = stuntRig(900); f20.step(300, { vy: -20, airborne: true });
  const f40 = stuntRig(900); f40.step(300, { vy: -40, airborne: true });
  assert.ok(Math.abs(f20.dirY() - f40.dirY()) < 0.02);
});

test('stunt camera never rolls or takes tumbling pitch; the horizon stays level', () => {
  const r = stuntRig(); r.step(200);
  const base = r.dirY();
  r.pose.roll = 2.5; r.pose.pitch = 1.4;
  r.step(200, { airborne: true });
  r.cam.updateMatrixWorld(true);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(r.cam.quaternion);
  assert.ok(Math.abs(right.y) < 1e-9, 'camera right axis is horizontal');
  assert.ok(Math.abs(r.dirY() - base) < 1e-3, 'no pitch from the car');
});

test('stunt camera floor, and reset clears the boom and vertical-speed state', () => {
  const r = stuntRig(1.5);
  for (let i = 0; i < 300; i++) { r.step(1, { boom: 0.1 }); assert.ok(r.cam.position.y >= 1 - 1e-9); }
  const r2 = stuntRig(300);
  r2.step(240, { vy: -25, airborne: true });
  r2.step(60, { boom: 0.3, vy: -25, airborne: true });
  const p = { x: 0, y: 100, z: 0, yaw: 0, pitch: 0, roll: 0 };
  r2.chase.reset(p);
  const ref = stuntRig(100);
  assert.ok(r2.cam.position.distanceTo(ref.cam.position) < 1e-9, 'snaps to the rest pose');
  r2.pose.y = 100;
  for (let i = 0; i < 5; i++) r2.chase.update(p, 10, SDT, 0, false, 0, 1);
  for (let i = 0; i < 5; i++) ref.chase.update(p, 10, SDT, 0, false, 0, 1);
  assert.ok(r2.cam.position.distanceTo(ref.cam.position) < 1e-9, 'no leftover boom or tilt');
});

test('race camera ignores boom and vertical speed', () => {
  const cam = new THREE.PerspectiveCamera(60, 1.6, 0.3, 1500);
  const chase = createChaseCamera(cam);
  const pose = { x: 0, y: 50, z: 0, yaw: 0, pitch: 0, roll: 0 };
  chase.reset(pose);
  for (let i = 0; i < 200; i++) { pose.y -= 25 * SDT; chase.update(pose, 10, SDT, 0, true, undefined, 0.2); }
  assert.ok(Math.abs(cam.position.z + 8.5) < 1e-9);
});

function bigWorld() {
  const w = stubWorld();
  w.bounds = { min: { x: -200, y: 0, z: -200 }, max: { x: 200, y: 150, z: 200 } };
  return w;
}

test('view distance follows the world size and is restored for tracks', () => {
  const fog = new THREE.Fog(0x8ec9f0, RACE_FOG_NEAR, RACE_FOG_FAR);
  const cam = new THREE.PerspectiveCamera(60, 1.6, 0.3, RACE_CAMERA_FAR);
  const ground = createGround(null);
  const base = ground.reach;
  applyViewDistance(null, fog, cam, ground);
  assert.deepEqual([fog.near, fog.far, cam.far, ground.reach], [250, 900, 1500, base]);
  applyViewDistance(bigWorld(), fog, cam, ground); // R = 400
  assert.equal(fog.near, 600);
  assert.equal(fog.far, 2000);
  assert.equal(cam.far, 2400);
  assert.ok(ground.reach > fog.far + 32, `ground reaches ${ground.reach}`);
  assert.equal(cam.projectionMatrix.elements[10], new THREE.PerspectiveCamera(60, 1.6, 0.3, 2400).projectionMatrix.elements[10]);
  ground.follow(1000, -1000);
  assert.equal(ground.mesh.position.x % 32, 0);
  // a height-dominated world
  const tall = bigWorld(); tall.bounds.max.y = 700; tall.bounds.min.x = -50; tall.bounds.max.x = 50;
  assert.equal(viewDistances(tall).fogFar, 3500);
  // a small world never goes below the floor of R = 300
  const small = viewDistances(stubWorld());
  assert.deepEqual([small.fogNear, small.fogFar, small.far], [450, 1500, 1800]);
  applyViewDistance(null, fog, cam, ground);
  assert.deepEqual([fog.near, fog.far, cam.far, ground.reach], [250, 900, 1500, base]);
  assert.equal(ground.mesh.scale.x, 1);
});

test('content slot reports whether a track or a world is current', () => {
  const slot = createContentSlot(new THREE.Scene());
  assert.equal(slot.kind, null);
  slot.setWorld(stubWorld()); assert.equal(slot.kind, 'world');
  slot.setTrack(stubTrack()); assert.equal(slot.kind, 'track');
});

test('stunt shadow lies on a tilted surface, lifted along the normal, visible at 30 m, gone at 60 m', () => {
  const blob = createBlob();
  const base = blob.material.opacity;
  const n = new THREE.Vector3(0.3, 0.9, -0.2).normalize();
  const normal = { x: n.x, y: n.y, z: n.z };
  const pose = { x: 3, y: 10, z: -4, yaw: 0.9, pitch: 1.2, roll: 2 };
  placeBlob(blob, pose, true, 10, base, normal, true);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(blob.root.quaternion);
  assert.ok(up.distanceTo(n) < 1e-9, 'plane normal matches');
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(blob.root.quaternion);
  const flat = new THREE.Vector3(Math.sin(0.9), 0, Math.cos(0.9));
  assert.ok(Math.abs(fwd.dot(n)) < 1e-9 && fwd.dot(flat) > 0.95, 'heading follows the car on the surface');
  const lift = new THREE.Vector3(3, 10, -4).add(n.clone().multiplyScalar(0.02));
  assert.ok(blob.root.position.distanceTo(lift) < 1e-9, '2 cm along the normal');
  assert.equal(blob.root.scale.x, 1);
  assert.equal(blob.material.opacity, base);
  // default normal is straight up
  placeBlob(blob, pose, true, 10, base, null, true);
  assert.ok(Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(blob.root.quaternion).y - 1) < 1e-9);
  // fade over height
  placeBlob(blob, { ...pose, y: 40 }, false, 10, base, null, true);
  assert.ok(blob.root.visible && blob.material.opacity > 0.05 && blob.material.opacity < 0.4 * base, `30 m: ${blob.material.opacity}`);
  assert.ok(blob.root.scale.x < 1 && blob.root.scale.x > 0.45);
  placeBlob(blob, { ...pose, y: 10 + BLOB_FADE_HEIGHT_STUNT }, false, 10, base, null, true);
  assert.equal(blob.root.visible, false);
  // race mode unchanged: gone by 6 m
  placeBlob(blob, { ...pose, y: 10 + BLOB_FADE_HEIGHT }, false, 10, base);
  assert.equal(blob.root.visible, false);
  placeBlob(blob, { ...pose, y: 40 }, false, 10, base);
  assert.equal(blob.root.visible, false);
  assert.equal(BLOB_FADE_HEIGHT, 6);
});

// ───────────────────────────── launch pad markers ─────────────────────────────

function padWorld() {
  const w = stubWorld();
  const v3 = (a) => ({ x: a[0], y: a[1], z: a[2] });
  const mk = (pos, size, quat, launch, shape = 'box') => {
    const b = { shape, pos: v3(pos), size: v3(size), quat, color: 0x3060c0, index: w.blocks.length };
    if (launch) b.launch = v3(launch);
    w.blocks.push(b);
    return b;
  };
  w.pads = [
    mk([40, 1, 0], [6, 2, 4], [0, 0, 0, 1], [10, 5, 0]),                       // flat
    mk([40, 1, 20], [5, 1, 3], eulerQuat(0.4, 0.9, 0.3), [3, 8, -4]),          // rotated
    mk([40, 1, 40], [4, 2, 4], [0, 0, 0, 1], [0, 12, 0]),                      // straight out of the face
    mk([40, 1, 60], [4, 2, 4], [0, 0, 0, 1], [100, 60, 0]),                    // very fast: guide capped
  ];
  mk([60, 1, 0], [4, 2, 4], [0, 0, 0, 1], null);                              // ordinary extra block
  return w;
}
const padMarkers = (sc) => sc.group.getObjectByName('launch-markers').children;
const worldVerts = (mesh) => {
  mesh.updateWorldMatrix(true, false);
  const p = mesh.geometry.getAttribute('position');
  const out = [];
  for (let i = 0; i < p.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld));
  return out;
};
const padFrame = (b) => {
  const q = new THREE.Quaternion(...b.quat);
  const n = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const c = new THREE.Vector3(b.pos.x, b.pos.y, b.pos.z).addScaledVector(n, b.size.y / 2);
  return { q, n, c };
};

test('launch pads: one marker per launch block, none for ordinary blocks or worlds without pads', () => {
  const w = padWorld();
  const sc = createWorldScene(w);
  assert.equal(padMarkers(sc).length, 4);
  sc.dispose();
  const plain = createWorldScene(stubWorld());
  assert.equal(plain.group.getObjectByName('launch-markers'), undefined);
  let found = false;
  plain.group.traverse((o) => { if (o.name.startsWith('launch')) found = true; });
  assert.equal(found, false);
  assert.doesNotThrow(() => plain.tick(0.016));
  plain.dispose();
});

test('launch pad arrow lies on the top face, inside the footprint, pointing along the projected launch', () => {
  const w = padWorld();
  const sc = createWorldScene(w);
  sc.group.updateMatrixWorld(true);
  for (const idx of [0, 1]) {
    const b = w.pads[idx];
    const marker = padMarkers(sc)[idx];
    const { q, n, c } = padFrame(b);
    const inv = q.clone().invert();
    const verts = [];
    marker.traverse((o) => { if (o.name === 'launch-chevron' || o.name === 'launch-outline') verts.push(...worldVerts(o)); });
    assert.ok(verts.length >= 36);
    for (const v of verts) {
      const d = v.clone().sub(c).dot(n);
      assert.ok(d > 0.005 && d < 0.06, `on the outside of the face, got ${d}`);
      const l = v.clone().sub(new THREE.Vector3(b.pos.x, b.pos.y, b.pos.z)).applyQuaternion(inv);
      assert.ok(Math.abs(l.x) <= b.size.x / 2 && Math.abs(l.z) <= b.size.z / 2, 'inside the footprint');
    }
    const fillVerts = [];
    marker.traverse((o) => { if (o.name === 'launch-chevron') fillVerts.push(...worldVerts(o)); });
    const L = new THREE.Vector3(b.launch.x, b.launch.y, b.launch.z);
    const proj = L.clone().addScaledVector(n, -L.dot(n)).normalize();
    const centroid = fillVerts.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(fillVerts.length);
    let tip = fillVerts[0];
    for (const v of fillVerts) if (v.dot(proj) > tip.dot(proj)) tip = v;
    const dir = tip.clone().sub(centroid);
    dir.addScaledVector(n, -dir.dot(n)).normalize();
    assert.ok(dir.dot(proj) > 0.99, 'tip points along the projected launch');
    // fills most of the face (margin about 10% of the smaller side)
    let ext = 0;
    for (const v of fillVerts) ext = Math.max(ext, v.distanceTo(centroid));
    assert.ok(ext > Math.min(b.size.x, b.size.z) * 0.3, 'bold, not tiny');
  }
  sc.dispose();
});

test('launch pad thrown straight out of its face gets rings, not an arrow', () => {
  const w = padWorld();
  const sc = createWorldScene(w);
  const m = padMarkers(sc)[2];
  const names = []; m.traverse((o) => { if (o.name) names.push(o.name); });
  assert.ok(names.filter((n) => n === 'launch-ring').length >= 2);
  assert.ok(!names.includes('launch-chevron'));
  assert.ok(names.includes('launch-guide'));
  assert.ok(padMarkers(sc)[0].getObjectByName('launch-chevron'));
  sc.dispose();
});

test('launch guide line: length is 0.25 m per m/s capped at 20 m, direction is the launch vector', () => {
  const w = padWorld();
  const sc = createWorldScene(w);
  sc.group.updateMatrixWorld(true);
  w.pads.forEach((b, i) => {
    const line = padMarkers(sc)[i].getObjectByName('launch-guide');
    const [a, e] = worldVerts(line);
    const L = new THREE.Vector3(b.launch.x, b.launch.y, b.launch.z);
    const len = a.distanceTo(e);
    assert.ok(Math.abs(len - Math.min(20, 0.25 * L.length())) < 1e-4, `guide length ${len}`);
    assert.ok(e.clone().sub(a).normalize().dot(L.clone().normalize()) > 0.99999);
    const { n, c } = padFrame(b);
    assert.ok(a.distanceTo(c) < 0.1, 'starts at the pad centre');
    assert.equal(line.material.transparent, true);
    assert.equal(line.material.depthWrite, false);
  });
  assert.equal(Math.round(worldVerts(padMarkers(sc)[3].getObjectByName('launch-guide')).reduce((a, v, i, all) => i ? v.distanceTo(all[0]) : 0, 0) * 1000) / 1000, 20);
  sc.dispose();
});

test('launch pad materials are transparent without depth writes', () => {
  const sc = createWorldScene(padWorld());
  let n = 0;
  sc.group.getObjectByName('launch-markers').traverse((o) => {
    if (!o.material) return;
    n++;
    assert.equal(o.material.transparent, true);
    assert.equal(o.material.depthWrite, false);
  });
  assert.ok(n > 10);
  sc.dispose();
});

test('launch pad pulse: tick changes opacities, never NaN, survives bad dt', () => {
  const sc = createWorldScene(padWorld());
  const chev = padMarkers(sc)[0].children.filter((o) => o.name === 'launch-chevron');
  assert.equal(chev.length, 3);
  const seen = new Set();
  const snap = () => chev.map((c) => c.material.opacity);
  for (let i = 0; i < 120; i++) {
    sc.tick(0.016);
    for (const o of snap()) { assert.ok(Number.isFinite(o) && o > 0 && o <= 1); }
    seen.add(snap().join());
  }
  assert.ok(seen.size > 30, 'changes over time');
  const s = snap();
  assert.ok(new Set(s.map((x) => x.toFixed(3))).size > 1, 'chevrons are out of step');
  const before = snap().join();
  sc.tick(NaN); sc.tick(undefined); sc.tick(-1);
  assert.equal(snap().join(), before);
  sc.dispose();
});

test('launch markers: replacing the world disposes their geometries and materials', () => {
  const scene = new THREE.Scene();
  const slot = createContentSlot(scene);
  slot.setWorld(padWorld());
  const mk = slot.current.group.getObjectByName('launch-markers');
  const log = spyDisposals(mk);
  const things = new Set();
  mk.traverse((o) => { if (o.geometry) things.add(o.geometry); if (o.material) things.add(o.material); });
  assert.ok(things.size >= 10);
  slot.setWorld(stubWorld());
  for (const t of things) assert.ok(log.has(t), 'launch marker resource disposed');
});

// ───────────────────────────── fly camera ─────────────────────────────
import { createFlyCamera, trackFlyLimits, worldFlyLimits, FLY_FOV } from '../src/render/flyCamera.js';
import { createViewCore } from '../src/render/view.js';

const NO_INPUT = { forward: 0, strafe: 0, lift: 0, yaw: 0, pitch: 0, fast: false };
const flyIn = (o) => ({ ...NO_INPUT, ...o });
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const DEG = Math.PI / 180;

function flyAt(pose, limits) {
  const f = createFlyCamera();
  if (limits) f.setLimits(limits);
  f.setPose({ x: 0, y: 50, z: 0, yaw: 0, pitch: 0, ...pose });
  return f;
}
function run(f, input, seconds, hz = 60) {
  const n = Math.round(seconds * hz);
  for (let i = 0; i < n; i++) f.update(input, 1 / hz);
}

test('fly: forward follows the view direction (yaw 0 is +Z, yaw 90 is +X)', () => {
  let f = flyAt({});
  run(f, flyIn({ forward: 1 }), 1);
  let p = f.getPose();
  assert.ok(p.z > 15 && Math.abs(p.x) < 1e-9 && Math.abs(p.y - 50) < 1e-9);
  f = flyAt({ yaw: 90 * DEG });
  run(f, flyIn({ forward: 1 }), 1);
  p = f.getPose();
  assert.ok(p.x > 15 && Math.abs(p.z) < 1e-6);
});

test('fly: strafe right at yaw 0 goes to -X; lift is world up whatever the pitch', () => {
  let f = flyAt({});
  run(f, flyIn({ strafe: 1 }), 1);
  let p = f.getPose();
  assert.ok(p.x < -15 && Math.abs(p.z) < 1e-9 && Math.abs(p.y - 50) < 1e-9);
  f = flyAt({ yaw: 0.7, pitch: 1.0 });
  run(f, flyIn({ lift: 1 }), 1);
  p = f.getPose();
  assert.ok(p.y > 50 + 15 && Math.abs(p.x) < 1e-9 && Math.abs(p.z) < 1e-9);
});

test('fly: looking down and pressing forward descends; looking up climbs', () => {
  let f = flyAt({ pitch: -45 * DEG });
  run(f, flyIn({ forward: 1 }), 1);
  assert.ok(f.getPose().y < 50 - 5);
  f = flyAt({ pitch: 45 * DEG });
  run(f, flyIn({ forward: 1 }), 1);
  assert.ok(f.getPose().y > 50 + 5);
});

test('fly: fast is about six times quicker; a diagonal is not faster than straight', () => {
  const big = { minX: -1e5, maxX: 1e5, minZ: -1e5, maxZ: 1e5, maxY: 1e5 };
  const dist = (input, secs = 3) => {
    const f = flyAt({}, big);
    run(f, input, secs);
    const p = f.getPose();
    return Math.hypot(p.x, p.y - 50, p.z);
  };
  const slow = dist(flyIn({ forward: 1 }));
  const fast = dist(flyIn({ forward: 1, fast: true }));
  assert.ok(fast / slow > 5.5 && fast / slow < 6.5, `ratio ${fast / slow}`);
  const diag = dist(flyIn({ forward: 1, strafe: 1 }));
  assert.ok(diag <= slow * 1.0001, 'diagonal not faster');
  const diag3 = dist(flyIn({ forward: 1, strafe: 1, lift: 1 }));
  assert.ok(diag3 <= slow * 1.0001);
  assert.ok(dist(flyIn({ forward: 5 })) <= slow * 1.0001, 'oversized input is clamped');
});

test('fly: velocity eases in and out, and 30 Hz and 120 Hz agree', () => {
  const f = flyAt({});
  f.update(flyIn({ forward: 1 }), 1 / 60);
  const first = f.getPose().z;
  assert.ok(first > 0 && first < 25 / 60 * 0.5, 'starts gently');
  run(f, flyIn({ forward: 1 }), 1);
  const z1 = f.getPose().z;
  f.update(NO_INPUT, 1 / 60);
  const step = f.getPose().z - z1;
  assert.ok(step > 0.3 && step < 25 / 60 + 1e-6, 'still moving just after release');
  run(f, NO_INPUT, 1);
  const zEnd = f.getPose().z;
  run(f, NO_INPUT, 1);
  near(f.getPose().z, zEnd, 1e-3); // stopped

  const at = (hz) => {
    const g = flyAt({ yaw: 0.4, pitch: 0.2 });
    run(g, flyIn({ forward: 1, strafe: 0.5 }), 1, hz);
    return g.getPose();
  };
  const a = at(30), b = at(120);
  near(a.x, b.x, 0.01); near(a.y, b.y, 0.01); near(a.z, b.z, 0.01);
});

test('fly: pitch clamps, yaw wraps, look deltas turn left with positive yaw', () => {
  const f = flyAt({});
  f.update(flyIn({ pitch: 10 }), 0);
  near(f.getPose().pitch, 89 * DEG, 1e-9);
  f.update(flyIn({ pitch: -20 }), 0);
  near(f.getPose().pitch, -89 * DEG, 1e-9);
  const g = flyAt({});
  for (let i = 0; i < 100; i++) g.update(flyIn({ yaw: 0.5 }), 0);
  const y = g.getPose().yaw;
  assert.ok(y > -Math.PI - 1e-9 && y <= Math.PI + 1e-9);
  near(Math.cos(y), Math.cos(50), 1e-9);
  near(Math.sin(y), Math.sin(50), 1e-9);
});

test('fly: floor at 0.5 m and the box limits hold', () => {
  let f = flyAt({ y: 5, pitch: -80 * DEG });
  run(f, flyIn({ forward: 1, fast: true }), 3);
  assert.equal(f.getPose().y, 0.5);
  f = flyAt({ y: 5 });
  run(f, flyIn({ lift: -1 }), 2);
  assert.equal(f.getPose().y, 0.5);

  // no content: a 2 km box
  f = flyAt({});
  run(f, flyIn({ forward: 1, fast: true }), 20);
  assert.ok(Math.abs(f.getPose().z - 1000) < 1e-9);
  run(f, flyIn({ lift: 1, fast: true }), 20);
  assert.ok(f.getPose().y <= 1000 + 1e-9);

  // stunt world
  const w = stubWorld();
  const wl = worldFlyLimits(w);
  near(wl.minX, w.bounds.min.x - 500); near(wl.maxX, w.bounds.max.x + 500);
  near(wl.minZ, w.bounds.min.z - 500); near(wl.maxZ, w.bounds.max.z + 500);
  near(wl.maxY, w.bounds.max.y + 400);
  f = flyAt({}, wl);
  run(f, flyIn({ forward: 1, fast: true }), 20);
  near(f.getPose().z, w.bounds.max.z + 500);
  run(f, flyIn({ strafe: 1, fast: true }), 20); // right at yaw 0 is -X
  near(f.getPose().x, w.bounds.min.x - 500);
  run(f, flyIn({ lift: 1, fast: true }), 20);
  near(f.getPose().y, w.bounds.max.y + 400);

  // race track
  const t = stubTrack(60);
  const tl = trackFlyLimits(t);
  near(tl.minX, -60 - 500, 1.5); near(tl.maxX, 60 + 500, 1.5);
  near(tl.maxY, 400);
  f = flyAt({ yaw: 90 * DEG }, tl);
  run(f, flyIn({ forward: 1, fast: true }), 20);
  near(f.getPose().x, tl.maxX);
  run(f, flyIn({ lift: 1, fast: true }), 20);
  near(f.getPose().y, 400);
});

test('fly: setPose then getPose round-trips and clears the velocity', () => {
  const f = flyAt({});
  run(f, flyIn({ forward: 1 }), 1);
  const pose = { x: 12, y: 34, z: -56, yaw: 1.2, pitch: -0.3 };
  f.setPose(pose);
  assert.deepEqual(f.getPose(), pose);
  f.update(NO_INPUT, 1 / 60);
  assert.deepEqual(f.getPose(), pose, 'no leftover velocity');
});

function stubRenderer(seen) {
  return {
    shadowMap: {}, capabilities: { getMaxAnisotropy: () => 1 },
    setPixelRatio() {}, setSize() {},
    render(scene, camera) { seen.scene = scene; seen.camera = camera; },
  };
}
function viewFrame(car, extra = {}) {
  return {
    car, ghost: null, speed: 10, steerAngle: 0, slip: 0, surface: 'tarmac', grounded: true,
    groundY: car.y, nextCheckpointIndex: 0, phase: 'racing', dt: 1 / 60, ...extra,
  };
}
const carPose = (o = {}) => ({ x: 20, y: 0, z: 30, yaw: 0.5, pitch: 0, roll: 0, ...o });

function makeView() {
  const seen = {};
  const view = createViewCore(stubRenderer(seen), null);
  view.setTrack(stubTrack(60));
  view.resize(1600, 900);
  view.render();
  const camPos = () => seen.camera.position.clone();
  return { view, seen, camPos };
}
function carRoot(seen) { // the car model is the first group-like child with the car's position
  return seen.scene.children.find((c) => c.position && Math.abs(c.position.x - 20) < 1e-9 || false);
}

test('fly view: update places the car but leaves the camera; updateFly moves it', () => {
  const { view, seen, camPos } = makeView();
  const car = carPose();
  view.resetCamera(car);
  for (let i = 0; i < 30; i++) view.update(viewFrame(car));
  const chaseCam = camPos();
  const chaseDir = seen.camera.getWorldDirection(new THREE.Vector3());
  view.setCameraMode('fly');
  const start = view.getFlyPose();
  near(start.x, chaseCam.x, 1e-6); near(start.y, chaseCam.y, 1e-6); near(start.z, chaseCam.z, 1e-6);
  const d = seen.camera.getWorldDirection(new THREE.Vector3());
  assert.ok(d.distanceTo(chaseDir) < 1e-6, 'seamless switch: same direction');
  near(seen.camera.fov, FLY_FOV);

  const far = carPose({ x: 200, z: -80 });
  for (let i = 0; i < 30; i++) view.update(viewFrame(far));
  assert.deepEqual(view.getFlyPose(), start, 'update does not move the fly camera');
  assert.ok(camPos().distanceTo(chaseCam) < 1e-6, 'camera untouched by update');
  assert.ok(seen.scene.children.some((c) => Math.abs(c.position.x - 200) < 1e-9 && Math.abs(c.position.z + 80) < 1e-9), 'car is still placed');

  view.updateFly(flyIn({ forward: 1 }), 0.1);
  assert.ok(camPos().distanceTo(chaseCam) > 0.01, 'updateFly moves the camera');
});

test('fly view: chase mode ignores updateFly', () => {
  const { view, camPos } = makeView();
  const car = carPose();
  view.resetCamera(car);
  view.update(viewFrame(car));
  const before = camPos();
  view.updateFly(flyIn({ forward: 1, fast: true }), 0.1);
  assert.ok(camPos().distanceTo(before) < 1e-12);
});

test('fly view: setFlyPose round-trips and aims the camera; ground follows the fly camera', () => {
  const { view, seen } = makeView();
  const car = carPose();
  view.resetCamera(car);
  view.update(viewFrame(car));
  view.setCameraMode('fly');
  const pose = { x: 300, y: 80, z: -250, yaw: 2, pitch: -0.4 };
  view.setFlyPose(pose);
  assert.deepEqual(view.getFlyPose(), pose);
  for (let i = 0; i < 20; i++) view.update(viewFrame(car));
  assert.deepEqual(view.getFlyPose(), pose);
  const d = seen.camera.getWorldDirection(new THREE.Vector3());
  near(d.x, Math.cos(-0.4) * Math.sin(2), 1e-6);
  near(d.y, Math.sin(-0.4), 1e-6);
  near(d.z, Math.cos(-0.4) * Math.cos(2), 1e-6);
  const ground = seen.scene.children.find((c) => c.isMesh && c.geometry.type === 'PlaneGeometry');
  assert.ok(Math.abs(ground.position.x - 300) <= 16 && Math.abs(ground.position.z + 250) <= 16);
  // flying elsewhere drags the ground along
  view.setFlyPose({ x: -400, y: 20, z: 500, yaw: 0, pitch: 0 });
  assert.ok(Math.abs(ground.position.x + 400) <= 16 && Math.abs(ground.position.z - 500) <= 16);
});

test('fly view: switching back snaps the chase camera behind the car, same as a fresh chase', () => {
  const car = carPose({ x: 5, z: 7, yaw: 0 });
  const ref = makeView();
  ref.view.resetCamera(car);
  ref.view.update(viewFrame(car));
  ref.view.render();

  const { view, seen, camPos } = makeView();
  view.resetCamera(car);
  view.update(viewFrame(car));
  view.setCameraMode('fly');
  view.setFlyPose({ x: 300, y: 80, z: -250, yaw: 2, pitch: -0.4 });
  view.update(viewFrame(car));
  view.setCameraMode('chase');
  view.update(viewFrame(car)); // one frame is enough
  view.render();
  assert.ok(camPos().distanceTo(ref.camPos()) < 1e-6, 'behind the car at once');
  near(seen.camera.fov, ref.seen.camera.fov, 0.5);
});

test('fly view: resetCamera while flying does not move the fly camera', () => {
  const { view, camPos } = makeView();
  view.setCameraMode('fly');
  view.setFlyPose({ x: 10, y: 30, z: 10, yaw: 1, pitch: 0 });
  const before = camPos();
  view.resetCamera(carPose({ x: 500, z: 500 }));
  assert.ok(camPos().distanceTo(before) < 1e-12);
});

test('fly view: entering fly mode without a pose starts where the chase camera is', () => {
  const { view, seen } = makeView();
  const car = carPose({ yaw: 1.1 });
  view.resetCamera(car);
  for (let i = 0; i < 10; i++) view.update(viewFrame(car));
  const pos = seen.camera.position.clone();
  const dir = seen.camera.getWorldDirection(new THREE.Vector3());
  view.setCameraMode('fly');
  const p = view.getFlyPose();
  near(p.x, pos.x, 1e-6); near(p.y, pos.y, 1e-6); near(p.z, pos.z, 1e-6);
  near(Math.sin(p.yaw) * Math.cos(p.pitch), dir.x, 1e-6);
  near(Math.sin(p.pitch), dir.y, 1e-6);
  near(Math.cos(p.yaw) * Math.cos(p.pitch), dir.z, 1e-6);
});

test('fly view: interface has the four fly methods', () => {
  const { view } = makeView();
  for (const m of ['setCameraMode', 'setFlyPose', 'getFlyPose', 'updateFly', 'update', 'resetCamera', 'setTrack', 'setWorld', 'render', 'resize']) {
    assert.equal(typeof view[m], 'function', m);
  }
});
