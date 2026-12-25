// Player tuning (CarTuning): power and top speed multipliers, the standard car
// unchanged, and soundness of the model far above the standard top speed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAR, createCar, resetCar, stepCar, attitudeOn, takeLanding, maxSteerAngle, gripAt, tuningScales } from '../src/sim/car.js';
import { createTrack } from '../src/sim/track.js';
import { createSession } from '../src/sim/session.js';
import { TRACKS } from '../src/sim/tracks/index.js';
import { STANDARD_TUNING, TUNING_RANGE, POWER_RANGE, assistGrip, timeToTopSpeed } from '../src/sim/tuning.js';
import { DT, TICK_HZ, COUNTDOWN_SECONDS } from '../src/sim/constants.js';
import { autopilotInput, openGround, runRace, testOval, turtlePoints } from './helpers/autopilot.mjs';

const G = 9.81;
const FULL = { throttle: 1, brake: 0, steer: 0, handbrake: false };
const IDLE = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const BRAKE = { throttle: 0, brake: 1, steer: 0, handbrake: false };
const MAX = { power: TUNING_RANGE.max, topSpeed: TUNING_RANGE.max };
const trackById = new Map(TRACKS.map((d) => [d.id, createTrack(d)]));
const byId = (id) => trackById.get(id);

/** Every number in a CarState, flattened with its path. */
function numbersOf(car) {
  const out = [];
  for (const [k, v] of Object.entries(car)) {
    if (v && typeof v === 'object') for (const [k2, v2] of Object.entries(v)) out.push([`${k}.${k2}`, v2]);
    else out.push([k, v]);
  }
  return out;
}
function assertFinite(car, where) {
  for (const [k, v] of numbersOf(car)) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${where}: ${k} = ${v}`);
}

/** Car on `track` at centreline distance s, on the ground, speed v along the track. */
function placeOn(track, s, v, tuning, { lateral = 0, yawOffset = 0 } = {}) {
  const car = createCar(track, tuning);
  const p = track.surfaceAt(s, lateral);
  const smp = track.sampleAt(s);
  const q = track.query(p.x, p.z, s);
  car.yaw = Math.atan2(smp.tangent.x, smp.tangent.z) + yawOffset;
  car.pos.x = p.x;
  car.pos.y = q.height;
  car.pos.z = p.z;
  car.s = q.s;
  car.lateral = q.lateral;
  car.surface = q.surface;
  car.onTrack = q.onTrack;
  const att = attitudeOn(q.normal, car.yaw);
  car.pitch = att.pitch;
  car.roll = att.roll;
  const cp = Math.cos(att.pitch);
  car.vel.x = Math.sin(car.yaw) * cp * v;
  car.vel.y = -Math.sin(att.pitch) * v;
  car.vel.z = Math.cos(car.yaw) * cp * v;
  car.speed = v;
  return car;
}

/** Full throttle on open ground from rest: 0-100 km/h time and the speed it settles at. */
function launch(tuning, surface = 'tarmac', maxSeconds = 600) {
  const ground = openGround(surface);
  const car = createCar(ground, tuning);
  let t100 = null;
  let prev = -1;
  for (let i = 1; i <= maxSeconds * TICK_HZ; i++) {
    stepCar(car, FULL, ground, DT);
    if (t100 === null && car.speed >= 100 / 3.6) t100 = i * DT;
    if (i % (10 * TICK_HZ) === 0) {
      if (Math.abs(car.speed - prev) < 1e-3) break;
      prev = car.speed;
    }
  }
  return { t100, top: car.speed, car };
}

// ---------- plumbing ----------

test('tuning plumbing: createSession normalises opts.tuning into car.tuning; createCar and resetCar take it', () => {
  const track = byId('meadow-loop');
  assert.deepEqual(createSession(track, null).car.tuning, { power: 1, topSpeed: 1 });
  assert.deepEqual(createSession(track, null, {}).car.tuning, STANDARD_TUNING);
  assert.deepEqual(createSession(track, null, { tuning: { power: 2.6, topSpeed: 9 } }).car.tuning, { power: 2.5, topSpeed: 5 });
  assert.deepEqual(createSession(track, null, { tuning: { power: 'x' } }).car.tuning, { power: 1, topSpeed: 1 });
  const car = createCar(track, { power: 3, topSpeed: 0.5 });
  assert.deepEqual(car.tuning, { power: 3, topSpeed: 0.5 });
  assert.notEqual(createCar(track).tuning, STANDARD_TUNING, 'a plain copy, not the frozen constant');
  resetCar(car, track);
  assert.deepEqual(car.tuning, { power: 3, topSpeed: 0.5 }, 'reset keeps the tuning');
  resetCar(car, track, { power: 1.5, topSpeed: 2 });
  assert.deepEqual(car.tuning, { power: 1.5, topSpeed: 2 });
});

// ---------- the standard car is unchanged ----------

for (const id of ['meadow-loop', 'highline']) {
  test(`standard tuning is bit-identical to no tuning, every tick of a race: ${id}`, () => {
    const track = byId(id);
    const a = createSession(track, null);
    const b = createSession(track, null, { tuning: STANDARD_TUNING });
    let ticks = 0;
    while (a.phase !== 'finished' && ticks < 300 * TICK_HZ) {
      a.step(autopilotInput(a.car, track));
      b.step(autopilotInput(b.car, track));
      ticks++;
      const na = numbersOf(a.car);
      const nb = numbersOf(b.car);
      assert.equal(nb.length, na.length);
      for (let i = 0; i < na.length; i++) {
        if (!Object.is(na[i][1], nb[i][1])) assert.fail(`tick ${ticks}: ${na[i][0]} ${na[i][1]} vs ${nb[i][1]}`);
      }
      const strip = (evs) => evs.map((e) => (e.type === 'finish' ? { type: 'finish', totalTime: e.result.totalTime } : e));
      assert.deepEqual(strip(b.drainEvents()), strip(a.drainEvents()));
    }
    assert.equal(b.phase, 'finished');
    assert.equal(b.result.totalTime, a.result.totalTime);
    assert.deepEqual(b.result.record.samples, a.result.record.samples);
  });
}

test('standard tuning: the known autopilot totals are unchanged', () => {
  const known = { 'meadow-loop': 96.418, 'quarry-run': 97.192, ridgeway: 96.599, highline: 100.12 };
  for (const [id, total] of Object.entries(known)) {
    const r = runRace(byId(id), null, { tuning: STANDARD_TUNING }).session.result;
    assert.equal(r.totalTime.toFixed(3), total.toFixed(3), id);
  }
});

// ---------- power and top speed ----------

test('power: 0-100 km/h time scales with 1 / power; braking is unchanged', (t) => {
  const base = launch(STANDARD_TUNING, 'tarmac', 20).t100;
  for (const power of [0.5, 2, 4]) {
    const t100 = launch({ power, topSpeed: 1 }, 'tarmac', 20).t100;
    t.diagnostic(`power ${power}: 0-100 km/h ${t100.toFixed(3)} s (standard ${base.toFixed(3)} s, ratio ${(t100 / base).toFixed(3)})`);
    assert.ok(Math.abs((t100 * power) / base - 1) < 0.2, `power ${power}: ${t100} s vs ${base / power}`);
  }
  // brakes from 100 km/h, strongest and weakest tuning alike
  for (const tuning of [MAX, { power: 0.5, topSpeed: 0.5 }]) {
    const ground = openGround();
    const car = createCar(ground, tuning);
    car.vel.z = 100 / 3.6;
    car.speed = car.vel.z;
    let ticks = 0;
    while (car.speed > 0.6 && ticks < 10 * TICK_HZ) {
      stepCar(car, BRAKE, ground, DT);
      ticks++;
    }
    const g = 100 / 3.6 / (ticks * DT) / G;
    assert.ok(g > 1.15 && g < 1.6, `${JSON.stringify(tuning)}: braking ${g} g`);
  }
});

test('topSpeed: level-tarmac top speed is the multiplier times the standard one, whatever the power', (t) => {
  const std = launch(STANDARD_TUNING).top;
  assert.ok(Math.abs(std - 55) < 1, `standard top ${std}`);
  for (const topSpeed of [0.5, 2, 5]) {
    const { top } = launch({ power: 5, topSpeed });
    t.diagnostic(`topSpeed ${topSpeed}: ${top.toFixed(2)} m/s (target ${(topSpeed * std).toFixed(2)})`);
    assert.ok(Math.abs(top / (topSpeed * std) - 1) < 0.03, `topSpeed ${topSpeed}: ${top}`);
    assert.ok(Math.abs(top / (topSpeed * 55) - 1) < 0.03);
  }
  const tops = [0.5, 1, 5].map((power) => launch({ power, topSpeed: 2 }, 'tarmac', 900).top);
  t.diagnostic(`topSpeed 2 at power 0.5 / 1 / 5: ${tops.map((x) => x.toFixed(2)).join(' / ')} m/s`);
  for (const top of tops) assert.ok(Math.abs(top / tops[2] - 1) < 0.005, `${tops}`);
});

test('a low-power car with a high top speed gets there', (t) => {
  const ground = openGround();
  const car = createCar(ground, { power: 0.5, topSpeed: 5 });
  const target = 5 * launch(STANDARD_TUNING).top;
  const marks = {};
  for (let i = 1; i <= 1500 * TICK_HZ && !marks[0.97]; i++) {
    stepCar(car, FULL, ground, DT);
    for (const m of [0.5, 0.9, 0.97]) if (!marks[m] && car.speed >= m * target) marks[m] = i * DT;
  }
  t.diagnostic(`power 0.5, topSpeed 5: 50% at ${marks[0.5]?.toFixed(0)} s, 90% at ${marks[0.9]?.toFixed(0)} s, 97% at ${marks[0.97]?.toFixed(0)} s`);
  assert.ok(marks[0.97], `reached ${car.speed} of ${target}`);
});

test('other surfaces: top speed scales by the same factor as on tarmac', (t) => {
  for (const id of ['grass', 'dirt', 'sand', 'ice']) {
    const a = launch(STANDARD_TUNING, id).top;
    const b = launch({ power: 3, topSpeed: 2.5 }, id).top;
    t.diagnostic(`${id}: standard ${a.toFixed(2)}, topSpeed 2.5 ${b.toFixed(2)} m/s`);
    assert.ok(Math.abs(b / a / 2.5 - 1) < 0.01, `${id}: ${b} vs ${a}`);
  }
});

// ---------- soundness at high speed ----------

test('max settings: a flat-out straight run reaches about 275 m/s and stays finite', () => {
  const { top, car } = launch(MAX, 'tarmac', 300);
  assertFinite(car, 'flat out');
  assert.ok(top > 0.97 * 275 && top < 1.03 * 275, `top ${top}`);
  // and half a second at 270 m/s on a real (flat) track
  const track = byId('meadow-loop');
  const c = placeOn(track, 0, 270, MAX);
  for (let i = 0; i < TICK_HZ / 2; i++) {
    stepCar(c, FULL, track, DT);
    assertFinite(c, `tick ${i}`);
  }
});

test("max settings: the car climbs Highline's ramps (and a steeper one on level ground) and is launched at the lip, not stopped", (t) => {
  const steep = testOval({ hKeys: [[0, 1]], ramps: [{ d: 150, length: 12, height: 2.2 }], straight: 400 });
  for (const track of [byId('highline'), steep]) for (const v of [60, 150, 250, 275]) {
    for (const r of track.ramps) {
      const car = placeOn(track, r.sStart - 15, v, MAX);
      let launchedAt = null;
      let landing = null;
      let minRatio = 1;
      for (let i = 0; i < 15 * TICK_HZ && !landing; i++) {
        const before = Math.hypot(car.vel.x, car.vel.y, car.vel.z);
        stepCar(car, { throttle: 0.5, brake: 0, steer: 0, handbrake: false }, track, DT);
        assertFinite(car, `${v} m/s`);
        const ground = track.query(car.pos.x, car.pos.z, car.s).height;
        assert.ok(car.pos.y >= ground - 1e-9, `below the ground by ${ground - car.pos.y}`);
        const l = takeLanding(car);
        if (launchedAt === null) {
          // up to the lip no tick loses speed (a wall would cost 30%)
          minRatio = Math.min(minRatio, Math.hypot(car.vel.x, car.vel.y, car.vel.z) / before);
          if (!car.grounded && car.s > r.sLip - 1) launchedAt = { ds: car.s - r.sLip, vy: car.vel.y, v: before };
          assert.ok(car.s < r.sLip + 5 || launchedAt, `${v} m/s: past the lip without taking off`);
        } else if (l) {
          landing = { ...l, speed: Math.hypot(car.vel.x, car.vel.y, car.vel.z), ratio: Math.hypot(car.vel.x, car.vel.y, car.vel.z) / Math.sqrt(before * before - l.impact * l.impact) };
        }
      }
      assert.ok(launchedAt, `${v} m/s, ramp at ${r.sLip.toFixed(0)}: launched`);
      t.diagnostic(
        `${track.name}, ${v} m/s, ramp ${r.height} m: took off ${launchedAt.ds.toFixed(2)} m from the lip, vy ${launchedAt.vy.toFixed(1)} m/s; ` +
          `landed after ${landing.airTime.toFixed(2)} s, impact ${landing.impact.toFixed(1)} m/s, speed ${landing.speed.toFixed(1)}`,
      );
      assert.ok(minRatio > 0.98, `${v} m/s: lost ${((1 - minRatio) * 100).toFixed(1)}% in one tick on the way up`);
      // seen at the end of the tick in which it took off: within one tick's travel past the lip
      assert.ok(launchedAt.ds > -1 && launchedAt.ds < v * DT + 0.5, `${v} m/s: took off ${launchedAt.ds} m from the lip`);
      assert.ok(launchedAt.vy > 0.08 * v, `${v} m/s: launched upward (${launchedAt.vy})`);
      assert.ok(landing.ratio > 1 - CAR.hardLandMaxLoss - 0.01, 'a landing costs at most the hard-landing cap (beyond the speed into the ground)');
    }
  }
});

test('max settings: crests and dips at 100-250 m/s, steep grass banks are slopes, landings never tunnel or spike', (t) => {
  const hills = testOval({ hKeys: [[0, 2], [100, 2], [180, 9], [260, 2], [330, 0.5], [400, 4]], straight: 500 });
  for (const v of [100, 250]) {
    const car = placeOn(hills, 20, v, MAX);
    let air = 0;
    let maxImpact = 0;
    let minRatio = 1;
    for (let i = 0; i < Math.round((450 / v) * TICK_HZ); i++) {
      const before = Math.hypot(car.vel.x, car.vel.y, car.vel.z);
      stepCar(car, FULL, hills, DT);
      assertFinite(car, `${v} m/s`);
      const ground = hills.query(car.pos.x, car.pos.z, car.s).height;
      assert.ok(car.pos.y >= ground - 1e-9, `${v} m/s: below the ground by ${ground - car.pos.y}`);
      if (!car.grounded) air++;
      const l = takeLanding(car);
      if (l) maxImpact = Math.max(maxImpact, l.impact);
      minRatio = Math.min(minRatio, Math.hypot(car.vel.x, car.vel.y, car.vel.z) / before);
    }
    t.diagnostic(`hills at ${v} m/s: ${air} ticks airborne, biggest impact ${maxImpact.toFixed(1)} m/s, worst tick speed ratio ${minRatio.toFixed(3)}`);
    assert.ok(air > 0, 'a crest at this speed throws the car');
    assert.ok(minRatio > 1 - CAR.hardLandMaxLoss - 0.01, 'no tick costs more than a hard landing');
  }
  // straight up a 1 : 1.5 grass bank onto a raised road at speed: a slope, not a wall
  const raised = testOval({ hKeys: [[0, 5]], straight: 400 });
  for (const v of [60, 150, 250]) {
    // starting just off the foot of the bank: the first tick runs straight into the slope
    const car = placeOn(raised, 100, v, MAX, { yawOffset: 1.2, lateral: 6 + 5 * 1.5 + 0.01 });
    let up = false;
    for (let i = 0; i < TICK_HZ && !up; i++) {
      const before = Math.hypot(car.vel.x, car.vel.y, car.vel.z);
      stepCar(car, FULL, raised, DT);
      assertFinite(car, 'bank');
      assert.ok(Math.hypot(car.vel.x, car.vel.y, car.vel.z) > 0.95 * before, `${v} m/s: stopped on the bank at lateral ${car.lateral}`);
      if (car.pos.y > 4.9) up = true;
    }
    assert.ok(up, `${v} m/s: climbed the bank`);
  }
});

test('max settings: Meadow Loop and Highline driven by a speed-limited autopilot credit every checkpoint in order', (t) => {
  for (const [id, maxSpeed] of [['meadow-loop', 60], ['highline', 45]]) {
    const track = byId(id);
    let maxV = 0;
    const { session, events } = runRace(track, null, {
      tuning: MAX,
      autopilot: { maxSpeed },
      onTick(s) {
        if (s.phase !== 'racing') return;
        assert.equal(s.missedCheckpoint, false);
        assertFinite(s.car, id);
        maxV = Math.max(maxV, s.car.speed);
      },
    });
    assert.equal(session.phase, 'finished');
    const C = track.checkpoints.length;
    const cps = events.filter((e) => e.type === 'checkpoint');
    assert.equal(cps.length, track.laps * C);
    cps.forEach((e, i) => {
      assert.equal(e.index, i % C);
      assert.equal(e.splitIndex, i);
      if (i > 0) assert.ok(e.time > cps[i - 1].time);
    });
    t.diagnostic(`${track.name} at max tuning, autopilot capped at ${maxSpeed} m/s: ${session.result.totalTime.toFixed(3)} s, top ${maxV.toFixed(1)} m/s`);
  }
});

// A long, flat oval whose start / finish line lies in the middle of a 3 km straight.
const L_STRAIGHT = 3000;
const longOval = (() => {
  const { points, length } = turtlePoints([{ straight: L_STRAIGHT / 2 }, { left: 300, deg: 180 }, { straight: L_STRAIGHT }, { left: 300, deg: 180 }, { straight: L_STRAIGHT / 2 }], 20);
  const cp = [0.2, 0.4, 0.6, 0.8, 1].map((k) => (k * 0.4 * L_STRAIGHT) / length); // all on the first half-straight
  return createTrack({ id: 'long-oval', name: 'Long Oval', version: 1, laps: 1, width: 12, checkpoints: cp, points: points.map((p) => ({ x: p.x, z: p.z })) });
})();

/** Session racing on longOval, the car moved to s just after the start line with speed v along the track. */
function racingAt(s, v) {
  const session = createSession(longOval, null, { tuning: MAX });
  for (let i = 0; i < COUNTDOWN_SECONDS * TICK_HZ; i++) session.step(IDLE);
  session.drainEvents();
  const car = session.car;
  const smp = longOval.sampleAt(s);
  car.pos.x = smp.pos.x;
  car.pos.z = smp.pos.z;
  car.yaw = Math.atan2(smp.tangent.x, smp.tangent.z);
  car.vel.x = smp.tangent.x * v;
  car.vel.z = smp.tangent.z * v;
  car.speed = v;
  session.step(FULL); // from the grid at s = L - 8: progress follows the wrapped change of s
  session.drainEvents();
  return session;
}

/** Signed distance of the car past the line through sample s, along the track. */
function pastLine(car, s) {
  const smp = longOval.sampleAt(s);
  return (car.pos.x - smp.pos.x) * smp.tangent.x + (car.pos.z - smp.pos.z) * smp.tangent.z;
}

test('max settings: the finish line at 250 m/s is credited with sub-tick timing, on the ground and in the air', (t) => {
  const L = longOval.length;
  for (const airborne of [false, true]) {
    const s0 = L - 150;
    // cross every intermediate checkpoint at speed on the first straight, then jump to just
    // before the finish (driving the whole lap at 250 m/s is not possible: the bends)
    const session = racingAt(1, 250);
    const cps = longOval.checkpoints.length - 1;
    for (let i = 0; i < 10 * TICK_HZ && session.nextCheckpoint.index < cps; i++) session.step(FULL);
    assert.equal(session.nextCheckpoint.isFinish, true, 'every intermediate checkpoint credited');
    session.drainEvents();
    // now jump to just before the finish line, with progress set to match
    const car = session.car;
    const smp = longOval.sampleAt(s0);
    car.pos.x = smp.pos.x;
    car.pos.z = smp.pos.z;
    car.vel.x = smp.tangent.x * 250;
    car.vel.z = smp.tangent.z * 250;
    car.vel.y = 0;
    if (airborne) {
      car.grounded = false;
      car.pos.y = 4;
      car.vel.y = 3;
    }
    session.step(FULL);
    session.drainEvents();
    session.progress = car.s; // lap 1: progress equals s; the finish is at progress L
    let expected = null;
    let finishEv = null;
    for (let i = 0; i < 2 * TICK_HZ && session.phase === 'racing'; i++) {
      const t0 = session.time;
      const d0 = pastLine(car, 0); // the finish line, s = 0
      session.step(FULL);
      const d1 = pastLine(car, 0);
      if (expected === null && d0 < 0 && d1 >= 0) {
        expected = t0 + (-d0 / (d1 - d0)) * DT;
        assert.ok(d1 - d0 > 2, `covers ${d1 - d0} m (several samples) per tick`);
        if (airborne) assert.equal(car.grounded, false, 'in the air over the line');
      }
      finishEv = session.drainEvents().find((e) => e.type === 'checkpoint' && e.isFinish) || finishEv;
    }
    assert.equal(session.phase, 'finished');
    assert.ok(finishEv && expected !== null);
    const err = Math.abs(finishEv.time - expected);
    t.diagnostic(`${airborne ? 'airborne' : 'grounded'} at 250 m/s: crossing time off by ${(err / DT).toExponential(2)} tick`);
    assert.ok(err < 0.01 * DT, `crossing time ${finishEv.time} vs ${expected}`);
    assert.equal(session.result.totalTime, finishEv.time);
  }
});

test('max settings: a fast car on a straight is never flagged as a missed checkpoint; every split is sub-tick exact', (t) => {
  for (const v of [270, 700]) {
    const session = racingAt(1, v);
    const car = session.car;
    let credited = 0;
    let worst = 0;
    for (let i = 0; i < 8 * TICK_HZ && session.nextCheckpoint.index < longOval.checkpoints.length - 1; i++) {
      const t0 = session.time;
      const target = session.nextCheckpoint.s;
      const d0 = pastLine(car, target);
      session.step(FULL);
      assert.equal(session.missedCheckpoint, false, `${v} m/s, tick ${i}`);
      assertFinite(car, `${v} m/s`);
      for (const e of session.drainEvents()) {
        if (e.type !== 'checkpoint') continue;
        const d1 = pastLine(car, target);
        worst = Math.max(worst, Math.abs(e.time - (t0 + (-d0 / (d1 - d0)) * DT)));
        credited++;
      }
    }
    t.diagnostic(`${v} m/s: ${credited} checkpoints, split error at most ${(worst / DT).toExponential(2)} tick`);
    assert.equal(credited, longOval.checkpoints.length - 1);
    assert.ok(worst < 0.01 * DT);
  }
});

test('steering stays alive far beyond 55 m/s: right direction at 200 m/s, no NaN', (t) => {
  for (const v of [60, 100, 200, 275, 500, 1000]) {
    assert.ok(maxSteerAngle(v) > 0 && Number.isFinite(maxSteerAngle(v)), `lock at ${v}`);
    assert.ok(gripAt(v) > 0 && Number.isFinite(gripAt(v)), `grip at ${v}`);
  }
  const hold = (car, v0) => Math.max(0, Math.min(1, 0.5 + (v0 - car.speed) * 0.5));
  for (const [steer, sign] of [[-1, 1], [1, -1]]) {
    const ground = openGround();
    const car = createCar(ground, MAX);
    car.vel.z = 200;
    car.speed = 200;
    for (let i = 0; i < 2 * TICK_HZ; i++) {
      stepCar(car, { throttle: hold(car, 200), brake: 0, steer, handbrake: false }, ground, DT);
      assertFinite(car, `steer ${steer}`);
    }
    const latG = Math.abs(car.yawRate) * car.speed / G;
    if (steer < 0) t.diagnostic(`200 m/s full lock: lock ${maxSteerAngle(200).toExponential(2)} rad, yaw rate ${car.yawRate.toFixed(4)} rad/s, about ${latG.toFixed(2)} g`);
    assert.ok(car.yawRate * sign > 0, `steer ${steer}: yaw rate ${car.yawRate}`);
    assert.ok(car.yaw * sign > 0.02, `steer ${steer}: yaw ${car.yaw}`);
    assert.ok(car.pos.x * sign > 1, `steer ${steer}: x ${car.pos.x}`);
    assert.ok(latG > 0.2, `still corners at ${latG} g`);
  }
  // random inputs, handbrake included, at max settings on Highline: nothing goes NaN
  const track = byId('highline');
  const car = placeOn(track, 300, 150, MAX);
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let i = 0; i < 30 * TICK_HZ; i++) {
    const input = { throttle: rnd() < 0.7 ? 1 : 0, brake: rnd() < 0.2 ? 1 : 0, steer: rnd() * 2 - 1, handbrake: rnd() < 0.05 };
    stepCar(car, input, track, DT);
    assertFinite(car, `random tick ${i}`);
  }
});

test('determinism holds for a custom tuning', () => {
  for (const [id, maxSpeed] of [['meadow-loop', undefined], ['highline', 45]]) {
    const track = byId(id);
    const tuning = { power: 2.5, topSpeed: 1.75 };
    const a = runRace(track, null, { tuning, autopilot: { maxSpeed } }).session;
    const b = runRace(track, null, { tuning, autopilot: { maxSpeed } }).session;
    assert.equal(a.phase, 'finished');
    assert.deepEqual(a.car.tuning, tuning);
    assert.equal(b.result.totalTime, a.result.totalTime);
    assert.deepEqual(b.result.splits, a.result.splits);
    assert.deepEqual(b.result.record.samples, a.result.record.samples);
    assert.deepEqual(b.car, a.car);
  }
});

// ---------- grip (grip assist) and power up to 25 ----------

/** The grip-assist tuning for top speed k: power k^2 (as lively as the standard car), grip k^2. */
const assisted = (k) => ({ power: k * k, topSpeed: k, grip: assistGrip(k) });
const speedOf = (car) => Math.hypot(car.vel.x, car.vel.z);

/**
 * A hash of every tick of a scripted drive (full throttle, steering, brakes and
 * handbrake) on Meadow Loop and Highline, plus the autopilot race totals there.
 */
function motionFingerprint(tuning) {
  let h = 0x811c9dc5 >>> 0;
  const buf = new Float64Array(1);
  const words = new Uint32Array(buf.buffer);
  const mix = (x) => {
    buf[0] = x;
    for (const w of words) h = Math.imul(h ^ w, 16777619) >>> 0;
  };
  const totals = [];
  for (const id of ['meadow-loop', 'highline']) {
    const track = byId(id);
    const car = createCar(track, tuning);
    let seed = 777;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let i = 0; i < 40 * TICK_HZ; i++) {
      const ph = Math.floor(i / 60) % 6;
      const input = { throttle: ph < 4 ? 1 : 0, brake: ph === 4 ? 1 : 0, steer: Math.sin(i / 50) * (rnd() < 0.8 ? 1 : 0.3), handbrake: ph === 5 && rnd() < 0.5 };
      stepCar(car, input, track, DT);
      for (const v of [car.pos.x, car.pos.y, car.pos.z, car.vel.x, car.vel.y, car.vel.z, car.yaw, car.yawRate, car.steerAngle, car.slip, car.pitch, car.roll]) mix(v);
    }
    const r = runRace(track, null, { tuning, autopilot: id === 'highline' ? { maxSpeed: 60 } : undefined }).session;
    totals.push(r.result ? r.result.totalTime : r.progress);
    for (const v of [r.car.pos.x, r.car.pos.z, r.car.yaw]) mix(v);
  }
  return { hash: h.toString(16), totals };
}

test('grip assist off: a custom tuning without grip moves exactly as before grip existed', () => {
  // recorded with the car model (and autopilot) from before grip was added
  const before = { hash: '888292eb', totals: [88.32471826947919, 86.89363762707353] };
  assert.deepEqual(motionFingerprint({ power: 3, topSpeed: 2 }), before);
  // and structurally: no grip means grip 1, which every grip term leaves untouched
  assert.equal(tuningScales({ power: 3, topSpeed: 2 }).grip, 1);
  assert.equal(createCar(byId('meadow-loop'), { power: 3, topSpeed: 2, grip: 1 }).tuning.grip, undefined);
  for (const v of [0, 0.5, 30, 55, 275]) {
    assert.equal(gripAt(v, 1), gripAt(v));
    assert.equal(maxSteerAngle(v, 1), maxSteerAngle(v));
  }
});

test('grip: createSession keeps the grip in car.tuning; the scales report it', () => {
  const track = byId('meadow-loop');
  assert.deepEqual(createSession(track, null, { tuning: assisted(3) }).car.tuning, { power: 9, topSpeed: 3, grip: 9 });
  const sc = tuningScales(assisted(5));
  assert.equal(sc.grip, 25);
  assert.equal(sc.standard, false);
  assert.equal(tuningScales({ power: 1, topSpeed: 1, grip: 4 }).standard, false);
  // fade stretched by sqrt(grip): k^2 grip at k times the speed
  for (const k of [2, 3, 5]) for (const v of [10, 30, 55]) assert.ok(Math.abs(gripAt(k * v, k * k) / (k * k * gripAt(v)) - 1) < 1e-12);
  for (const k of [2, 3, 5]) for (const v of [10, 30, 55]) assert.ok(Math.abs(maxSteerAngle(k * v, k * k) - maxSteerAngle(v)) < 1e-12, 'same lock at the similar speed');
});

/**
 * Drive a circle of radius R (centre at (-R, 0), a left turn from the origin)
 * at a held speed v with a pure-pursuit driver, for three laps. Returns the
 * largest radius error and slip over the last 40%.
 */
function circleRun(tuning, v, R = 60) {
  const ground = openGround();
  const car = createCar(ground, tuning);
  const g = tuning && tuning.grip ? tuning.grip : 1;
  car.vel.z = v;
  car.speed = v;
  let maxErr = 0;
  let maxSlip = 0;
  const T = (2 * Math.PI * R * 3) / v;
  for (let i = 0; i < T * TICK_HZ; i++) {
    const dx = car.pos.x + R;
    const dz = car.pos.z;
    const at = Math.atan2(dz, dx) + (6 + (0.35 * v) / Math.sqrt(g)) / R;
    const ex = -R + R * Math.cos(at) - car.pos.x;
    const ez = R * Math.sin(at) - car.pos.z;
    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);
    const alpha = Math.atan2(-(ex * -fz + ez * fx), ex * fx + ez * fz);
    const delta = Math.atan((2 * CAR.wheelbase * Math.sin(alpha)) / Math.hypot(ex, ez));
    const steer = Math.max(-1, Math.min(1, -delta / maxSteerAngle(car.speed, g)));
    const throttle = Math.max(0, Math.min(1, 0.4 + ((v - speedOf(car)) * 1.5) / Math.sqrt(g)));
    stepCar(car, { throttle, brake: 0, steer, handbrake: false }, ground, DT);
    assertFinite(car, `circle at ${v}`);
    if (i * DT > 0.6 * T) {
      maxErr = Math.max(maxErr, Math.abs(Math.hypot(dx, dz) - R));
      maxSlip = Math.max(maxSlip, car.slip);
    }
  }
  return { maxErr, maxSlip };
}
/** Highest held speed at which the circle is followed within 1.5 m. */
function cornerLimit(tuning, R = 60) {
  let lo = 5;
  let hi = 400;
  for (let i = 0; i < 14; i++) {
    const m = 0.5 * (lo + hi);
    if (circleRun(tuning, m, R).maxErr < 1.5) lo = m;
    else hi = m;
  }
  return lo;
}
/** Distance to a stop under full brakes from v0 on level tarmac. */
function stopDistance(tuning, v0) {
  const ground = openGround();
  const car = createCar(ground, tuning);
  car.vel.z = v0;
  car.speed = v0;
  for (let i = 0; i < 60 * TICK_HZ && car.speed > 0.01; i++) {
    stepCar(car, BRAKE, ground, DT);
    assertFinite(car, 'braking');
  }
  return car.pos.z;
}
/** Step steer at speed v (speed held by the throttle): the yaw-rate trace. */
function stepSteer(tuning, v, steer) {
  const ground = openGround();
  const car = createCar(ground, tuning);
  car.vel.z = v;
  car.speed = v;
  const rs = [];
  let maxSlip = 0;
  for (let i = 0; i < 3 * TICK_HZ; i++) {
    const throttle = Math.max(0, Math.min(1, 0.5 + (v - speedOf(car)) * 0.5));
    stepCar(car, { throttle, brake: 0, steer, handbrake: false }, ground, DT);
    assertFinite(car, `step steer ${steer}`);
    rs.push(car.yawRate);
    maxSlip = Math.max(maxSlip, car.slip);
  }
  const final = rs.slice(-30).reduce((a, b) => a + b) / 30;
  const peak = Math.max(...rs.map((r) => r * Math.sign(final)));
  // turning points away from the final value: one overshoot and its settle at most
  let extrema = 0;
  for (let i = 2; i < rs.length; i++) {
    if ((rs[i] - rs[i - 1]) * (rs[i - 1] - rs[i - 2]) < 0 && Math.abs(rs[i - 1] - final) > 0.02 * Math.abs(final)) extrema++;
  }
  const lastSecond = Math.max(...rs.slice(-TICK_HZ).map((r) => Math.abs(r - final))) / Math.abs(final);
  let maxAccel = 0;
  for (let i = 1; i < rs.length; i++) maxAccel = Math.max(maxAccel, Math.abs(rs[i] - rs[i - 1]) / DT);
  return { final, overshoot: peak / Math.abs(final), extrema, lastSecond, maxAccel, maxSlip };
}

test('grip assist: k times the corner speed, the standard stopping distance, no slip within the limit', (t) => {
  const stdCorner = cornerLimit(STANDARD_TUNING);
  const stdStop = stopDistance(STANDARD_TUNING, 55);
  t.diagnostic(`standard: 60 m circle at ${stdCorner.toFixed(1)} m/s, stops from 55 m/s in ${stdStop.toFixed(1)} m`);
  assert.ok(stdCorner > 28 && stdCorner < 38, `standard corner ${stdCorner}`);
  assert.ok(circleRun(STANDARD_TUNING, 0.8 * stdCorner).maxSlip < 0.1);
  for (const k of [2, 3, 5]) {
    const tuning = assisted(k);
    const corner = cornerLimit(tuning);
    const stop = stopDistance(tuning, 55 * k);
    const at80 = circleRun(tuning, 0.8 * corner);
    t.diagnostic(
      `k ${k}: 60 m circle at ${corner.toFixed(1)} m/s (${(corner / stdCorner).toFixed(2)} x standard), ` +
        `stops from ${55 * k} m/s in ${stop.toFixed(1)} m (${(stop / stdStop).toFixed(2)} x), slip at 80% ${at80.maxSlip.toFixed(3)}`,
    );
    assert.ok(Math.abs(corner / (k * stdCorner) - 1) < 0.15, `k ${k}: corner ${corner} vs ${k * stdCorner}`);
    assert.ok(Math.abs(stop / stdStop - 1) < 0.25, `k ${k}: stop ${stop} vs ${stdStop}`);
    assert.ok(at80.maxSlip < 0.1, `k ${k}: slip ${at80.maxSlip} at 80% of the limit`);
    assert.ok(at80.maxErr < 1, `k ${k}: holds the line at 80%`);
  }
});

test('grip assist: a step steer at 100 m/s settles without snapping, overshooting or oscillating', (t) => {
  for (const k of [2, 3, 5]) {
    for (const steer of [-0.5, -1, 1]) {
      const s = stepSteer(assisted(k), 100, steer);
      t.diagnostic(
        `k ${k}, steer ${steer}: yaw rate ${s.final.toFixed(3)} rad/s (${((Math.abs(s.final) * 100) / G).toFixed(1)} g), ` +
          `overshoot ${((s.overshoot - 1) * 100).toFixed(1)}%, peak yaw accel ${s.maxAccel.toFixed(1)} rad/s^2, slip ${s.maxSlip.toFixed(2)}`,
      );
      assert.ok(Math.sign(s.final) === -Math.sign(steer), 'turns the right way');
      // half lock stays within grip; full lock asks 1.3 x the grip and settles in a small slide,
      // as the standard car does at the speed with the same corner geometry (100 / k m/s)
      assert.ok(s.overshoot < (Math.abs(steer) < 1 ? 1.05 : 1.25), `overshoot ${s.overshoot}`);
      assert.ok(s.extrema <= 2, `${s.extrema} turning points: oscillates`);
      // settled: the yaw rate only follows the (throttle-held) speed in the last second
      assert.ok(s.lastSecond < 0.05, `still moving by ${s.lastSecond} in the last second`);
      assert.ok(s.maxAccel <= CAR.yawAccelMax * Math.sqrt(k) + 1e-9, `yaw accel ${s.maxAccel}`);
      if (Math.abs(steer) < 1) assert.ok(s.maxSlip < 0.1, `slip ${s.maxSlip} within grip`);
    }
  }
});

test('grip assist: abuse at low speed (full brakes, handbrake, flicks) never spins the car up or goes NaN', (t) => {
  for (const k of [1, 3, 5]) {
    for (const surface of ['tarmac', 'grass', 'ice']) {
      const ground = openGround(surface);
      const car = createCar(ground, k === 1 ? undefined : assisted(k));
      let seed = 99;
      const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
      let maxR = 0;
      for (let i = 0; i < 40 * TICK_HZ; i++) {
        const ph = Math.floor(i / (2 * TICK_HZ)) % 4;
        const input =
          ph === 0 ? { throttle: 0.2, brake: 0, steer: 1, handbrake: false }
          : ph === 1 ? { throttle: 1, brake: 0, steer: -1, handbrake: rnd() < 0.3 }
          : ph === 2 ? { throttle: 0, brake: 1, steer: 1, handbrake: true }
          : { throttle: rnd(), brake: rnd() < 0.2 ? 1 : 0, steer: rnd() * 2 - 1, handbrake: rnd() < 0.1 };
        stepCar(car, input, ground, DT);
        assertFinite(car, `k ${k} ${surface}`);
        maxR = Math.max(maxR, Math.abs(car.yawRate));
      }
      if (surface === 'tarmac') t.diagnostic(`k ${k}: largest yaw rate ${maxR.toFixed(2)} rad/s`);
      assert.ok(maxR < 6 * k, `k ${k} ${surface}: yaw rate ${maxR}`);
    }
  }
});

test('grip assist: the autopilot takes Meadow Loop and Highline with a k = 3 car faster than the standard car, on the road', (t) => {
  for (const id of ['meadow-loop', 'highline']) {
    const track = byId(id);
    const std = runRace(track, null, { tuning: STANDARD_TUNING }).session.result.totalTime;
    let maxV = 0;
    const { session, events, offTrackTicks } = runRace(track, null, {
      tuning: assisted(3),
      onTick(s) {
        if (s.phase !== 'racing') return;
        assert.equal(s.missedCheckpoint, false);
        assertFinite(s.car, id);
        maxV = Math.max(maxV, s.car.speed);
      },
    });
    assert.equal(session.phase, 'finished');
    assert.equal(offTrackTicks, 0, `${id}: left the road`);
    assert.equal(events.filter((e) => e.type === 'checkpoint').length, track.laps * track.checkpoints.length);
    const total = session.result.totalTime;
    t.diagnostic(`${track.name}: k = 3 (power 9, grip 9) ${total.toFixed(3)} s, top ${maxV.toFixed(1)} m/s; standard ${std.toFixed(3)} s`);
    assert.ok(total < std, `${id}: ${total} vs standard ${std}`);
  }
});

test('power up to 25: 0-100 km/h and time to 90% of top speed follow 12.9 s * topSpeed^2 / power', (t) => {
  assert.equal(POWER_RANGE.max, 25);
  for (const [power, topSpeed] of [[1, 1], [5, 5], [25, 5], [25, 1], [4, 2]]) {
    for (const grip of new Set([1, assistGrip(topSpeed)])) {
      const ground = openGround();
      const tuning = grip === 1 ? { power, topSpeed } : { power, topSpeed, grip };
      const car = createCar(ground, tuning);
      const target = 0.9 * STANDARD_TOP_SPEED * topSpeed;
      let t100 = null;
      let t90 = null;
      for (let i = 1; i <= 300 * TICK_HZ && t90 === null; i++) {
        stepCar(car, FULL, ground, DT);
        if (t100 === null && car.speed >= 100 / 3.6) t100 = i * DT;
        if (car.speed >= target) t90 = i * DT;
      }
      const predicted = timeToTopSpeed(power, topSpeed);
      t.diagnostic(
        `power ${power}, topSpeed ${topSpeed}, grip ${grip}: 0-100 km/h ${t100.toFixed(3)} s (${(100 / 3.6 / t100 / G).toFixed(1)} g), ` +
          `90% of top speed ${t90.toFixed(2)} s (12.9 k^2 / p = ${predicted.toFixed(2)} s)`,
      );
      assert.ok(t90 !== null);
      assert.ok(Math.abs(t90 / predicted - 1) < 0.2, `${power}/${topSpeed}: ${t90} vs ${predicted}`);
      if (power === 25) assert.ok(t100 > 0.13 && t100 < 0.19, `0-100 in ${t100}`);
    }
  }
});
const STANDARD_TOP_SPEED = 55;

test('power 25: a launch on tarmac stays finite, straight and on the ground; determinism holds', () => {
  for (const tuning of [{ power: 25, topSpeed: 1 }, { power: 25, topSpeed: 5 }, { power: 25, topSpeed: 5, grip: 25 }]) {
    const ground = openGround();
    const car = createCar(ground, tuning);
    for (let i = 0; i < 3 * TICK_HZ; i++) {
      stepCar(car, FULL, ground, DT);
      assertFinite(car, 'launch');
      assert.equal(car.grounded, true);
      assert.equal(car.pos.y, 0);
      assert.equal(car.pos.x, 0, 'straight');
      assert.equal(car.yaw, 0);
      assert.ok(car.slip === 0);
    }
    // from the grid of a real track, wheel straight (the road bends away later)
    const track = byId('meadow-loop');
    const c = createCar(track, tuning);
    const yaw0 = c.yaw;
    for (let i = 0; i < TICK_HZ / 2; i++) {
      stepCar(c, FULL, track, DT);
      assertFinite(c, 'grid launch');
      assert.equal(c.grounded, true);
      assert.equal(c.onTrack, true);
      assert.ok(Math.abs(c.yaw - yaw0) < 1e-9, `yaw ${c.yaw - yaw0}`);
    }
  }
  const tuning = { power: 25, topSpeed: 5, grip: 25 };
  for (const id of ['meadow-loop', 'highline']) {
    const a = runRace(byId(id), null, { tuning }).session;
    const b = runRace(byId(id), null, { tuning }).session;
    assert.equal(a.phase, 'finished');
    assert.equal(b.result.totalTime, a.result.totalTime);
    assert.deepEqual(b.result.record.samples, a.result.record.samples);
    assert.deepEqual(b.car, a.car);
  }
});
