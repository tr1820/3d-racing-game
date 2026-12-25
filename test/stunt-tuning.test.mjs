// Stunt mode, milestone 6: handling targets (air control, landings, bounce,
// walls, quarter-pipe), self-righting, and the new car-state fields
// groundNormal and cameraBoom. Measurements live in helpers/stunt-measure.mjs;
// `node test/helpers/stunt-measure.mjs` prints them all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STUNT_CAR } from '../src/stunt/session.js';
import {
  bigRampFlight, bigRampFlip, airResponse, dropLanding, downslopeLanding, bounceApex, bounceDriving,
  wallHit, quarterPipe,
} from './helpers/stunt-measure.mjs';
import { DT, NONE, FULL, input, session, run, runUntil, hspeed } from './helpers/stunt-harness.mjs';

const f2 = (x) => x.toFixed(2);

// ── air control ──

test('air control: a full flip and a full barrel roll off the big ramp, landing on the wheels', async () => {
  const free = await bigRampFlight(NONE);
  const yaw = await bigRampFlight(input({ steer: -1 }));
  const flip = await bigRampFlip('pitch');
  const roll = await bigRampFlip('roll');
  console.log(`  big ramp at ${f2(free.takeoffSpeed)} m/s: ${f2(free.airtime)} s of air; full steer turns ${f2(yaw.turned.yaw)} rad in it; scripted backflip ${f2(flip.turned)} rad, barrel roll ${f2(roll.turned)} rad`);
  assert.ok(free.airtime > 1.5, 'a long jump');
  assert.ok(yaw.turned.yaw > 2 * Math.PI, 'more than a full turn is available in the airtime');
  for (const [name, r] of [['backflip', flip], ['barrel roll', roll]]) {
    assert.ok(Math.abs(r.turned - 2 * Math.PI) < 0.4, `${name}: turned ${r.turned}`);
    assert.ok(r.upright && !r.flipped && r.wheels === 4, `${name} lands on its wheels`);
  }
});

test('air control: easy to hold level (no input keeps the car steady, a tap is a small nudge that dies away)', async () => {
  const free = await bigRampFlight(NONE);
  console.log(`  big ramp, no input: pitch ${f2(free.turned.pitch)}, yaw ${f2(free.turned.yaw)}, roll ${f2(free.turned.roll)} rad turned in the air`);
  assert.ok(free.turned.pitch < 0.2 && free.turned.yaw < 0.1 && free.turned.roll < 0.1);
  for (const [name, inp] of [['pitch', input({ throttle: 1 })], ['yaw', input({ steer: -1 })], ['roll', input({ steer: -1, handbrake: true })]]) {
    const r = await airResponse(inp, name, 0.25, 0.5);
    console.log(`  0.25 s tap of ${name}: ${f2(r.peak)} rad/s, ${f2(r.after)} rad/s half a second after release`);
    assert.ok(r.peak > 1 && r.peak < 2.5, `${name} peak ${r.peak}`);
    assert.ok(r.after < 0.4 * r.peak, `${name} leftover spin ${r.after}`);
  }
  // the handbrake turns steer from yaw into roll
  const yawWithHb = await airResponse(input({ steer: -1, handbrake: true }), 'yaw', 0.25, 0);
  assert.ok(yawWithHb.peak < 0.05, 'no yaw from steer with the handbrake held');
});

// ── landings ──

test('landing: a wheels-down 5 m drop sticks and is steerable within a quarter second', async () => {
  for (const forward of [0, 15]) {
    const r = await dropLanding(5, forward);
    console.log(`  5 m drop at ${forward} m/s: rose ${(r.rebound * 100).toFixed(1)} cm after touchdown, ${r.offTicks} ticks off the ground, under 3 wheels until ${f2(r.wheelsDownAfter)} s, steering bites after ${f2(r.steerAfter)} s`);
    assert.ok(r.rebound < 0.06, `rebound ${r.rebound} m`);
    assert.ok(r.offTicks <= 3, `${r.offTicks} ticks airborne again`);
    assert.ok(r.wheelsDownAfter <= 0.25 && r.steerAfter <= 0.25);
  }
  const hard = await dropLanding(10, 0);
  assert.ok(hard.rebound < 0.06 && hard.offTicks <= 3, `10 m drop: ${JSON.stringify(hard)}`);
});

test('landing on a downslope keeps nearly all the speed along the slope', async () => {
  for (const [v, a] of [[20, 15], [20, 25], [30, 20]]) {
    const r = await downslopeLanding(v, a);
    console.log(`  off a ledge at ${v} m/s onto a ${a} degree downslope: kept ${(r.kept * 100).toFixed(1)} % of the speed along the slope (${f2(r.before)} -> ${f2(r.after)} m/s)`);
    assert.ok(r.ok && r.kept > 0.88, `kept ${r.kept}`);
  }
});

// ── bounce ──

test('bounce: height scales smoothly with bounce and drop, and does not depend on how the car is tilted', async () => {
  const heights = [2, 4, 6, 8, 10, 12];
  let prevRow = null;
  for (const b of [0.3, 0.5, 0.7, 0.9]) {
    const row = [];
    for (const h of heights) row.push((await bounceApex(b, h)).apex);
    console.log(`  bounce ${b}: rebound ${row.map(f2).join(', ')} m from drops of ${heights.join(', ')} m`);
    // monotonic in drop height and close to b^2 h (plus the ~0.1 m the car rises
    // on its springs before the wheels leave the pad)
    for (let i = 1; i < row.length; i++) assert.ok(row[i] > row[i - 1], `bounce ${b}: ${row}`);
    row.forEach((x, i) => {
      const ideal = b * b * heights[i];
      assert.ok(Math.abs(x - ideal) < 0.2 + 0.1 * ideal, `bounce ${b}, ${heights[i]} m: ${x} vs ${ideal}`);
    });
    if (prevRow) row.forEach((x, i) => assert.ok(x > prevRow[i], 'more bounce, higher'));
    prevRow = row;
  }
  // tilted and moving: the same height within 5 %, never flipped
  const level = (await bounceApex(0.9, 8)).apex;
  const seen = [];
  for (const pitch of [-20, -10, 10, 20]) {
    for (const v of [0, 10, 20, 30]) {
      const r = await bounceApex(0.9, 8, v, pitch);
      seen.push(r.apex);
      assert.ok(!r.flipped, `flipped at pitch ${pitch}, ${v} m/s`);
      assert.ok(Math.abs(r.apex / level - 1) < 0.05, `pitch ${pitch}, ${v} m/s: ${r.apex} vs ${level}`);
    }
  }
  console.log(`  bounce 0.9 from 8 m, pitched -20..20 degrees at 0..30 m/s: ${f2(Math.min(...seen))}..${f2(Math.max(...seen))} m (level ${f2(level)} m)`);
});

test('bounce: driving off a ledge onto a pad gives the same launch at any approach speed', async () => {
  const speeds = [10, 15, 20, 25, 30, 35];
  const row = [];
  for (const v of speeds) row.push((await bounceDriving(0.9, v)).apex);
  const mean = row.reduce((a, b) => a + b, 0) / row.length;
  console.log(`  off a 3 m ledge onto bounce 0.9 at ${speeds.join(', ')} m/s: ${row.map(f2).join(', ')} m`);
  for (const x of row) assert.ok(Math.abs(x / mean - 1) < 0.1, `${row}`);
});

// ── walls and the quarter-pipe ──

test('walls: a glancing hit scrubs some speed and deflects; a square hit stops the car; nothing flips', async () => {
  const kept = [];
  for (const a of [10, 20, 30, 45, 90]) {
    const r = await wallHit(a);
    kept.push(r.kept);
    console.log(`  ${a} degrees at 25 m/s: kept ${Math.round(r.kept * 100)} % of the speed, heading after ${f2(r.heading)} rad, most roll ${f2(r.maxRoll)} rad`);
    assert.ok(r.hit && !r.flipped && r.upright && r.maxRoll < 0.3, `${a} degrees: ${JSON.stringify(r)}`);
    if (a <= 30) assert.ok(Math.abs(r.heading) < 0.15, 'deflected along the wall');
  }
  assert.ok(kept[0] > 0.85 && kept[1] > 0.75 && kept[2] > 0.6, `glancing: ${kept}`);
  assert.ok(kept[4] < 0.25, `square: ${kept[4]}`);
  for (let i = 1; i < kept.length; i++) assert.ok(kept[i] < kept[i - 1] + 0.02, 'steeper hits keep less');
});

test('quarter-pipe: up and back down on the wheels, straight or at an angle, then it steers', async () => {
  for (const yaw of [0, 0.2]) {
    for (const v of [12, 16, 20]) {
      const r = await quarterPipe(v, 0, yaw);
      assert.ok(r.back && r.upright, `${v} m/s at ${yaw} rad: ${JSON.stringify(r)}`);
    }
  }
  const r = await quarterPipe(20);
  console.log(`  playground quarter-pipe at 20 m/s: up to ${f2(r.maxY)} m, back down upright at ${f2(r.speed)} m/s`);
});

// ── self-righting ──

/** A car resting on its roof (on the plain unless blocks are given), settled for `settle` s. */
async function onRoof(settle = 3, blocks = []) {
  const s = await session(blocks, { x: 0, y: 2, z: 0, yaw: 0 });
  const { body } = s._physics;
  body.setTranslation({ x: 0, y: 3, z: 0 }, true);
  body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true); // rolled 180 degrees
  run(s, Math.round(settle * 120));
  return s;
}

test('self-righting: a car on its roof is back on its wheels within two seconds of pressing the accelerator, where it was', async () => {
  const s = await onRoof();
  assert.ok(s.car.flipped, 'resting on its roof');
  const p0 = { ...s.car.pos };
  const t = runUntil(s, (x) => x.car.wheelsOnGround === 4 && Math.abs(x.car.roll) < 0.2 && Math.abs(x.car.pitch) < 0.2, FULL, 120 * 3);
  run(s, 30, NONE);
  const moved = Math.hypot(s.car.pos.x - p0.x, s.car.pos.z - p0.z);
  console.log(`  roof -> wheels in ${(t * DT).toFixed(2)} s, ${moved.toFixed(2)} m from where it lay`);
  assert.ok(t > 0 && t * DT < 2, `${t * DT} s`);
  assert.equal(s.car.flipped, false);
  assert.ok(moved < 3, 'not a teleport');
});

test('self-righting: only after the car has been flipped for a second', async () => {
  const s = await onRoof(0);
  assert.ok(runUntil(s, (x) => x.car.flipped, NONE, 120 * 3) > 0, 'comes to rest on its roof');
  run(s, 108, FULL); // the accelerator held for 0.9 s of being flipped: not yet
  assert.equal(s._physics.controller.recovering, 0, 'not yet');
  assert.ok(s.car.flipped);
  run(s, 24, FULL); // past a second: it goes
  assert.ok(s._physics.controller.recovering > 0, 'started');
});

test('self-righting: never while moving or in the air', async () => {
  // sliding on its roof
  const s = await onRoof();
  s._physics.body.setLinvel({ x: 0, y: 0, z: 8 }, true);
  let started = false;
  for (let i = 0; i < 60; i++) {
    s.step(FULL);
    if (s._physics.controller.recovering > 0 && hspeed(s.car) > STUNT_CAR.flippedSpeed) started = true;
  }
  assert.equal(started, false, 'not while sliding');
  // upside down in the air
  const a = await session([], { x: 0, y: 200, z: 0, yaw: 0 });
  a._physics.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true);
  for (let i = 0; i < 240; i++) {
    a.step(FULL);
    assert.equal(a._physics.controller.recovering, 0, `tick ${i}`);
  }
});

test('self-righting can be switched off', async () => {
  const saved = STUNT_CAR.selfRighting;
  STUNT_CAR.selfRighting = false;
  try {
    const s = await onRoof();
    run(s, 120 * 3, FULL);
    assert.ok(s.car.flipped, 'still on its roof');
  } finally {
    STUNT_CAR.selfRighting = saved;
  }
});

// ── groundNormal and cameraBoom ──

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: expected ${b}, got ${a}`);

test('groundNormal: straight up over the plain, the slope of a ramp, the tilt of a rotated block', async () => {
  const flat = await session();
  flat.step(NONE);
  assert.deepEqual(flat.car.groundNormal, { x: 0, y: 1, z: 0 });
  // a ramp 4 m high over 20 m, rising toward +z: normal (0, cos a, -sin a)
  const a = Math.atan2(4, 20);
  const r = await session([{ shape: 'ramp', pos: [0, 2, 0], size: [10, 4, 20] }], { x: 0, y: 20, z: 0, yaw: 0 });
  r.step(NONE);
  const n = r.car.groundNormal;
  near(n.x, 0, 1e-4, 'ramp x'); near(n.y, Math.cos(a), 1e-4, 'ramp y'); near(n.z, -Math.sin(a), 1e-4, 'ramp z');
  near(Math.hypot(n.x, n.y, n.z), 1, 1e-6, 'unit');
  // a box tilted 20 degrees about z (rot [0, 0, 20]): its top normal is (-sin 20, cos 20, 0)
  const b = (20 * Math.PI) / 180;
  const t = await session([{ shape: 'box', pos: [0, 2, 0], size: [10, 1, 10], rot: [0, 0, 20] }], { x: 0, y: 20, z: 0, yaw: 0 });
  t.step(NONE);
  const m = t.car.groundNormal;
  near(m.x, -Math.sin(b), 1e-4, 'tilted x'); near(m.y, Math.cos(b), 1e-4, 'tilted y'); near(m.z, 0, 1e-4, 'tilted z');
  // and it updates while driving onto the ramp
  const d = await session([{ shape: 'ramp', pos: [0, 2, 30], size: [10, 4, 20] }]);
  let onRamp = null;
  for (let i = 0; i < 120 * 6 && !onRamp; i++) {
    d.step(FULL);
    if (d.car.pos.z > 25 && d.car.pos.z < 35) onRamp = { ...d.car.groundNormal };
  }
  assert.ok(onRamp && Math.abs(onRamp.y - Math.cos(a)) < 1e-3, `on the ramp: ${JSON.stringify(onRamp)}`);
});

test('cameraBoom: 1 in the open, shorter with a wall or a low ceiling behind the car, never below 0.15', async () => {
  const open = await session();
  open.step(NONE);
  assert.equal(open.car.cameraBoom, 1);
  // spawn state is cast too
  assert.equal((await session()).car.cameraBoom, 1);
  // a wall 4 m behind the car (the car faces +z, the camera sits toward -z)
  const w = await session([{ shape: 'box', pos: [0, 3, -4.5], size: [20, 6, 1] }]);
  w.step(NONE);
  // the boom runs from (0, 1, 0) toward (0, 3.3, -8.5): it meets the wall face z = -4 at 4 / 8.5 of the way
  const L = Math.hypot(8.5, 2.3);
  const expectWall = (4 / 8.5) * 1 - STUNT_CAR.cameraBoomMargin / L;
  near(w.car.cameraBoom, expectWall, 0.01, 'wall');
  // a low ceiling over the road behind the car: its underside 2.6 m up, from 2 m behind onward
  const c = await session([{ shape: 'box', pos: [0, 3.1, -12], size: [20, 1, 20] }]);
  c.step(NONE);
  // the boom rises from 1 m to 3.3 m over 8.5 m: it reaches 2.6 m at 1.6 / 2.3 of the way
  near(c.car.cameraBoom, 1.6 / 2.3 - STUNT_CAR.cameraBoomMargin / L, 0.01, 'ceiling');
  // an overhang 1.3 m up starting just behind the car (0.1 m over its roof): the minimum
  const tight = await session([{ shape: 'box', pos: [0, 1.8, -10.75], size: [20, 1, 18.5] }]);
  tight.step(NONE);
  near(tight.car.cameraBoom, STUNT_CAR.cameraBoomMin, 1e-9, 'tight');
  // the plain does not count: a car sitting low with the boom pointing down still reads 1
  const flat = await session();
  run(flat, 120, FULL);
  assert.equal(flat.car.cameraBoom, 1);
  console.log(`  cameraBoom: open 1, wall 4 m behind ${f2(w.car.cameraBoom)}, ceiling 2.6 m up ${f2(c.car.cameraBoom)}, overhang at the bumper ${f2(tight.car.cameraBoom)}`);
});

test('cameraBoom follows cameraYaw', async () => {
  // a wall 4.5 m to the +x side of the car
  const s = await session([{ shape: 'box', pos: [5, 3, 0], size: [1, 6, 40] }], { x: 0, y: 0, z: 0, yaw: -Math.PI / 2 });
  s.step(NONE);
  // facing -x, the camera sits toward +x: 4.5 m to the wall face of 8.5 m
  assert.ok(s.car.cameraBoom < 0.6, `${s.car.cameraBoom}`);
  const t = await session([{ shape: 'box', pos: [5, 3, 0], size: [1, 6, 40] }], { x: 0, y: 0, z: 0, yaw: Math.PI / 2 });
  t.step(NONE);
  assert.equal(t.car.cameraBoom, 1, 'facing the wall, the camera is clear behind');
});
