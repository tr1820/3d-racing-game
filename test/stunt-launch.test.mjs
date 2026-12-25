// Stunt mode: launch pads (BlockDef.launch / Block.launch in src/contracts.d.ts;
// the "launch pads" tunables in src/stunt/car.js). A wheel coming onto a launch
// block's top replaces the car's velocity with the block's launch velocity and
// clears its spin, once per arrival; the body then turns to face the launch.
// (test/stunt-launchpad.test.mjs is about bouncy pads, BlockDef.bounce.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStuntWorld, rotateByQuat, quatFromEulerYXZ } from '../src/stunt/world.js';
import { STUNT_CAR } from '../src/stunt/session.js';
import { replayRun } from '../src/stunt/replay.js';
import { STUNT_SIM_VERSION } from '../src/stunt/constants.js';
import { WORLDS } from '../src/stunt/worlds/index.js';
import { DT, TICK_HZ, NONE, FULL, input, run, runUntil, session, sessionOf, worldDef, timedDef, snapshot, wrap } from './helpers/stunt-harness.mjs';
import { playgroundHash, PLAYGROUND_HASH_BEFORE_LAUNCH } from './helpers/stunt-playhash.mjs';
import { FIXTURE_URL } from './helpers/stunt-reference.mjs';
import { SPIRES_FIXTURE_URL } from './helpers/stunt-spires.mjs';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} expected ${b} +- ${eps}, got ${a}`);
const box = (o) => ({ shape: 'box', pos: [0, 0.05, 30], size: [12, 0.1, 6], ...o });
const resolve = (blocks) => createStuntWorld(worldDef(blocks)).blocks;

// ── the world format ──

test('launch: resolves to world axes, turned by rot and by quat; copies of a repeat carry it; blocks without it have no launch key', () => {
  const [plain, turned, tilted, byQuat, both, none] = resolve([
    box({ launch: [1, 12, 20] }),
    box({ launch: [0, 10, 20], rot: [0, 90, 0] }), // local +z -> world +x
    box({ launch: [0, 10, 0], rot: [0, 0, 30] }), // local up tipped 30 degrees toward -x
    box({ launch: [0, 10, 20], quat: [0, Math.SQRT1_2, 0, Math.SQRT1_2] }), // the same quarter turn about y, as a quaternion
    box({ launch: [0, 10, 20], rot: [0, 45, 0], quat: [0, 0, 0, 2] }), // quat wins over rot (and is normalised)
    box({}),
  ]);
  assert.deepEqual(plain.launch, { x: 1, y: 12, z: 20 });
  for (const [b, want] of [[turned, [20, 10, 0]], [tilted, [-5, 10 * Math.cos(Math.PI / 6), 0]], [byQuat, [20, 10, 0]], [both, [0, 10, 20]]]) {
    ['x', 'y', 'z'].forEach((k, i) => near(b.launch[k], want[i], 1e-9, k));
  }
  // the launch turns exactly as the block does: launch = rotate(block quat, local launch)
  const r = rotateByQuat(turned.quat, [0, 10, 20]);
  assert.deepEqual([turned.launch.x, turned.launch.y, turned.launch.z], r);
  assert.ok(!('launch' in none), 'no launch key on an ordinary block');
  const copies = resolve([box({ launch: [0, 5, 5], repeat: [{ count: 3, step: [20, 0, 0] }] })]);
  assert.equal(copies.length, 3);
  for (const c of copies) assert.deepEqual(c.launch, { x: 0, y: 5, z: 5 });
  assert.notEqual(copies[0].launch, copies[1].launch, 'each copy has its own vector');
  // and an existing world resolves exactly as before: no launch anywhere
  for (const d of WORLDS.slice(0, 2)) assert.ok(createStuntWorld(d).blocks.every((b) => !('launch' in b)), d.id);
});

test('launch: validated (three finite numbers), and never with bounce', () => {
  for (const bad of [[1, 2], [1, 2, 3, 4], [1, 2, NaN], [1, Infinity, 2], 'up', { x: 1, y: 2, z: 3 }, null, [1, '2', 3]]) {
    assert.throws(() => resolve([box({ launch: bad })]), /block 0: launch must be \[x, y, z\]/, JSON.stringify(bad));
  }
  assert.throws(() => resolve([box({ launch: [0, 10, 10], bounce: 1.5 })]), /cannot have both launch and bounce/);
  assert.throws(() => resolve([box({ launch: [0, 10, 10], bounce: 0 })]), /cannot have both launch and bounce/);
  assert.doesNotThrow(() => resolve([box({ launch: [0, 0, 0] }), box({ bounce: 1.2 })]));
});

// ── the simulation, on a flat test world ──

const PAD = box({ launch: [0, 12, 20] }); // near edge z = 27
const NEAR = 27;

/** Drive straight onto PAD (or `blocks`) at `speed`, in a fresh session, and follow the flight to the touchdown. */
async function flight(speed, { blocks = [PAD], tuning, yaw = 0, x = 0, air = () => NONE, approach } = {}) {
  const s = await sessionOf(worldDef(blocks, { x, y: 0, z: NEAR - 1.3 - 1.5, yaw }), tuning ? { tuning } : undefined);
  const { body, controller: ctl } = s._physics;
  const f = rotateByQuat(quatFromEulerYXZ(0, yaw, 0), [0, 0, 1]);
  body.setLinvel({ x: f[0] * speed, y: 0, z: f[2] * speed }, true);
  let launch = null, landing = null, apex = -Infinity, afterLaunch = null, pitch = [0, 0];
  const ev = [];
  for (let i = 0; i < TICK_HZ * 12 && !landing; i++) {
    const c = s.car;
    s.step(launch ? air(s.time - launch.t, c) : approach ? approach(c) : input({ throttle: c.speed < speed ? 1 : 0, brake: c.speed > speed + 1 ? 1 : 0 }));
    ev.push(...s.drainEvents());
    if (ctl.launched) launch = { ...s.car.pos, t: s.time, yaw: s.car.yaw };
    else if (launch && !afterLaunch) afterLaunch = { vel: { ...s.car.vel } };
    if (launch) apex = Math.max(apex, s.car.pos.y);
    if (launch && !landing) pitch = [Math.min(pitch[0], s.car.pitch), Math.max(pitch[1], s.car.pitch)];
    if (launch && s.time - launch.t > 0.3 && s.car.wheelsOnGround > 0) landing = { ...s.car.pos, t: s.time - launch.t };
  }
  return { s, ctl, launch, landing, apex, ev, pitch };
}

test('launch: driving on at 2, 10, 30 and 55 m/s gives the same flight (launch point, apex, landing point)', async () => {
  const runs = [];
  for (const v of [2, 10, 30, 55]) {
    const r = await flight(v);
    runs.push(r);
    console.log(`  ${v} m/s: launched at z ${r.launch.z.toFixed(2)}, apex ${r.apex.toFixed(2)} m, landed at z ${r.landing.z.toFixed(2)} after ${r.landing.t.toFixed(3)} s`);
    assert.equal(r.ctl.launches, 1);
    r.s.dispose();
  }
  for (const r of runs) {
    near(r.launch.z, runs[0].launch.z, 0.5, 'fires at the pad\'s near edge (front wheels on it)');
    near(r.launch.z, NEAR - STUNT_CAR.wheelFrontZ, 0.5, 'the front wheels on it');
    near(r.apex, runs[0].apex, 0.02, 'apex');
    near(r.landing.z, runs[0].landing.z, 0.5, 'landing point');
    near(r.landing.x, 0, 0.01, 'straight on');
    near(r.landing.t, runs[0].landing.t, 1.5 * DT, 'flight time');
  }
  // ballistics: about 12^2 / 2g = 7.3 m up (less a little drag), about 20 m/s x 2.4 s downrange
  near(runs[0].apex, 7.2, 0.2);
  near(runs[0].landing.z - runs[0].launch.z, 47, 1);
});

test('launch: the velocity is replaced (whatever the arrival speed or the car\'s tuning) and the spin cleared', async () => {
  const want = { x: 0, y: 12 - 9.81 * DT, z: 20 };
  for (const [v, tuning] of [[3, undefined], [50, undefined], [20, { power: 3, topSpeed: 2, grip: 4 }], [40, { power: 25, topSpeed: 5 }]]) {
    const s = await sessionOf(worldDef([PAD], { x: 0, y: 0, z: NEAR - 3, yaw: 0 }), tuning ? { tuning } : undefined);
    const { body, controller: ctl } = s._physics;
    body.setLinvel({ x: 0, y: 0, z: v }, true);
    body.setAngvel({ x: 0.3, y: -0.4, z: 0.2 }, true);
    runUntil(s, () => ctl.launched, FULL, TICK_HZ * 3);
    assert.ok(ctl.launched, `${v} m/s ${JSON.stringify(tuning)}`);
    // right after the launch tick: the launch velocity plus one tick of gravity
    const lv = body.linvel();
    near(lv.x, want.x, 1e-3, 'x'); near(lv.y, want.y, 1e-3, 'y'); near(lv.z, want.z, 1e-3, 'z');
    s.dispose();
  }
});

test('launch: a custom-tuned car is launched the same way and flies the same flight', async () => {
  const std = await flight(30);
  // power 4, top speed 2: the same drag as the standard car (drag scales with power / top speed^2), grip irrelevant in the air
  const tuned = await flight(30, { tuning: { power: 4, topSpeed: 2, grip: 4 } });
  assert.equal(tuned.ctl.launches, 1);
  near(tuned.launch.z, std.launch.z, 0.5);
  near(tuned.apex, std.apex, 0.02);
  near(tuned.landing.z, std.landing.z, 0.5);
  near(tuned.landing.t, std.landing.t, 1.5 * DT);
  // another tuning has its own drag, so only a little difference downrange
  const other = await flight(30, { tuning: { power: 3, topSpeed: 2 } });
  assert.equal(other.ctl.launches, 1);
  near(other.landing.z, std.landing.z, 1.5);
  for (const r of [std, tuned, other]) r.s.dispose();
});

test('launch: fires once per arrival; parked on the pad nothing happens; it re-arms after the car has been clear of it for launchRearm', async () => {
  // a 2 m/s hop straight up: the car comes back down on the pad 0.4 s later, before it re-arms
  const hop = box({ pos: [0, 0.05, 20], size: [12, 0.1, 12], launch: [0, 2, 0] });
  const s = await session([hop], { x: 0, y: 0, z: 5, yaw: 0 });
  const ctl = s._physics.controller;
  runUntil(s, () => ctl.launches > 0, input({ throttle: 0.4 }), TICK_HZ * 5);
  assert.equal(ctl.launches, 1);
  assert.ok(Math.hypot(s.car.vel.x, s.car.vel.z) < 0.1, 'all of its own speed is gone');
  run(s, TICK_HZ * 3, NONE);
  assert.equal(ctl.launches, 1, 'landing back on it within launchRearm does not fire it again');
  assert.ok(s.car.wheelsOnGround === 4 && Math.abs(s.car.speed) < 0.1, 'parked, its front wheels on the pad');
  // drive off the far edge, out to 40 m, and back onto it in reverse: a new arrival
  runUntil(s, (x) => x.car.pos.z > 32, FULL, TICK_HZ * 5);
  assert.equal(ctl.launches, 1, 'driving across and off it does not fire it');
  runUntil(s, (x) => x.car.speed < 0.3, input({ brake: 1 }), TICK_HZ * 5);
  run(s, TICK_HZ, NONE);
  runUntil(s, () => ctl.launches > 1, input({ brake: 1 }), TICK_HZ * 6); // brake held at rest = reverse
  assert.equal(ctl.launches, 2, 'backing onto it again fires it again');
  s.dispose();

  // a 6 m/s pop straight up: 1.2 s in the air, longer than launchRearm, so each landing on it fires it again
  const pop = box({ pos: [0, 0.05, 20], size: [12, 0.1, 12], launch: [0, 6, 0] });
  const t = await session([pop], { x: 0, y: 0, z: 10, yaw: 0 });
  const tc = t._physics.controller;
  runUntil(t, () => tc.launches > 0, input({ throttle: 0.5 }), TICK_HZ * 5);
  run(t, TICK_HZ * 5, NONE);
  console.log(`  a pad that throws the car straight up 1.8 m: ${tc.launches} launches in 5 s`);
  assert.ok(tc.launches >= 4, `fires on every landing: ${tc.launches}`);
  assert.ok(STUNT_CAR.launchRearm < 1.2);
  t.dispose();
});

test('launch: a car spawned on a pad is not launched, in free roam or a timed run, until it drives off and back on', async () => {
  const pad = box({ pos: [0, 0.05, 0], size: [12, 0.1, 12], launch: [0, 10, 10] });
  for (const timed of [false, true]) {
    const def = timed ? timedDef([pad], { pos: [0, 2, 200], size: [10, 4, 2] }, { x: 0, y: 0.1, z: 0, yaw: 0 }) : worldDef([pad], { x: 0, y: 0.1, z: 0, yaw: 0 });
    const s = await sessionOf(def, { timed });
    const ctl = s._physics.controller;
    run(s, TICK_HZ * (timed ? 5 : 2), NONE);
    assert.equal(ctl.launches, 0, `${timed ? 'timed' : 'free'}: parked on it`);
    near(s.car.pos.y, 0.1, 0.03, 'resting on the pad');
    // drive off it slowly, stop 10 m past it, back onto it
    runUntil(s, (x) => x.car.pos.z > 12, input({ throttle: 0.3 }), TICK_HZ * 8);
    assert.equal(ctl.launches, 0, 'driving off it does nothing');
    runUntil(s, (x) => x.car.speed < 0.3, input({ brake: 1 }), TICK_HZ * 5);
    run(s, TICK_HZ / 2, NONE);
    runUntil(s, () => ctl.launches > 0, input({ brake: 1 }), TICK_HZ * 8);
    assert.equal(ctl.launches, 1, 'backing onto it fires it');
    s.dispose();
  }
});

test('launch: the pad\'s sides and underside do nothing special', async () => {
  // a 2 m tall launch block driven into square: a wall, no launch
  const wall = { shape: 'box', pos: [0, 1, 30], size: [12, 2, 1], launch: [0, 30, 0] };
  const s = await session([wall], { x: 0, y: 0, z: 10, yaw: 0 });
  const ctl = s._physics.controller;
  const ev = run(s, TICK_HZ * 3, FULL);
  assert.equal(ctl.launches, 0, 'side face');
  assert.ok(s.car.pos.z < 30 && s.car.pos.y < 0.5, 'stopped against it, on the ground');
  assert.ok(ev.some((e) => e.type === 'impact'));
  s.dispose();
  // upside down under a launch slab: the wheel rays (pointing up) meet its underside
  const slab = { shape: 'box', pos: [0, 1.25, 0], size: [10, 0.5, 10], launch: [0, 30, 0] };
  const u = await sessionOf(worldDef([slab], { x: 0, y: 0, z: 0, yaw: 0 }));
  const { body, controller: uc } = u._physics;
  const q = quatFromEulerYXZ(0, 0, Math.PI);
  body.setTranslation({ x: 0, y: STUNT_CAR.carHeight + 0.01, z: 0 }, true);
  body.setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }, true);
  run(u, TICK_HZ, NONE);
  assert.ok(uc.wheels.some((w) => w.contact), 'the wheel rays reach the slab');
  assert.equal(uc.launches, 0, 'underside');
  near(u.car.pos.y, STUNT_CAR.carHeight, 0.1, 'still on its roof under it');
  u.dispose();
  // a car rolling along the side of a low pad (the chassis against its edge, the wheels beside it): nothing
  const strip = { shape: 'box', pos: [2, 0.05, 30], size: [1, 0.1, 40], launch: [0, 30, 0] };
  const r = await session([strip], { x: -0.3, y: 0, z: 5, yaw: 0 });
  run(r, TICK_HZ * 2, input({ throttle: 0.5 }));
  assert.equal(r._physics.controller.launches, 0, 'beside it, wheels off it');
  r.dispose();
});

test('launch: the body turns to face the launch, upright and level, even arriving crooked; air control works after it', async () => {
  // arrive 0.5 rad off the launch heading (+z)
  const r = await flight(20, { yaw: 0.5, x: -3 });
  const { s, ctl } = r;
  assert.equal(ctl.launches, 1);
  assert.ok(Math.abs(wrap(r.launch.yaw - 0.5)) < 0.1, 'crooked at the launch');
  s.dispose();
  // follow a crooked arrival tick by tick
  const t = await sessionOf(worldDef([PAD], { x: -3, y: 0, z: NEAR - 4, yaw: 0.5 }));
  const tc = t._physics.controller;
  t._physics.body.setLinvel({ x: 20 * Math.sin(0.5), y: 0, z: 20 * Math.cos(0.5) }, true);
  runUntil(t, () => tc.launched, FULL, TICK_HZ * 2);
  run(t, Math.round(STUNT_CAR.launchAlignTime * TICK_HZ) + 1, NONE);
  assert.equal(tc.aligning, 0, 'aligned within launchAlignTime');
  near(wrap(t.car.yaw), 0, 0.02, 'facing the launch');
  near(t.car.pitch, 0, 0.02, 'level');
  near(t.car.roll, 0, 0.02, 'upright');
  // then the usual air control: steering yaws it
  const y0 = t.car.yaw;
  run(t, 40, input({ steer: -1 }));
  assert.ok(t.car.yaw - y0 > 0.2, `steer left yaws left in the air: ${t.car.yaw - y0}`);
  t.dispose();
  // a pad turned a quarter about y throws toward +x
  const turned = box({ pos: [0, 0.05, NEAR + 6], size: [12, 0.1, 6], rot: [0, 90, 0], launch: [0, 12, 20] }); // 6 m along x, 12 m along z, from NEAR
  const q = await flight(15, { blocks: [turned] });
  assert.equal(q.ctl.launches, 1);
  assert.ok(q.landing.x > 40 && Math.abs(q.landing.z - q.launch.z) < 1, `landed toward +x: ${JSON.stringify(q.landing)}`);
  near(wrap(q.s.car.yaw - Math.PI / 2), 0, 0.05, 'and facing it');
  q.s.dispose();
});

test('launch: the accelerator held through a launch does not pitch the car; a fresh press does; landing gives a land event and no new event type', async () => {
  const held = await flight(25, { air: () => FULL, approach: () => FULL });
  const pitchHeld = Math.max(-held.pitch[0], held.pitch[1]);
  assert.ok(held.landing, 'landed');
  assert.ok(pitchHeld < 0.05, `held through: no pitch (${pitchHeld})`);
  assert.ok(held.ev.some((e) => e.type === 'land' && e.airTime > 2), 'a land event after the flight');
  const types = new Set(['impact', 'land', 'countdown', 'go', 'finish']);
  assert.ok(held.ev.every((e) => types.has(e.type)), 'only the contract\'s events');
  held.s.dispose();
  // released at the launch, then pressed: the nose lifts as usual
  const fresh = await flight(25, { air: (t) => (t > 0.8 && t < 1.0 ? FULL : NONE), approach: () => FULL });
  assert.ok(fresh.pitch[0] < -0.5, `a fresh press lifts the nose: ${fresh.pitch[0]}`);
  fresh.s.dispose();
});

test('launch: deterministic (two runs through pads give identical states)', async () => {
  const blocks = [PAD, box({ pos: [0, 0.05, 100], size: [12, 0.1, 6], launch: [3, 10, 15] })];
  const a = await session(blocks, { x: 0, y: 0, z: 0, yaw: 0.1 });
  const b = await session(blocks, { x: 0, y: 0, z: 0, yaw: 0.1 });
  const drive = (i) => input({ throttle: i % 300 < 200 ? 1 : 0, steer: Math.sin(i / 70) * 0.3 });
  run(a, TICK_HZ * 12, drive);
  run(b, TICK_HZ * 12, drive);
  assert.ok(a._physics.controller.launches >= 1);
  assert.equal(snapshot(a), snapshot(b));
  a.dispose(); b.dispose();
});

// ── worlds without launch blocks move exactly as before ──

test('worlds without launch blocks are unchanged: STUNT_SIM_VERSION still 4, both fixtures replay to their times, the playground fingerprint matches', async () => {
  assert.equal(STUNT_SIM_VERSION, 4, 'launch pads do not bump the stunt sim version');
  for (const [id, url] of [['playground', FIXTURE_URL], ['spires', SPIRES_FIXTURE_URL]]) {
    const ref = JSON.parse(readFileSync(url, 'utf8'));
    const rep = replayRun(createStuntWorld(WORLDS.find((d) => d.id === id)), ref);
    assert.ok(rep.finished && rep.time === ref.time, `${id}: recorded ${ref.time}, replayed ${rep.time}`);
  }
  assert.equal(await playgroundHash(), PLAYGROUND_HASH_BEFORE_LAUNCH, 'a scripted playground drive, hashed before launch pads existed');
});
