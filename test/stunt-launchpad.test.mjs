// Stunt mode, sim version 4: launchpads (blocks with `bounce`) are surfaces
// to drive on. Driven onto, across, braked and parked on, a pad behaves like
// an ordinary block; only a LANDING (a wheel touching down while the car
// closes on the pad faster than STUNT_CAR.padLandingSpeed) bounces the car,
// and no rebound leaves faster than STUNT_CAR.bounceMaxOut. Bouncy walls
// (sides taller than kerbHeight) reflect the car as before. The drive-on kick
// of sim version 3 is off (padKick). See BlockDef.bounce in src/contracts.d.ts
// and the "bounce" tunables in src/stunt/car.js. Measurements:
// test/helpers/stunt-measure.mjs (playgroundPads, padDriveOn, padLanding, padBounces).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STUNT_CAR } from '../src/stunt/session.js';
import { WORLDS } from '../src/stunt/worlds/index.js';
import { padDriveOn, padLanding, padBounces, playgroundPads, playgroundGrid } from './helpers/stunt-measure.mjs';
import { NONE, input, session, sessionAt, run } from './helpers/stunt-harness.mjs';

const f2 = (x) => x.toFixed(2);
const P = Math.PI;
/** Highest the body may rise above the pad tops while driving over them, m: a small hop, nothing like a launch. */
const HOP = 0.15;
/** Share of the ticks over the pads (after the first quarter second) with three or more wheels down. */
const ON_WHEELS = 0.9;

const pg = WORLDS.find((d) => d.id === 'playground');

// ── the player's report, on the playground's own 3 x 3 grid ──
//
// Sim version 3 (0.3 m pads, every touch a landing, a kick on arrival), as
// measured on this grid (ticks with the car's centre over it; of those, after
// the first quarter second, how many on three or more wheels; highest body y):
//   W held from a 30 m run-up (arrives at 20 m/s):  86 ticks, 0 of 56 on its wheels, up to 1.24 m
//   W held from 12 m (12.5 m/s):                   141 ticks, 0 of 111, up to 1.25 m
//   8 m/s held:                                    218 ticks, 0 of 188, bobbing 0.4..1.26 m
//   4 m/s held:                                    437 ticks, 0 of 407, up to 1.29 m
//   8 m/s, brake over the pads:                    rose to 3.32 m and left the grid
//   4 m/s, brake over the pads:                    rose to 3.37 m and left the grid
// (the player's own counts: 86 / 0, 130 / 0, 318 / 0, 716 / 28, 3.3 m, on its roof).
const PLAYER_CASES = [
  ['W held from a 30 m run-up', { runUp: 30 }],
  ['W held from a 12 m run-up', { runUp: 12 }],
  ['8 m/s held', { speed: 8 }],
  ['4 m/s held', { speed: 4 }],
  ['8 m/s, then brake over the pads', { speed: 8, brake: true }],
  ['4 m/s, then brake over the pads', { speed: 4, brake: true }],
];

test("pads: the player's cases on the playground's grid: on its wheels, not launched, no bounces; braking stops it on the pads", async () => {
  const g = playgroundGrid();
  assert.ok(g.height <= 0.12, `the playground's pads are low enough that a wheel over a gap still reaches the ground (${g.height} m)`);
  for (const [name, opts] of PLAYER_CASES) {
    const r = await playgroundPads(opts);
    console.log(`  ${name}: arrives at ${f2(r.arrive)} m/s, ${r.over} ticks over the pads, ${r.onWheels} of ${r.counted} on 3+ wheels (${Math.round(r.share * 100)} %), at most ${f2(r.hop)} m above the pads, ${r.bounces} bounces${opts.brake ? `, stopped on the pads: ${r.stoppedOnPads}` : ''}`);
    const what = `${name}: ${JSON.stringify(r)}`;
    assert.ok(r.over > 0 && r.counted > 0, `${what}: never over the pads`);
    assert.ok(r.share >= ON_WHEELS, `${what}: off its wheels`);
    assert.ok(r.hop < HOP, `${what}: launched`);
    assert.equal(r.bounces, 0, `${what}: bounced`);
    assert.equal(r.kicks, 0, `${what}: kicked`);
    assert.ok(r.upright, `${what}: not upright`);
    if (opts.brake) assert.ok(r.stoppedOnPads, `${what}: did not stop on the pads`);
    else assert.ok(r.leftGrid, `${what}: did not drive across`);
  }
});

test('pads: driven onto from each side, diagonally, in reverse and steering on them, the car stays on its wheels', async () => {
  const cases = [
    ['northward', { speed: 8 }],
    ['southward', { speed: 8, heading: P }],
    ['eastward', { speed: 8, heading: P / 2 }],
    ['westward', { speed: 8, heading: -P / 2, back: 5 }], // the bouncy wall is 7 m east of the grid
    ['diagonally from the south-east', { speed: 8, heading: -0.6, back: 15 }],
    ['diagonally from the south-west', { speed: 12, heading: 0.6, back: 10 }],
    ['off the centre line', { speed: 10, lateral: 2.5 }],
    ['in reverse, northward', { speed: 6, reverse: true }],
    ['in reverse, eastward', { speed: 6, reverse: true, heading: P / 2 }],
    ['steering hard left on the pads', { speed: 8, steer: -1 }],
    ['steering right on the pads at 15 m/s', { speed: 15, steer: 0.6 }],
    ['in reverse, braking on the pads', { speed: 6, reverse: true, brake: true }],
  ];
  for (const [name, opts] of cases) {
    const r = await playgroundPads(opts);
    const what = `${name}: ${JSON.stringify(r)}`;
    assert.ok(r.counted > 0 && r.share >= ON_WHEELS && r.hop < HOP && r.bounces === 0 && r.upright, what);
    if (opts.brake) assert.ok(r.stoppedOnPads, `${what}: did not stop on the pads`);
    console.log(`  ${name}: ${Math.round(r.share * 100)} % on 3+ wheels, hop ${f2(r.hop)} m`);
  }
});

test(`pads: crossing the grid at 2..55 m/s never lifts the car more than ${HOP} m above the pads`, async () => {
  for (const [dirName, heading, back] of [['northward', 0, 30], ['eastward', P / 2, 30]]) {
    const row = [];
    for (const v of [2, 5, 10, 20, 35, 55]) {
      const r = await playgroundPads({ speed: v, heading, back, seconds: Math.max(20, 60 / v) });
      row.push(r.hop);
      assert.ok(r.leftGrid && r.hop < HOP && r.bounces === 0 && r.share >= ON_WHEELS && r.upright, `${dirName} at ${v} m/s: ${JSON.stringify(r)}`);
    }
    console.log(`  ${dirName} at 2, 5, 10, 20, 35, 55 m/s: highest ${row.map(f2).join(', ')} m above the pads`);
  }
});

test('pads: a 0.3 m pad driven onto at 2..55 m/s from any side is exactly an ordinary 0.3 m block (no bounce, no kick)', async () => {
  // padDriveOn: a 6 x 10 m pad, 0.3 m tall, 25 m ahead, the speed held. The
  // whole run (every number it reports) equals the same block without bounce.
  const approaches = [
    ['head-on', { angleDeg: 0 }],
    ['from the side', { angleDeg: 90 }],
    ['diagonally', { angleDeg: 45 }],
    ['in reverse', { reverse: true }],
    ['in reverse, at an angle', { angleDeg: 30, reverse: true }],
  ];
  for (const [name, opts] of approaches) {
    for (const v of [2, 5, 10, 20, 35, 55]) {
      const plain = await padDriveOn(0, v, opts);
      for (const b of [0.9, 1.65]) {
        const r = await padDriveOn(b, v, opts);
        const what = `bounce ${b} ${name} at ${v} m/s`;
        assert.deepEqual(r, plain, `${what}: differs from an ordinary block`);
        assert.ok(r.reached && r.bounces === 0 && r.kicks === 0 && r.minAlong > -0.5, `${what}: ${JSON.stringify(r)}`);
      }
    }
  }
  assert.equal(STUNT_CAR.padKick, false, 'the drive-on kick is off');
});

test('pads: parked on a pad the car stays put; it pulls away without a hop', async () => {
  // on the playground's grid, in the middle pad
  const g = playgroundGrid();
  const s = await sessionAt(pg, { x: 25, y: g.top, z: -35, yaw: 0.3 });
  run(s, 120);
  const p0 = { ...s.car.pos };
  run(s, 120 * 10);
  const moved = Math.hypot(s.car.pos.x - p0.x, s.car.pos.y - p0.y, s.car.pos.z - p0.z);
  assert.ok(moved < 0.01 && Math.hypot(s.car.vel.x, s.car.vel.z) < 0.01, `parked: moved ${moved} m`);
  let maxY = -Infinity, low = 0, n = 0, bounces = 0;
  for (let i = 0; i < 120 * 3; i++) {
    s.step(input({ throttle: 0.6 }));
    const c = s.car;
    if (s._physics.controller.bounced) bounces++;
    if (c.pos.x > g.minX && c.pos.x < g.maxX && c.pos.z > g.minZ && c.pos.z < g.maxZ) {
      maxY = Math.max(maxY, c.pos.y);
      n++;
      if (c.wheelsOnGround < 3) low++;
    }
  }
  console.log(`  parked 10 s: moved ${moved.toExponential(1)} m; pulled away: ${n} ticks over the pads, ${low} on fewer than 3 wheels, at most ${f2(maxY - g.top)} m above them`);
  assert.ok(n > 0 && low === 0 && bounces === 0 && maxY - g.top < HOP);
  // parked from the start on a bounce 0.9 and a 1.65 pad: no creep
  for (const b of [0.9, 1.65]) {
    const p = await session([{ shape: 'box', pos: [0, 0.05, 0], size: [10, 0.1, 10], bounce: b }], { x: 0, y: 0.1, z: 0, yaw: 0.3 });
    run(p, 120);
    const q0 = { ...p.car.pos };
    run(p, 120 * 10);
    const d = Math.hypot(p.car.pos.x - q0.x, p.car.pos.y - q0.y, p.car.pos.z - q0.z);
    assert.ok(d < 0.01 && p._physics.controller.kicks === 0, `bounce ${b}: moved ${d}`);
  }
});

test('pads: the landing threshold: a drop closing below padLandingSpeed is caught by the springs, a faster one bounces', async () => {
  const v = STUNT_CAR.padLandingSpeed;
  // the wheels reach about maxTravelDown below ride height: a fall of h above
  // that closes at sqrt(2 g h)
  const below = (0.8 * v * v) / (2 * 9.81) + STUNT_CAR.maxTravelDown;
  const above = (1.3 * v * v) / (2 * 9.81) + STUNT_CAR.maxTravelDown;
  const lo = await padBounces(0.9, below, 4);
  const hi = await padBounces(0.9, above, 4);
  console.log(`  padLandingSpeed ${v} m/s: dropped ${f2(below)} m: ${lo.bounces} bounces; dropped ${f2(above)} m: ${hi.bounces} bounce(s), up ${f2(hi.apexes[0] ?? 0)} m`);
  assert.equal(lo.bounces, 0);
  assert.ok(lo.settled);
  assert.ok(hi.bounces >= 1);
});

test('pads: landing from above rebounds to about bounce^2 x drop; tilted landings do not flip the car', async () => {
  for (const b of [0.5, 0.9]) {
    const row = [];
    for (const h of [2, 4, 8]) {
      const r = await padLanding(b, h);
      row.push(r.apex);
      const ideal = b * b * h;
      assert.ok(Math.abs(r.apex - ideal) < 0.2 + 0.1 * ideal, `bounce ${b} from ${h} m: ${r.apex} vs ${ideal}`);
    }
    console.log(`  landing on a 0.3 m pad, bounce ${b}: rebound ${row.map(f2).join(', ')} m from 2, 4, 8 m`);
  }
  const level = (await padLanding(0.9, 8)).apex;
  for (const pitch of [-20, 20]) {
    for (const v of [0, 20]) {
      const r = await padLanding(0.9, 8, v, pitch);
      assert.ok(!r.flipped && Math.abs(r.apex / level - 1) < 0.05, `pitch ${pitch} at ${v} m/s: ${JSON.stringify(r)} vs ${level}`);
    }
  }
});

test('pads: a car bouncing on a bounce 0.9 pad with no input settles onto its wheels', async () => {
  for (const [h, maxBounces] of [[2, 8], [4, 12], [8, 16]]) {
    const r = await padBounces(0.9, h, 30);
    console.log(`  bounce 0.9 from ${h} m: ${r.bounces} bounces (${r.apexes.map(f2).join(', ')} m), the last at ${f2(r.lastBounce)} s, then at rest on its wheels: ${r.settled}`);
    assert.ok(r.settled, `from ${h} m: did not settle`);
    assert.ok(r.bounces >= 2 && r.bounces <= maxBounces, `from ${h} m: ${r.bounces} bounces`);
    // each rebound lower than the last: it dies away
    for (let i = 1; i < r.apexes.length; i++) assert.ok(r.apexes[i] < r.apexes[i - 1], `${r.apexes}`);
  }
});

test('pads: on a pad with bounce above 1 the bounces grow, then level off at the rebound cap', async () => {
  const cap = STUNT_CAR.bounceMaxOut;
  const ideal = (cap * cap) / (2 * 9.81); // drag takes a little off this
  for (const b of [1.65, 1.2]) {
    const r = await padBounces(b, 2, b > 1.5 ? 80 : 180);
    const tail = r.apexes.slice(-4);
    const lo = Math.min(...tail), hi = Math.max(...tail);
    console.log(`  bounce ${b} from 2 m: ${r.apexes.slice(0, 6).map((x) => x.toFixed(1)).join(', ')} ... levels off at ${lo.toFixed(1)}..${hi.toFixed(1)} m (bounceMaxOut ${cap} m/s: ${ideal.toFixed(1)} m without drag)`);
    assert.ok(r.apexes[1] > r.apexes[0] && r.apexes[2] > r.apexes[1], 'grows at first');
    assert.ok(tail.length === 4 && hi - lo < 1 && hi < ideal + 1 && lo > 0.8 * ideal, `levels off: ${r.apexes}`);
  }
});

test('bouncy walls still reflect the car; an ordinary wall of the same size does not', async () => {
  const hit = async (bounce, height) => {
    const wall = { shape: 'box', pos: [0, height / 2, 30.5], size: [20, height, 1], ...(bounce ? { bounce } : {}) };
    const s = await session([wall]);
    s._physics.body.setLinvel({ x: 0, y: 0, z: 15 }, true);
    let back = 0;
    for (let i = 0; i < 120 * 4; i++) {
      s.step(NONE);
      back = Math.min(back, s.car.vel.z);
    }
    s.dispose();
    return -back;
  };
  const bouncy = await hit(0.9, 4);
  const plain = await hit(0, 4);
  const lowBouncy = await hit(0.9, 0.3);
  console.log(`  square into a wall at 15 m/s: bounce 0.9 wall throws it back at ${f2(bouncy)} m/s, an ordinary wall ${f2(plain)} m/s, a 0.3 m bouncy kerb ${f2(lowBouncy)} m/s`);
  // 13.21 m/s in sim version 3 as well
  assert.ok(Math.abs(bouncy - 13.21) < 0.01, `bouncy wall: ${bouncy}`);
  assert.ok(plain < 3, `ordinary wall: ${plain}`);
  assert.ok(lowBouncy < 0.5, `a pad's side is a kerb: ${lowBouncy}`);
  // the face height that makes a wall: just above kerbHeight it reflects
  const justWall = await hit(0.9, STUNT_CAR.kerbHeight + 0.5);
  assert.ok(justWall > 0.5 * 15, `a ${STUNT_CAR.kerbHeight + 0.5} m bouncy face: ${justWall}`);
  // and sideways: glancing a bouncy wall at 30 degrees throws the car off it
  const s = await session([{ shape: 'box', pos: [-10.5, 2, 100], size: [1, 4, 200], bounce: 0.9 }], { x: 0, y: 0, z: 0, yaw: -P / 6 });
  s._physics.body.setLinvel({ x: -15 * Math.sin(P / 6), y: 0, z: 15 * Math.cos(P / 6) }, true);
  let away = 0;
  for (let i = 0; i < 120 * 3; i++) { s.step(NONE); away = Math.max(away, s.car.vel.x); }
  console.log(`  glancing a bouncy wall at 30 degrees, 15 m/s: thrown off it at ${f2(away)} m/s`);
  assert.ok(away > 0.6 * 15 * Math.sin(P / 6), `sideways: ${away}`);
});

test('pads: deterministic', async () => {
  const a = await playgroundPads({ speed: 8, steer: -0.5 });
  const b = await playgroundPads({ speed: 8, steer: -0.5 });
  assert.deepEqual(a, b);
  const c = await padBounces(1.65, 2, 20);
  const d = await padBounces(1.65, 2, 20);
  assert.deepEqual(c, d);
});

