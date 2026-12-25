// Stunt mode, milestone 5: timed runs (countdown, clock, finish box), trigger
// neutrality, and the physical invariants from the milestone list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COUNTDOWN_SECONDS } from '../src/sim/constants.js';
import { segmentEntersBox } from '../src/stunt/session.js';
import { createStuntWorld } from '../src/stunt/world.js';
import {
  DT, TICK_HZ, NONE, FULL, BRAKE, input, run, runUntil, hspeed, snapshot, scriptedInput,
  worldDef, timedDef, sessionOf,
} from './helpers/stunt-harness.mjs';

const COUNTDOWN_TICKS = COUNTDOWN_SECONDS * TICK_HZ;
const carJSON = (s) => JSON.stringify(s.car);

/** Step through the countdown with `inp`; returns the events. */
function countdown(s, inp = NONE) {
  return run(s, COUNTDOWN_TICKS, inp);
}

/** Drive flat out until the finish (or maxTicks). Returns { ticks, events }. */
function driveToFinish(s, inp = FULL, maxTicks = 120 * 30) {
  const events = [];
  const ticks = runUntil(s, (x) => x.phase === 'finished', inp, maxTicks, events);
  return { ticks, events };
}

test('timed: countdown events 3, 2, 1, then GO; the car is held and input ignored', async () => {
  const s = await sessionOf(timedDef(), { timed: true });
  assert.equal(s.timed, true);
  assert.equal(s.phase, 'countdown');
  assert.equal(s.countdown, COUNTDOWN_SECONDS);
  assert.equal(s.time, 0);
  assert.equal(s.result, null);
  assert.deepEqual(s.drainEvents(), [{ type: 'countdown', n: 3 }], 'the first is queued at creation');
  const start = carJSON(s);
  const seen = [];
  for (let i = 1; i <= COUNTDOWN_TICKS; i++) {
    s.step(FULL); // ignored
    for (const e of s.drainEvents()) seen.push({ tick: i, ...e });
    if (i < COUNTDOWN_TICKS) {
      assert.equal(s.phase, 'countdown');
      assert.ok(Math.abs(s.countdown - (COUNTDOWN_TICKS - i) * DT) < 1e-12);
      assert.equal(s.time, 0);
      assert.equal(carJSON(s), start, `held at rest on the spawn (tick ${i})`);
    }
  }
  assert.deepEqual(seen, [{ tick: 120, type: 'countdown', n: 2 }, { tick: 240, type: 'countdown', n: 1 }, { tick: 360, type: 'go' }]);
  assert.equal(s.phase, 'running');
  assert.equal(s.countdown, 0);
  assert.equal(s.time, 0, 'the clock starts at GO');
  assert.equal(carJSON(s), start, 'GO tick does not move the car');
  // the clock counts ticks from GO
  run(s, 240, FULL);
  assert.equal(s.time, 240 * DT);
  assert.ok(s.car.pos.z > 5, 'driving now');
  assert.equal(s.phase, 'running');
});

test('timed: the finish fires exactly once; phase, result, event and time agree; sub-tick time', async () => {
  const s = await sessionOf(timedDef(), { timed: true });
  s.drainEvents();
  countdown(s);
  s.drainEvents();
  const { ticks, events } = driveToFinish(s);
  assert.ok(ticks > 0, 'finished');
  const fin = events.filter((e) => e.type === 'finish');
  assert.equal(fin.length, 1);
  assert.equal(s.phase, 'finished');
  assert.deepEqual(s.result, { time: fin[0].time });
  assert.equal(s.time, fin[0].time);
  // within the last tick, and not on a tick boundary
  assert.ok(s.time > (ticks - 1) * DT && s.time <= ticks * DT, `${s.time} in tick ${ticks}`);
  assert.notEqual(s.time / DT, Math.round(s.time / DT), 'interpolated, not a multiple of DT');
  // the time stays frozen and no second finish comes
  const frozen = s.time;
  const after = run(s, 120 * 10, FULL);
  assert.equal(after.filter((e) => e.type === 'finish').length, 0);
  assert.equal(s.time, frozen);
  assert.equal(s.result.time, frozen);
  assert.equal(s.phase, 'finished');
});

test('timed: the entry time interpolates the centre-of-mass segment against the box face exactly', async () => {
  const s = await sessionOf(timedDef(), { timed: true });
  countdown(s);
  const { body } = s._physics;
  let before = null;
  let after = null;
  let n = 0;
  while (s.phase !== 'finished' && n < 120 * 30) {
    before = body.worldCom();
    s.step(FULL);
    after = body.worldCom();
    n++;
  }
  // the near face of the box is the plane z = 59
  const f = (59 - before.z) / (after.z - before.z);
  assert.ok(f > 0 && f <= 1);
  const expected = (n - 1 + f) * DT;
  assert.ok(Math.abs(s.result.time - expected) < 1e-12, `${s.result.time} vs ${expected}`);
});

test('timed: one tick of delay at the start shows in the time with sub-tick precision', async () => {
  const a = await sessionOf(timedDef(), { timed: true });
  countdown(a);
  driveToFinish(a);
  const b = await sessionOf(timedDef(), { timed: true });
  countdown(b);
  b.step(NONE); // one tick late
  driveToFinish(b);
  const d = b.result.time - a.result.time;
  console.log(`  finish ${a.result.time.toFixed(6)} s vs ${b.result.time.toFixed(6)} s one tick late: +${(d / DT).toFixed(4)} ticks`);
  // the late car spent its extra tick settling at the spawn: the difference is DT,
  // up to the tiny physical difference that tick made
  assert.ok(Math.abs(d - DT) < 0.1 * DT, `difference ${d}`);
  assert.notEqual(a.result.time / DT, Math.round(a.result.time / DT));
  assert.notEqual(b.result.time / DT, Math.round(b.result.time / DT));
});

test('timed: after the finish the input is ignored and the car is braked to rest', async () => {
  const s = await sessionOf(timedDef(), { timed: true });
  countdown(s);
  driveToFinish(s);
  const v0 = hspeed(s.car);
  assert.ok(v0 > 15, `finished at ${v0} m/s`);
  run(s, 120 * 4, input({ throttle: 1, steer: -1 })); // ignored
  assert.ok(hspeed(s.car) < 0.05, `at rest: ${hspeed(s.car)}`);
  assert.equal(s.car.throttle, 0);
  assert.equal(s.car.brake, 0);
  assert.ok(Math.abs(s.car.pos.x) < 0.1, 'did not steer');
  const p = { ...s.car.pos };
  run(s, 120 * 2, FULL);
  assert.ok(Math.hypot(s.car.pos.x - p.x, s.car.pos.z - p.z) < 0.01, 'stays put');
});

test('timed: respawn starts the run over (mid-run, and after the finish)', async () => {
  const def = timedDef();
  const fresh = await sessionOf(def, { timed: true });
  const s = await sessionOf(def, { timed: true });
  s.drainEvents();
  countdown(s);
  run(s, 300, FULL);
  s.respawn();
  const check = () => {
    assert.equal(s.phase, 'countdown');
    assert.equal(s.countdown, COUNTDOWN_SECONDS);
    assert.equal(s.time, 0);
    assert.equal(s.result, null);
    assert.equal(snapshot(s), snapshot(fresh));
    assert.deepEqual(s.drainEvents(), [{ type: 'countdown', n: 3 }]);
    assert.deepEqual(s.exportRun().inputs, []);
  };
  check();
  countdown(s);
  driveToFinish(s);
  const t1 = s.result.time;
  s.respawn();
  check();
  countdown(s);
  driveToFinish(s);
  assert.equal(s.result.time, t1, 'the same run after a respawn gives the same time');
});

test('free roam is unchanged: timed false, or a world without a finish', async () => {
  for (const [def, opts] of [[timedDef(), undefined], [timedDef(), { timed: false }], [worldDef(), { timed: true }]]) {
    const s = await sessionOf(def, opts);
    assert.equal(s.timed, false);
    assert.equal(s.phase, 'free');
    assert.equal(s.countdown, 0);
    assert.equal(s.result, null);
    assert.deepEqual(s.drainEvents(), []);
    const ev = run(s, 120 * 8, FULL); // through the finish box if there is one
    assert.equal(s.time, 120 * 8 * DT);
    assert.ok(s.car.pos.z > 100, 'drove through');
    assert.equal(ev.filter((e) => ['countdown', 'go', 'finish'].includes(e.type)).length, 0);
    assert.equal(s.phase, 'free');
    assert.equal(s.result, null);
    s.respawn();
    assert.deepEqual(s.drainEvents(), []);
    assert.equal(s.phase, 'free');
  }
});

test('trigger neutrality: a timed and a free session move bit-identically from GO', async () => {
  // a finish box on a winding path over a kicker
  const blocks = [{ shape: 'ramp', pos: [0, 0.5, 40], size: [10, 1, 6] }, { shape: 'box', pos: [30, 1, 90], size: [4, 2, 4] }];
  // the scripted path (sim version 3) crosses z = 4 near x = -75 after about 20 s
  const def = timedDef(blocks, { pos: [-76, 3, 4], size: [20, 6, 6] });
  const free = await sessionOf(def);
  const timed = await sessionOf(def, { timed: true });
  countdown(timed, scriptedInput);
  const inp = (i) => (i < 300 ? FULL : scriptedInput(i));
  let i = 0;
  for (; i < 120 * 30 && timed.phase !== 'finished'; i++) {
    free.step(inp(i));
    timed.step(inp(i));
    assert.equal(carJSON(timed), carJSON(free), `tick ${i}`);
  }
  assert.equal(timed.phase, 'finished', 'went through the finish box');
  const qa = free._physics.body.rotation();
  const qb = timed._physics.body.rotation();
  assert.deepEqual([qa.x, qa.y, qa.z, qa.w], [qb.x, qb.y, qb.z, qb.w]);
  // the box is not solid: the free car drives on through it without an impact
  const p = { ...free.car.pos };
  free.drainEvents(); // only what happens from here on (the kicker landing may have scraped the body)
  const ev = run(free, 120, FULL);
  assert.equal(ev.filter((e) => e.type === 'impact').length, 0);
  assert.ok(Math.hypot(free.car.pos.x - p.x, free.car.pos.z - p.z) > 10);
});

test('segmentEntersBox: oriented box, entry fraction, misses, starting inside', () => {
  const box = { pos: { x: 0, y: 0, z: 10 }, quat: [0, 0, 0, 1], size: { x: 2, y: 2, z: 2 } };
  assert.equal(segmentEntersBox({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 18 }, box), 0.5);
  assert.equal(segmentEntersBox({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 8 }, box), null);
  assert.equal(segmentEntersBox({ x: 5, y: 0, z: 0 }, { x: 5, y: 0, z: 18 }, box), null);
  assert.equal(segmentEntersBox({ x: 0, y: 0, z: 10 }, { x: 0, y: 0, z: 30 }, box), 0, 'already inside');
  // yawed 90 degrees: a 2 x 2 x 10 box lying along x
  const s = Math.SQRT1_2;
  const long = { pos: { x: 0, y: 0, z: 0 }, quat: [0, s, 0, s], size: { x: 2, y: 2, z: 10 } };
  assert.ok(Math.abs(segmentEntersBox({ x: 4, y: 0, z: -5 }, { x: 4, y: 0, z: 5 }, long) - 0.4) < 1e-12);
  assert.equal(segmentEntersBox({ x: 0, y: 0, z: -5 }, { x: 0, y: 0, z: -3 }, long), null);
});

// ── invariants (milestone 5) ──

test('invariant: the car comes to rest on a block and stays there', async () => {
  const s = await sessionOf(timedDef([{ shape: 'box', pos: [0, 1.5, 0], size: [8, 3, 8] }], undefined, { x: 0, y: 5, z: 0, yaw: 0.4 }), { timed: true });
  countdown(s);
  run(s, 240);
  assert.ok(Math.abs(s.car.pos.y - 3) < 0.02, `on top: ${s.car.pos.y}`);
  assert.equal(s.car.wheelsOnGround, 4);
  const p = { ...s.car.pos };
  run(s, 120 * 10);
  assert.ok(Math.hypot(s.car.pos.x - p.x, s.car.pos.y - p.y, s.car.pos.z - p.z) < 0.01, 'stays there');
  assert.ok(hspeed(s.car) < 0.01);
});

test('invariant: the car does not pass through a wall at top speed', async () => {
  const s = await sessionOf(worldDef([{ shape: 'box', pos: [0, 2, 1000], size: [60, 4, 0.5] }]));
  let vMax = 0;
  let maxZ = -Infinity;
  for (let i = 0; i < 120 * 35; i++) {
    s.step(FULL);
    vMax = Math.max(vMax, s.car.speed);
    // in front of the wall (|x| < 30): after the rebound the car may turn and
    // drive along it, side on, past its end
    if (Math.abs(s.car.pos.x) < 30) maxZ = Math.max(maxZ, s.car.pos.z);
    assert.ok(s.car.pos.z < 1000.25, `through the wall at tick ${i}: ${JSON.stringify(s.car.pos)}`);
  }
  assert.ok(vMax > 50, `reached ${vMax} m/s`);
  // the centre stays at least half the car's width (0.95 m, less a little) from the face
  assert.ok(maxZ < 999.75 - 0.8, `centre got to z = ${maxZ}`);
});

test('invariant: the car falls under gravity off an edge', async () => {
  const s = await sessionOf(worldDef([{ shape: 'box', pos: [0, 10, 0], size: [10, 20, 20] }], { x: 0, y: 20, z: 0, yaw: 0 }));
  run(s, 60);
  const accels = [];
  let prev = s.car.vel.y;
  let air = 0;
  for (let i = 0; i < 120 * 4 && s.car.pos.y > 3; i++) {
    s.step(s.car.pos.z < 12 ? input({ throttle: 0.5 }) : NONE);
    if (s.car.wheelsOnGround === 0 && ++air > 30) accels.push((s.car.vel.y - prev) / DT);
    prev = s.car.vel.y;
  }
  assert.ok(accels.length > 30, `${accels.length} ticks of free fall`);
  const g = accels.reduce((a, b) => a + b, 0) / accels.length;
  assert.ok(Math.abs(g + 9.81) < 0.3, `vertical acceleration ${g}`);
});

test('invariant: the finish fires once, even when the car sits in the box or goes through it twice', async () => {
  // a deep box: the car finishes and the auto-brake stops it inside
  const s = await sessionOf(timedDef([], { pos: [0, 2, 40], size: [10, 4, 40] }), { timed: true });
  countdown(s);
  const events = [];
  runUntil(s, (x) => x.phase === 'finished', input({ throttle: 1 }), 120 * 20, events);
  events.push(...run(s, 120 * 5));
  assert.ok(s.car.pos.z > 20 && s.car.pos.z < 60 && hspeed(s.car) < 0.05, 'sitting inside the box');
  // put it back in front of the box and send it through again
  const { body } = s._physics;
  body.setTranslation({ x: 0, y: 0.05, z: 0 }, true);
  body.setLinvel({ x: 0, y: 0, z: 30 }, true); // braked, it still gets well inside
  events.push(...run(s, 120 * 4));
  assert.ok(s.car.pos.z > 20, 'went in again');
  assert.equal(events.filter((e) => e.type === 'finish').length, 1);
  assert.equal(s.phase, 'finished');
});

test('timed sessions are deterministic', async () => {
  const def = createStuntWorld(timedDef()).def;
  const a = await sessionOf(def, { timed: true });
  const b = await sessionOf(def, { timed: true });
  for (const s of [a, b]) { countdown(s); driveToFinish(s, (i) => input({ throttle: 1, steer: 0.1 * Math.sin(i / 30) })); }
  assert.equal(a.result.time, b.result.time);
  assert.equal(snapshot(a), snapshot(b));
  assert.deepEqual(a.exportRun(), b.exportRun());
});

test('BRAKE input during the countdown does not reverse the car', async () => {
  const s = await sessionOf(timedDef(), { timed: true });
  countdown(s, BRAKE);
  assert.equal(s.car.speed, 0);
  assert.deepEqual(s.car.pos, { x: 0, y: 0, z: 0 });
});
