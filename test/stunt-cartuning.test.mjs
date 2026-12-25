// Stunt mode, sim version 3: player-selected car power and top speed
// (CarTuning, src/sim/tuning.js; createStuntSession opts.tuning; StuntRun.tuning).
// Measurements: accelTime and flatOut in test/helpers/stunt-measure.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStuntWorld } from '../src/stunt/world.js';
import { loadPhysics, createStuntSession } from '../src/stunt/session.js';
import { replayRun } from '../src/stunt/replay.js';
import { STANDARD_TUNING, STANDARD_TOP_SPEED_MS } from '../src/sim/tuning.js';
import { WORLDS } from '../src/stunt/worlds/index.js';
import { accelTime, flatOut } from './helpers/stunt-measure.mjs';
import { NONE, FULL, input, run, snapshot, scriptedInput, timedDef, sessionOf, worldDef } from './helpers/stunt-harness.mjs';

const f2 = (x) => x.toFixed(2);
const KMH100 = 100 / 3.6;
const MAX = Object.freeze({ power: 5, topSpeed: 5 });
const finite = (c) => [c.pos.x, c.pos.y, c.pos.z, c.vel.x, c.vel.y, c.vel.z, c.yaw, c.pitch, c.roll, c.speed].every(Number.isFinite);

// The standard top speed as this car measures it (drag equilibrium on the plain).
let stdTop = null;
async function standardTop() {
  if (stdTop === null) stdTop = (await flatOut(STANDARD_TUNING, 60)).top;
  return stdTop;
}

test('tuning: the standard tuning is bit-identical to no tuning (and bad values normalise to it)', async () => {
  const blocks = [
    { shape: 'ramp', pos: [0, 0.5, 40], size: [10, 1, 6] },
    { shape: 'box', pos: [20, 0.15, 60], size: [8, 0.3, 8], bounce: 0.9 },
    { shape: 'box', pos: [-30, 2, 80], size: [1, 4, 30], bounce: 0.9 },
  ];
  const sessions = [
    await sessionOf(worldDef(blocks)),
    await sessionOf(worldDef(blocks), { tuning: STANDARD_TUNING }),
    await sessionOf(worldDef(blocks), { tuning: { power: 1, topSpeed: 1 } }),
    await sessionOf(worldDef(blocks), { tuning: { power: 'x', topSpeed: undefined } }),
    await sessionOf(worldDef(blocks), { tuning: { power: 1.1, topSpeed: 0.9 } }), // snaps to 1
  ];
  for (let i = 0; i < 3000; i++) {
    for (const s of sessions) s.step(scriptedInput(i));
    if (i % 50 === 0) for (const s of sessions.slice(1)) assert.equal(snapshot(s), snapshot(sessions[0]), `tick ${i}`);
  }
  for (const s of sessions) assert.deepEqual(s.exportRun().tuning, { power: 1, topSpeed: 1 });
});

test('tuning: 0-100 km/h time scales with 1 / power (not capped by traction)', async () => {
  const t1 = await accelTime(STANDARD_TUNING);
  const rows = [];
  for (const p of [0.5, 2, 4]) {
    const t = await accelTime({ power: p, topSpeed: 1 });
    rows.push(`power ${p}: ${f2(t)} s`);
    const ratio = t1 / t;
    assert.ok(Math.abs(ratio / p - 1) < 0.2, `power ${p}: ${t} s vs ${t1} s (x${ratio})`);
  }
  console.log(`  0-100 km/h: standard ${f2(t1)} s; ${rows.join(', ')}`);
  assert.ok((await accelTime({ power: 4, topSpeed: 1 })) < 1.2, 'power 4: about a second');
  // the maximum car
  const tMax = await accelTime(MAX);
  console.log(`  0-100 km/h at power 5, top speed 5: ${f2(tMax)} s`);
  assert.ok(tMax < 1);
});

test('tuning: top speed is the multiplier times the standard car\'s, whatever the power', async () => {
  const std = await standardTop();
  console.log(`  standard car: ${f2(std)} m/s (${f2(std * 3.6)} km/h; STANDARD_TOP_SPEED_MS ${STANDARD_TOP_SPEED_MS})`);
  assert.ok(Math.abs(std / STANDARD_TOP_SPEED_MS - 1) < 0.03);
  const cases = [
    [{ power: 1, topSpeed: 0.5 }, 60],
    [{ power: 4, topSpeed: 0.5 }, 30],
    [{ power: 1, topSpeed: 2 }, 90],
    [{ power: 4, topSpeed: 2 }, 40],
    [{ power: 5, topSpeed: 5 }, 60],
    [{ power: 2.5, topSpeed: 5 }, 120],
  ];
  const tops = {};
  for (const [tuning, secs] of cases) {
    const r = await flatOut(tuning, secs);
    tops[`${tuning.power}/${tuning.topSpeed}`] = r.top;
    console.log(`  power ${tuning.power}, top speed ${tuning.topSpeed}: ${f2(r.top)} m/s (${f2(r.top / std)} x standard), within 1 % of it after ${f2(r.within1pc)} s; body height ${f2(r.minY)}..${f2(r.maxY)} m`);
    assert.ok(Math.abs(r.top / (std * tuning.topSpeed) - 1) < 0.03, `${JSON.stringify(tuning)}: ${r.top}`);
    // on the springs at ride height the whole way: nothing bottoms out or floats
    assert.ok(r.minY > -0.05 && r.maxY < 0.05, `${JSON.stringify(tuning)}: body height ${r.minY}..${r.maxY}`);
  }
  // power does not change the top speed
  assert.ok(Math.abs(tops['1/0.5'] / tops['4/0.5'] - 1) < 0.01);
  assert.ok(Math.abs(tops['1/2'] / tops['4/2'] - 1) < 0.01);
  assert.ok(Math.abs(tops['5/5'] / tops['2.5/5'] - 1) < 0.01);
});

test('tuning: a low-power car with a high top speed gets there', async () => {
  const std = await standardTop();
  const r = await flatOut({ power: 0.5, topSpeed: 5 }, 210);
  console.log(`  power 0.5, top speed 5: ${f2(r.top)} m/s after 210 s (${f2(r.top / (5 * std))} of its top speed)`);
  assert.ok(r.top > 0.97 * 5 * std, `${r.top}`);
});

test('tuning: no tunnelling at 275 m/s through a 0.5 m wall or a 0.25 m floor', async () => {
  // a wall, head-on and at an angle
  for (const yaw of [0, 0.5]) {
    const s = await sessionOf(worldDef([{ shape: 'box', pos: [0, 2, 100], size: [200, 4, 0.5] }], { x: 0, y: 0, z: 0, yaw }), { tuning: MAX });
    s._physics.body.setLinvel({ x: Math.sin(yaw) * 275, y: 0, z: Math.cos(yaw) * 275 }, true);
    for (let i = 0; i < 240; i++) {
      s.step(FULL);
      assert.ok(finite(s.car), `tick ${i}`);
      assert.ok(s.car.pos.z < 100 - 0.25 - 0.5, `through the wall at ${yaw} rad: ${JSON.stringify(s.car.pos)}`);
    }
    s.dispose();
  }
  // a floor 50 m up: straight down onto it, and diving at it
  for (const [down, fwd] of [[275, 0], [137.5, 238], [47.8, 270.8]]) {
    const s = await sessionOf(worldDef([{ shape: 'box', pos: [0, 50, 300], size: [60, 0.25, 700] }], { x: 0, y: 75, z: 0, yaw: 0 }), { tuning: MAX });
    s._physics.body.setLinvel({ x: 0, y: -down, z: fwd }, true);
    for (let i = 0; i < 240; i++) {
      s.step(NONE);
      assert.ok(finite(s.car), `tick ${i}`);
      if (s.car.pos.z < 640) assert.ok(s.car.pos.y > 50 - 0.125 - 0.4, `through the floor (${down} down, ${fwd} along): ${JSON.stringify(s.car.pos)}`);
    }
    s.dispose();
  }
});

test('tuning: flat out across open ground at the maximum settings stays finite, on its wheels and steerable', async () => {
  const s = await sessionOf(worldDef([]), { tuning: MAX });
  let vMax = 0, air = 0, maxRoll = 0, minY = Infinity, maxY = -Infinity;
  const yaw0 = { at: 0, yaw: 0 };
  for (let i = 0; i < 120 * 60; i++) {
    // 25 s flat out in a straight line, then weaving at half lock, then a hard turn and the brakes
    let inp = FULL;
    if (i > 120 * 25) inp = input({ throttle: 1, steer: 0.5 * Math.sin((i - 120 * 25) / 120) });
    if (i > 120 * 45) inp = input({ throttle: 1, steer: -1 });
    if (i > 120 * 52) inp = input({ brake: 1, steer: 0.3 });
    if (i === 120 * 45) Object.assign(yaw0, { yaw: s.car.yaw });
    s.step(inp);
    const c = s.car;
    assert.ok(finite(c), `tick ${i}`);
    vMax = Math.max(vMax, Math.hypot(c.vel.x, c.vel.z));
    if (c.wheelsOnGround < 3) air++;
    maxRoll = Math.max(maxRoll, Math.abs(c.roll));
    minY = Math.min(minY, c.pos.y); maxY = Math.max(maxY, c.pos.y);
    assert.ok(!c.flipped, `flipped at tick ${i}`);
  }
  const std = await standardTop();
  console.log(`  maximum car flat out: ${f2(vMax)} m/s; ${air} ticks on fewer than 3 wheels; body height ${f2(minY)}..${f2(maxY)} m; most roll ${f2(maxRoll)} rad`);
  assert.ok(vMax > 0.97 * 5 * std);
  assert.equal(air, 0, 'never off its wheels');
  assert.ok(minY > -0.1 && maxY < 0.1 && maxRoll < 0.15);
});

test('tuning: at speed the car turns and stays pointed along its path (no spin from half lock)', async () => {
  for (const tuning of [{ power: 5, topSpeed: 2 }, MAX]) {
    const s = await sessionOf(worldDef([]), { tuning });
    const v0 = 0.95 * STANDARD_TOP_SPEED_MS * tuning.topSpeed;
    s._physics.body.setLinvel({ x: 0, y: 0, z: v0 }, true);
    let maxSlide = 0;
    for (let i = 0; i < 120 * 6; i++) {
      s.step(input({ throttle: 1, steer: i < 360 ? -0.5 : 0.5 }));
      const c = s.car;
      const slide = Math.abs(Math.atan2(Math.sin(c.yaw - Math.atan2(c.vel.x, c.vel.z)), Math.cos(c.yaw - Math.atan2(c.vel.x, c.vel.z))));
      if (Math.hypot(c.vel.x, c.vel.z) > 20) maxSlide = Math.max(maxSlide, slide);
    }
    const c = s.car;
    console.log(`  ${JSON.stringify(tuning)} from ${f2(v0)} m/s, 3 s at half lock each way: heading ${f2(c.yaw)} rad, travel ${f2(Math.atan2(c.vel.x, c.vel.z))} rad, most slide ${f2(maxSlide)} rad, ${f2(Math.hypot(c.vel.x, c.vel.z))} m/s`);
    assert.ok(maxSlide < 0.15, `slide ${maxSlide}`);
    assert.ok(c.wheelsOnGround === 4 && !c.flipped);
  }
});

test('tuning: a custom-car run records its tuning and replays exactly; tuning matters', async () => {
  const tuning = { power: 3, topSpeed: 2.5 };
  const def = timedDef();
  const s = await sessionOf(def, { timed: true, tuning });
  let i = 0;
  while (s.phase !== 'finished' && i < 120 * 30) s.step(input({ throttle: 1, steer: 0.04 * Math.sin(i++ / 50) }));
  const r = JSON.parse(JSON.stringify(s.exportRun()));
  assert.deepEqual(r.tuning, tuning);
  const world = createStuntWorld(def);
  assert.equal(replayRun(world, r).time, s.result.time);
  const asStandard = replayRun(world, { ...r, tuning: undefined });
  assert.ok(asStandard.time === null || asStandard.time > s.result.time + 0.3, 'the tuning is what made it fast');
  // the session normalises what it records
  const n = await sessionOf(def, { tuning: { power: 2.1, topSpeed: 9 } });
  assert.deepEqual(n.exportRun().tuning, { power: 2, topSpeed: 5 });
});

test('tuning: an old-style run without tuning replays as the standard car', async () => {
  const def = timedDef();
  const s = await sessionOf(def, { timed: true });
  let i = 0;
  while (s.phase !== 'finished' && i < 120 * 30) s.step(input({ throttle: 1, steer: 0.04 * Math.sin(i++ / 50) }));
  const r = s.exportRun();
  assert.deepEqual(r.tuning, { power: 1, topSpeed: 1 });
  const { tuning, ...old } = r;
  assert.equal(replayRun(createStuntWorld(def), old).time, s.result.time);
  // and on the playground, with a long scripted drive
  await loadPhysics();
  const pg = createStuntWorld(WORLDS.find((d) => d.id === 'playground'));
  const a = createStuntSession(pg);
  run(a, 2400, scriptedInput);
  const ra = a.exportRun();
  delete ra.tuning;
  assert.deepEqual(replayRun(pg, ra), { finished: false, time: null, ticks: 2400 });
});
