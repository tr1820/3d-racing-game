import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createStuntWorld, quatFromEulerYXZ, rotateByQuat, DEFAULT_BLOCK_COLOR } from '../src/stunt/world.js';
import { WORLDS } from '../src/stunt/worlds/index.js';
import { worldDef } from './helpers/stunt-harness.mjs';

const S = Math.SQRT1_2;
const near = (a, b, eps = 1e-9, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} expected ${b}, got ${a}`);
const nearArr = (a, b, eps = 1e-9) => a.forEach((v, i) => near(v, b[i], eps, `[${i}]`));
const box = (o = {}) => ({ shape: 'box', pos: [0, 1, 0], size: [2, 2, 2], ...o });

test('a single block resolves with defaults', () => {
  const w = createStuntWorld(worldDef([box()]));
  assert.equal(w.blocks.length, 1);
  const b = w.blocks[0];
  assert.deepEqual(b, { index: 0, shape: 'box', pos: { x: 0, y: 1, z: 0 }, quat: [0, 0, 0, 1], size: { x: 2, y: 2, z: 2 }, color: DEFAULT_BLOCK_COLOR });
  assert.deepEqual(w.spawn, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 });
  assert.equal(w.id, 'test');
  assert.deepEqual(w.bounds, { min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 2, z: 1 } });
});

test('colours: block colour, world defaultColor, built-in default', () => {
  const def = { ...worldDef([box({ color: 0x123456 }), box()]), defaultColor: 0xabcdef };
  const w = createStuntWorld(def);
  assert.equal(w.blocks[0].color, 0x123456);
  assert.equal(w.blocks[1].color, 0xabcdef);
  assert.equal(createStuntWorld(worldDef([box()])).blocks[0].color, DEFAULT_BLOCK_COLOR);
});

test('friction and bounce pass through, undefined when not given', () => {
  const w = createStuntWorld(worldDef([box({ friction: 0.2, bounce: 0.9 }), box()]));
  assert.equal(w.blocks[0].friction, 0.2);
  assert.equal(w.blocks[0].bounce, 0.9);
  assert.equal(w.blocks[1].friction, undefined);
  assert.equal(w.blocks[1].bounce, undefined);
});

test('repeat: one entry makes count copies offset by step', () => {
  const w = createStuntWorld(worldDef([box({ repeat: [{ count: 5, step: [3, 0, 0] }] })]));
  assert.equal(w.blocks.length, 5);
  w.blocks.forEach((b, i) => {
    assert.equal(b.index, i);
    assert.deepEqual(b.pos, { x: 3 * i, y: 1, z: 0 });
  });
});

test('repeat: nested entries multiply (grid and lattice), last entry varies fastest', () => {
  const grid = createStuntWorld(worldDef([box({ repeat: [{ count: 3, step: [10, 0, 0] }, { count: 2, step: [0, 0, 5] }] })]));
  assert.equal(grid.blocks.length, 6);
  assert.deepEqual(grid.blocks.map((b) => [b.pos.x, b.pos.z]), [[0, 0], [0, 5], [10, 0], [10, 5], [20, 0], [20, 5]]);

  const lattice = createStuntWorld(worldDef([
    box({ repeat: [{ count: 3, step: [4, 0, 0] }, { count: 2, step: [0, 4, 0] }, { count: 4, step: [0, 0, 4] }] }),
    box({ pos: [100, 1, 0] }),
  ]));
  assert.equal(lattice.blocks.length, 3 * 2 * 4 + 1);
  assert.deepEqual(lattice.blocks.map((b) => b.index), [...Array(25).keys()]);
  const keys = new Set(lattice.blocks.slice(0, 24).map((b) => `${b.pos.x},${b.pos.y},${b.pos.z}`));
  assert.equal(keys.size, 24, 'every copy at its own place');
  assert.deepEqual(lattice.blocks[23].pos, { x: 8, y: 5, z: 12 });
  assert.deepEqual(lattice.bounds, { min: { x: -1, y: 0, z: -1 }, max: { x: 101, y: 6, z: 13 } });
});

test('rotation: degrees in YXZ order to quaternion [x, y, z, w]', () => {
  const q = (rot) => createStuntWorld(worldDef([box({ rot })])).blocks[0].quat;
  nearArr(q([0, 90, 0]), [0, S, 0, S]);
  nearArr(q([90, 0, 0]), [S, 0, 0, S]);
  nearArr(q([0, 0, 90]), [0, 0, S, S]);
  nearArr(q([0, 180, 0]), [0, 1, 0, 0]);
  // Ry(90) * Rx(90): hand-multiplied (0, s, 0, s) * (s, 0, 0, s) = (1/2, 1/2, -1/2, 1/2)
  nearArr(q([90, 90, 0]), [0.5, 0.5, -0.5, 0.5]);
  // and it applies Rx first, then Ry: +z -> (0, -1, 0) under Rx(90), unchanged by Ry
  nearArr(rotateByQuat(q([90, 90, 0]), [0, 0, 1]), [0, -1, 0]);
  // yaw 90 turns the local +z to +x, as a Pose's yaw does
  nearArr(rotateByQuat(q([0, 90, 0]), [0, 0, 1]), [1, 0, 0]);
  // a general angle, against the formula's product written out
  const [x, y, z] = [20, -35, 50].map((d) => (d * Math.PI) / 180);
  const qy = [0, Math.sin(y / 2), 0, Math.cos(y / 2)];
  const qx = [Math.sin(x / 2), 0, 0, Math.cos(x / 2)];
  const qz = [0, 0, Math.sin(z / 2), Math.cos(z / 2)];
  const mul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  nearArr(q([20, -35, 50]), mul(mul(qy, qx), qz), 1e-12);
  nearArr(quatFromEulerYXZ(x, y, z), mul(mul(qy, qx), qz), 1e-12);
});

test('bounds cover rotated boxes, ramps and cylinders', () => {
  const w = createStuntWorld(worldDef([box({ pos: [0, 0, 0], rot: [0, 45, 0] })]));
  near(w.bounds.max.x, Math.SQRT2, 1e-9);
  near(w.bounds.min.z, -Math.SQRT2, 1e-9);
  near(w.bounds.max.y, 1, 1e-9);

  // ramp: corners are the bottom rectangle plus the top edge at +z.
  // Pitched 90 deg about x, the top edge (y = +1, z = +2) goes to y = -2, z = +1
  const r = createStuntWorld(worldDef([{ shape: 'ramp', pos: [0, 0, 0], size: [2, 2, 4], rot: [90, 0, 0] }]));
  nearArr([r.bounds.min.y, r.bounds.max.y, r.bounds.min.z, r.bounds.max.z], [-2, 2, -1, 1]);

  // cylinder lying along x (rolled 90 deg): length along x, diameter in y and z
  const c = createStuntWorld(worldDef([{ shape: 'cylinder', pos: [0, 5, 0], size: [2, 6, 0], rot: [0, 0, 90] }]));
  nearArr([c.bounds.min.x, c.bounds.max.x, c.bounds.min.y, c.bounds.max.y, c.bounds.min.z, c.bounds.max.z], [-3, 3, 4, 6, -1, 1]);
  assert.deepEqual(c.blocks[0].size, { x: 2, y: 6, z: 2 }, 'cylinder size.z reports the diameter');
});

test('validation: clear errors for bad defs', () => {
  const bad = (blocks, msg, spawn) => assert.throws(() => createStuntWorld(worldDef(blocks, spawn)), msg);
  bad([box({ shape: 'sphere' })], /block 0: bad shape "sphere"/);
  bad([box(), box({ size: [1, 0, 1] })], /block 1: size\[1\] must be a positive number/);
  bad([box({ size: [-1, 1, 1] })], /size\[0\] must be a positive number/);
  bad([box({ size: [1, 1] })], /size must be/);
  bad([box({ pos: [0, NaN, 0] })], /pos must be/);
  bad([box({ rot: [0, 0] })], /rot must be/);
  bad([box({ repeat: [{ count: 0, step: [1, 0, 0] }] })], /repeat\[0\]\.count/);
  bad([box({ repeat: [{ count: 2, step: [1, 0] }] })], /repeat\[0\]\.step/);
  bad([box({ bounce: -1 })], /bounce/);
  assert.throws(() => createStuntWorld({ id: 'x', name: 'x', description: '', version: 1, blocks: [] }), /"x": missing spawn/);
  assert.throws(() => createStuntWorld({ ...worldDef([]), spawn: { x: 0, y: 0, z: 0 } }), /spawn\.yaw/);
  assert.throws(() => createStuntWorld(null), /def must be an object/);
  // a cylinder ignores size[2]
  assert.doesNotThrow(() => createStuntWorld(worldDef([{ shape: 'cylinder', pos: [0, 1, 0], size: [1, 2, 0] }])));
});

test('WORLDS: every world resolves; the playground has the expected pieces', () => {
  assert.ok(WORLDS.length >= 1);
  const ids = new Set();
  for (const def of WORLDS) {
    const w = createStuntWorld(def);
    assert.ok(!ids.has(w.id), `duplicate id ${w.id}`);
    ids.add(w.id);
    assert.ok(w.blocks.length > 0);
  }
  const pg = createStuntWorld(WORLDS.find((d) => d.id === 'playground'));
  assert.equal(pg.def.blocks.length, 33, 'authored entries');
  assert.equal(pg.blocks.length, 56, 'blocks after expanding repeats');
  const span = Math.max(pg.bounds.max.x - pg.bounds.min.x, pg.bounds.max.z - pg.bounds.min.z);
  assert.ok(span > 150 && span < 230, `about 200 m across, got ${span}`);
  near(pg.bounds.max.y, 15.5, 1e-9, 'tower platform top (15 m) plus its kerbs');
  assert.ok(pg.blocks.some((b) => b.bounce >= 0.8), 'something bouncy');
  assert.ok(pg.blocks.some((b) => b.shape === 'cylinder'), 'pillars');
  assert.ok(new Set(pg.blocks.map((b) => b.color)).size >= 6, 'varied colours');
  // the spawn is clear: nothing within 12 m of it below head height
  for (const b of pg.blocks) {
    assert.ok(Math.hypot(b.pos.x - pg.spawn.x, b.pos.z - pg.spawn.z) > 12, `block ${b.index} crowds the spawn`);
  }
});

test('world.js and the worlds import nothing outside src/stunt/world.js and src/stunt/worlds/', () => {
  const files = ['../src/stunt/world.js', '../src/stunt/constants.js', '../src/stunt/inputs.js', ...readdirSync(new URL('../src/stunt/worlds/', import.meta.url)).map((f) => `../src/stunt/worlds/${f}`)];
  assert.ok(files.includes('../src/stunt/worlds/spires.js'));
  for (const f of files) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, ''); // code only, not comments
    for (const m of src.matchAll(/(?:import|from)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      assert.ok(m[1].startsWith('./') || m[1] === '../world.js', `${f} imports ${m[1]}`);
    }
    assert.doesNotMatch(src, /rapier|three|window\.|document\./i, `${f} uses an engine or the DOM`);
  }
});

test('timed run: finish and medals resolve; the finish does not count toward the bounds', () => {
  const def = { ...worldDef([box()]), finish: { pos: [3, 4, 5], size: [6, 7, 8], rot: [0, 90, 0] }, medals: { gold: 10, silver: 12, bronze: 15 } };
  const w = createStuntWorld(def);
  assert.deepEqual(w.finish.pos, { x: 3, y: 4, z: 5 });
  assert.deepEqual(w.finish.size, { x: 6, y: 7, z: 8 });
  nearArr(w.finish.quat, [0, S, 0, S]);
  assert.deepEqual(w.medals, { gold: 10, silver: 12, bronze: 15 });
  assert.deepEqual(w.bounds, { min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 2, z: 1 } }, 'bounds of the blocks only');
  // no rot: identity, the same convention as blocks
  const plain = createStuntWorld({ ...def, finish: { pos: [0, 0, 0], size: [1, 1, 1] } });
  assert.deepEqual(plain.finish.quat, createStuntWorld(worldDef([box()])).blocks[0].quat);
});

test('timed run: a world without a finish has null finish and medals', () => {
  const w = createStuntWorld(worldDef([box()]));
  assert.equal(w.finish, null);
  assert.equal(w.medals, null);
});

test('timed run: validation errors', () => {
  const base = { ...worldDef([box()]), finish: { pos: [0, 1, 10], size: [4, 4, 4] }, medals: { gold: 10, silver: 12, bronze: 15 } };
  const bad = (patch, msg) => assert.throws(() => createStuntWorld({ ...base, ...patch }), msg);
  bad({ medals: undefined }, /a finish needs medals/);
  bad({ medals: { gold: 10, silver: 12 } }, /medals\.bronze must be a positive number/);
  bad({ medals: { gold: 12, silver: 12, bronze: 15 } }, /gold < silver < bronze/);
  bad({ medals: { gold: 10, silver: 16, bronze: 15 } }, /gold < silver < bronze/);
  bad({ medals: { gold: -1, silver: 12, bronze: 15 } }, /medals\.gold must be a positive/);
  bad({ finish: { pos: [0, 1, 10], size: [4, 0, 4] } }, /finish\.size\[1\] must be a positive number/);
  bad({ finish: { pos: [0, 1, 10], size: [4, -2, 4] } }, /finish\.size\[1\]/);
  bad({ finish: { pos: [0, 1], size: [4, 4, 4] } }, /finish\.pos must be/);
  bad({ finish: { pos: [0, 1, 10], size: [4, 4, 4], rot: [0, 90] } }, /finish\.rot must be/);
  bad({ finish: undefined }, /medals given without a finish/);
});

test('WORLDS: the playground has a timed run with medals', () => {
  const pg = createStuntWorld(WORLDS.find((d) => d.id === 'playground'));
  assert.equal(pg.version, 5); // 5: pads lowered to 0.1 m (sim version 4)
  assert.ok(pg.finish && pg.medals);
  assert.ok(pg.medals.gold < pg.medals.silver && pg.medals.silver < pg.medals.bronze);
  // the box sits on the 15 m platform and is generous
  assert.ok(pg.finish.pos.y - pg.finish.size.y / 2 <= 15 && pg.finish.pos.y + pg.finish.size.y / 2 >= 20);
  assert.ok(pg.finish.size.x >= 8 && pg.finish.size.z >= 8);
});

// ── imported worlds: BlockDef.quat, finish.quat, credit ──

test('quat: a block quaternion is used instead of rot and normalised', () => {
  const q = (o) => createStuntWorld(worldDef([box(o)])).blocks[0].quat;
  nearArr(q({ quat: [0, 2, 0, 2] }), [0, S, 0, S]);
  nearArr(q({ quat: [0, 0, 0, -3] }), [0, 0, 0, -1]);
  // quat wins over rot when both are given
  nearArr(q({ quat: [1, 0, 0, 1], rot: [0, 90, 0] }), [S, 0, 0, S]);
  // a general one: unit length afterwards, and it rotates as the normalised quaternion does
  const g = q({ quat: [0.5, 0.5, 0.5, -0.5].map((v) => v * 7) });
  near(Math.hypot(...g), 1, 1e-12);
  nearArr(rotateByQuat(g, [1, 0, 0]), [0, 0, 1], 1e-12);
  // repeats share it; bounds follow it (a 2 x 2 x 6 box stood up along y by a quarter turn about x)
  const w = createStuntWorld(worldDef([box({ pos: [0, 10, 0], size: [2, 2, 6], quat: [S, 0, 0, S], repeat: [{ count: 3, step: [5, 0, 0] }] })]));
  assert.equal(w.blocks.length, 3);
  for (const b of w.blocks) nearArr(b.quat, [S, 0, 0, S]);
  nearArr([w.bounds.min.y, w.bounds.max.y, w.bounds.min.z, w.bounds.max.z, w.bounds.max.x], [7, 13, -1, 1, 11]);
});

test('quat: a finish quaternion is used instead of rot and normalised', () => {
  const def = { ...worldDef([box()]), finish: { pos: [430, 232.2, 220], size: [38.25, 3.8, 2], quat: [0, 0.7071067812, 0, 0.7071067812], rot: [0, 0, 90] }, medals: { gold: 10, silver: 12, bronze: 15 } };
  const w = createStuntWorld(def);
  nearArr(w.finish.quat, [0, S, 0, S], 1e-12);
  near(Math.hypot(...w.finish.quat), 1, 1e-15);
  assert.deepEqual(w.finish.size, { x: 38.25, y: 3.8, z: 2 });
});

test('quat: bad quaternions are rejected', () => {
  const bad = (quat, msg) => assert.throws(() => createStuntWorld(worldDef([box({ quat })])), msg);
  bad([0, 0, 0, 0], /block 0: quat must be/);
  bad([0, 0, 1], /quat must be/);
  bad([0, 0, 0, 1, 0], /quat must be/);
  bad([0, NaN, 0, 1], /quat must be/);
  bad([0, Infinity, 0, 1], /quat must be/);
  bad(['0', 0, 0, 1], /quat must be/);
  bad('identity', /quat must be/);
  bad(null, /quat must be/);
  const timed = (quat) => ({ ...worldDef([box()]), finish: { pos: [0, 1, 10], size: [4, 4, 4], quat }, medals: { gold: 10, silver: 12, bronze: 15 } });
  assert.throws(() => createStuntWorld(timed([0, 0, 0, 0])), /finish\.quat must be/);
  assert.throws(() => createStuntWorld(timed([1, 2, 3])), /finish\.quat must be/);
  assert.doesNotThrow(() => createStuntWorld(timed([0, 0, 0, 5])));
});

test('credit: carried onto the world as a string, null when absent; a non-string is rejected', () => {
  const line = 'Layout by Someone, used with permission';
  assert.equal(createStuntWorld({ ...worldDef([box()]), credit: line }).credit, line);
  assert.equal(createStuntWorld(worldDef([box()])).credit, null);
  assert.equal(createStuntWorld({ ...worldDef([box()]), credit: null }).credit, null);
  assert.throws(() => createStuntWorld({ ...worldDef([box()]), credit: 42 }), /credit must be a string/);
});

test('existing worlds resolve as before: no credit, rotations from rot', () => {
  const DEG = Math.PI / 180; // as world.js converts degrees
  for (const id of ['playground', 'spires']) {
    const def = WORLDS.find((d) => d.id === id);
    const w = createStuntWorld(def);
    assert.equal(w.credit, null, `${id} has no credit`);
    assert.ok(def.blocks.every((b) => b.quat === undefined), `${id} uses rot only`);
    // every resolved block's quaternion is its def's rot in YXZ order, copies in order
    let k = 0;
    def.blocks.forEach((b) => {
      const r = b.rot ?? [0, 0, 0];
      const expect = quatFromEulerYXZ(r[0] * DEG, r[1] * DEG, r[2] * DEG);
      const copies = (b.repeat ?? []).reduce((n, e) => n * e.count, 1);
      for (let c = 0; c < copies; c++, k++) assert.deepEqual(w.blocks[k].quat, expect, `${id} block ${k}`);
    });
    assert.equal(k, w.blocks.length);
    if (def.finish) {
      const r = def.finish.rot ?? [0, 0, 0];
      assert.deepEqual(w.finish.quat, quatFromEulerYXZ(r[0] * DEG, r[1] * DEG, r[2] * DEG));
    }
  }
});
