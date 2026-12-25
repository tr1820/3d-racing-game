import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTrack } from '../src/sim/track.js';
import { createSession } from '../src/sim/session.js';
import { TRACKS } from '../src/sim/tracks/index.js';
import { TICK_HZ, COUNTDOWN_SECONDS, GHOST_STRIDE, GHOST_SAMPLE_HZ, SIM_VERSION } from '../src/sim/constants.js';
import { autopilotInput, runRace, testOval } from './helpers/autopilot.mjs';
import { medalFor } from '../src/sim/medals.js';

const tracks = TRACKS.map((d) => createTrack(d));
const runs = new Map(); // first autopilot run per track, reused by later tests
function firstRun(track) {
  if (!runs.has(track.id)) runs.set(track.id, runRace(track));
  return runs.get(track.id);
}

const IDLE = { throttle: 0, brake: 0, steer: 0, handbrake: false };

test('countdown holds the car, then GO starts the clock', () => {
  const track = tracks[0];
  const s = createSession(track, null);
  const start = { ...s.car.pos };
  assert.equal(s.phase, 'countdown');
  assert.equal(s.progress, -(track.def.startOffset ?? 8));
  const seen = [];
  for (let i = 0; i < COUNTDOWN_SECONDS * TICK_HZ; i++) {
    s.step({ throttle: 1, brake: 0, steer: 1, handbrake: false });
    seen.push(...s.drainEvents());
    if (s.phase === 'countdown') assert.equal(s.time, 0);
  }
  assert.deepEqual(seen.map((e) => (e.type === 'countdown' ? e.n : e.type)), [3, 2, 1, 'go']);
  assert.equal(s.phase, 'racing');
  assert.deepEqual(s.car.pos, start, 'car held on the grid');
  assert.equal(s.car.throttle, 0, 'nothing applied before GO');
  assert.equal(s.ghostPose(), null);
  assert.equal(s.liveDelta, null);
  s.step({ throttle: 1, brake: 0, steer: 0, handbrake: false });
  assert.ok(Math.abs(s.time - 1 / TICK_HZ) < 1e-12);
});

for (const track of tracks) {
  test(`full race with the autopilot: ${track.id}`, (t) => {
    const { session, events, offTrackTicks } = firstRun(track);
    assert.equal(session.phase, 'finished');
    assert.equal(offTrackTicks, 0, 'never left the road');

    const C = track.checkpoints.length;
    const cps = events.filter((e) => e.type === 'checkpoint');
    assert.equal(cps.length, track.laps * C);
    cps.forEach((e, i) => {
      assert.equal(e.index, i % C);
      assert.equal(e.lap, Math.floor(i / C) + 1);
      assert.equal(e.splitIndex, i);
      assert.equal(e.isFinish, i % C === C - 1);
      assert.equal(e.delta, null);
      if (i > 0) assert.ok(e.time > cps[i - 1].time);
    });
    const last = events.at(-1);
    assert.equal(last.type, 'finish');
    assert.equal(events.at(-2), cps.at(-1), 'finish comes right after the final checkpoint');

    const r = last.result;
    assert.equal(r, session.result);
    assert.equal(r.splits.length, track.laps * C);
    assert.equal(r.splits.at(-1), r.totalTime);
    assert.deepEqual(r.splits, cps.map((e) => e.time));
    assert.equal(r.lapTimes.length, track.laps);
    assert.ok(Math.abs(r.lapTimes.reduce((a, b) => a + b, 0) - r.totalTime) < 1e-9);
    assert.equal(r.isNewBest, true);
    assert.equal(r.previousBest, null);
    assert.equal(session.time, r.totalTime);
    assert.equal(session.lap, track.laps);

    const rec = r.record;
    assert.equal(rec.trackId, track.id);
    assert.equal(rec.trackVersion, track.version);
    assert.equal(rec.simVersion, SIM_VERSION);
    assert.equal(rec.sampleHz, GHOST_SAMPLE_HZ);
    assert.equal(rec.samples.length % GHOST_STRIDE, 0);
    const nSamples = rec.samples.length / GHOST_STRIDE;
    // sample i is at i / sampleHz; the last one is the first sample time at or after the finish
    assert.ok((nSamples - 1) / GHOST_SAMPLE_HZ >= r.totalTime - 1e-9);
    assert.ok((nSamples - 2) / GHOST_SAMPLE_HZ < r.totalTime);
    for (const v of rec.samples) assert.equal(Math.round(v * 1000) / 1000, v);
    assert.ok(!Number.isNaN(Date.parse(rec.date)));

    t.diagnostic(
      `${track.name}: length ${track.length.toFixed(1)} m, laps ${r.lapTimes.map((x) => x.toFixed(3)).join(' / ')}, total ${r.totalTime.toFixed(3)} s`,
    );

    // After the finish: time frozen, car brought to a stop regardless of input.
    for (let i = 0; i < 8 * TICK_HZ; i++) {
      session.step({ throttle: 1, brake: 0, steer: 1, handbrake: false });
      assert.equal(session.car.throttle, 0);
      assert.equal(session.car.brake, 0);
    }
    assert.equal(session.time, r.totalTime);
    assert.ok(Math.abs(session.car.speed) < 0.5, `speed after finish ${session.car.speed}`);
    assert.deepEqual(session.drainEvents(), []);
  });

  test(`determinism: ${track.id}`, () => {
    const a = firstRun(track).session.result;
    const b = runRace(track).session.result;
    assert.equal(b.totalTime, a.totalTime);
    assert.deepEqual(b.splits, a.splits);
    assert.deepEqual(b.record.samples, a.record.samples);
  });

  test(`ghost replays the best run: ${track.id}`, () => {
    const best = firstRun(track).session.result.record;
    let maxDelta = 0;
    let checked = 0;
    const ticks = []; // racing ticks: [gap, dPitch, dRoll, car pitch, car roll, grounded, ghost y]
    const { session, events } = runRace(track, best, {
      onTick(s) {
        const g = s.ghostPose();
        assert.ok(g, 'ghost pose with a best');
        if (s.phase === 'finished') return;
        let dyaw = Math.abs(g.yaw - s.car.yaw) % (2 * Math.PI);
        dyaw = Math.min(dyaw, 2 * Math.PI - dyaw);
        assert.ok(dyaw < 0.01, `ghost yaw off by ${dyaw}`);
        const c = s.car;
        ticks.push([Math.hypot(g.x - c.pos.x, g.y - c.pos.y, g.z - c.pos.z), g.pitch - c.pitch, g.roll - c.roll, c.pitch, c.roll, c.grounded, g.y]);
        if (s.phase === 'racing') {
          maxDelta = Math.max(maxDelta, Math.abs(s.liveDelta));
          checked++;
        }
      },
    });
    // The 30 Hz samples interpolate straight across a touchdown or a crease
    // (the foot of a ramp, where the grounded attitude steps in one tick), so
    // ticks within 8 of one are held to a looser bound.
    const W = 8;
    const kink = ticks.map((x, i) => {
      const p = ticks[i - 1];
      return !!p && (x[5] !== p[5] || Math.abs(x[3] - p[3]) > 0.02 || Math.abs(x[4] - p[4]) > 0.02);
    });
    let maxGap = 0;
    let maxKinkGap = 0;
    let maxAtt = 0;
    let maxY = 0;
    ticks.forEach((x, i) => {
      let nearKink = false;
      for (let k = Math.max(0, i - W); k <= Math.min(ticks.length - 1, i + W) && !nearKink; k++) nearKink = kink[k];
      if (nearKink) maxKinkGap = Math.max(maxKinkGap, x[0]);
      else {
        maxGap = Math.max(maxGap, x[0]);
        maxAtt = Math.max(maxAtt, Math.abs(x[1]), Math.abs(x[2]));
      }
      maxY = Math.max(maxY, x[6]);
    });
    assert.ok(maxGap < 0.03, `ghost gap ${maxGap} m`);
    assert.ok(maxKinkGap < 0.1, `ghost gap at a touchdown or crease ${maxKinkGap} m`);
    assert.ok(maxAtt < 0.01, `ghost pitch or roll off by ${maxAtt}`);
    assert.ok(Math.abs(maxY - track.maxHeight) < 3, 'the ghost climbs the hills with the car');
    assert.ok(checked > 1000);
    assert.ok(maxDelta < 0.01, `live delta ${maxDelta} s`);
    for (const e of events.filter((x) => x.type === 'checkpoint')) assert.ok(Math.abs(e.delta) < 1e-9);
    const r = session.result;
    assert.equal(r.totalTime, best.totalTime);
    assert.equal(r.isNewBest, false);
    assert.equal(r.previousBest, best);
    assert.equal(session.liveDelta, 0);
    // ghost holds its final pose after it finishes
    const end = session.ghostPose();
    const n = best.samples.length / GHOST_STRIDE;
    const lastX = best.samples[(n - 1) * GHOST_STRIDE];
    assert.ok(Math.abs(end.x - lastX) < 1e-9 || session.time < (n - 1) / GHOST_SAMPLE_HZ);
  });
}

test('a slower best gives negative deltas and isNewBest', () => {
  const track = tracks[0];
  const best = structuredClone(firstRun(track).session.result.record);
  best.totalTime += 5;
  best.splits = best.splits.map((x) => x + 5);
  const { session, events } = runRace(track, best);
  const cps = events.filter((e) => e.type === 'checkpoint');
  for (const e of cps) assert.ok(Math.abs(e.delta + 5) < 1e-9);
  assert.equal(session.result.isNewBest, true);
});

function startRacing(track) {
  const s = createSession(track, null);
  for (let i = 0; i < COUNTDOWN_SECONDS * TICK_HZ; i++) s.step(IDLE);
  s.drainEvents();
  return s;
}

function teleport(s, track, sTarget) {
  const smp = track.sampleAt(sTarget);
  const car = s.car;
  const v = Math.max(car.speed, 5);
  car.pos.x = smp.pos.x;
  car.pos.z = smp.pos.z;
  car.yaw = Math.atan2(smp.tangent.x, smp.tangent.z);
  car.vel.x = smp.tangent.x * v;
  car.vel.z = smp.tangent.z * v;
}

test('missed checkpoint: a shortcut across the infield credits nothing', () => {
  const track = tracks[0];
  const s = startRacing(track);
  while (s.progress < 50) {
    s.step(autopilotInput(s.car, track));
    assert.deepEqual(s.drainEvents(), []);
  }
  const cp0 = track.checkpoints[0];
  teleport(s, track, cp0.s + 30);
  s.step(autopilotInput(s.car, track));
  assert.ok(Math.abs(s.car.s - (cp0.s + 30)) < 2, 'query re-anchored');
  assert.deepEqual(s.drainEvents(), [], 'no checkpoint credited');
  assert.equal(s.missedCheckpoint, true);
  assert.equal(s.nextCheckpoint.index, 0);
  for (let i = 0; i < TICK_HZ; i++) s.step(autopilotInput(s.car, track));
  assert.deepEqual(s.drainEvents(), []);
  assert.equal(s.missedCheckpoint, true);

  // Go back behind it and cross properly.
  teleport(s, track, cp0.s - 20);
  s.step(autopilotInput(s.car, track));
  assert.equal(s.missedCheckpoint, false);
  let ev = [];
  for (let i = 0; i < 5 * TICK_HZ && ev.length === 0; i++) {
    s.step(autopilotInput(s.car, track));
    ev = s.drainEvents();
  }
  assert.equal(ev.length, 1);
  assert.equal(ev[0].type, 'checkpoint');
  assert.equal(ev[0].index, 0);
  assert.equal(s.nextCheckpoint.index, 1);
});

test('wrong way after about a second of driving backwards along the track', () => {
  const track = tracks[0];
  const s = startRacing(track);
  s.car.yaw += Math.PI;
  let raisedAt = null;
  for (let i = 1; i <= 3 * TICK_HZ; i++) {
    s.step({ throttle: 1, brake: 0, steer: 0, handbrake: false });
    if (s.wrongWay && raisedAt === null) raisedAt = i / TICK_HZ;
  }
  assert.ok(raisedAt !== null && raisedAt > 1 && raisedAt < 2, `wrongWay at ${raisedAt}`);
  assert.ok(s.progress < -(track.def.startOffset ?? 8));
});

test('ready phase: holds on the grid untimed and silent until start()', () => {
  const track = tracks[0];
  const s = createSession(track, null, { waitForReady: true });
  const start = structuredClone(s.car);
  assert.equal(s.phase, 'ready');
  assert.equal(s.time, 0);
  assert.equal(s.countdown, 0);
  assert.deepEqual(s.drainEvents(), [], 'no countdown event before start()');
  for (let i = 0; i < 5 * TICK_HZ; i++) {
    s.step({ throttle: 1, brake: 0, steer: -1, handbrake: true });
    assert.equal(s.phase, 'ready');
  }
  assert.equal(s.time, 0);
  assert.deepEqual(s.car, start, 'car untouched on the grid');
  assert.deepEqual(s.drainEvents(), []);
  assert.equal(s.progress, -(track.def.startOffset ?? 8));

  s.start();
  assert.equal(s.phase, 'countdown');
  assert.equal(s.countdown, COUNTDOWN_SECONDS);
  assert.deepEqual(s.drainEvents(), [{ type: 'countdown', n: COUNTDOWN_SECONDS }]);
  s.start(); // no effect outside 'ready'
  assert.deepEqual(s.drainEvents(), []);
  const seen = [];
  for (let i = 0; i < COUNTDOWN_SECONDS * TICK_HZ; i++) {
    s.step(IDLE);
    seen.push(...s.drainEvents());
  }
  assert.deepEqual(seen.map((e) => (e.type === 'countdown' ? e.n : e.type)), [2, 1, 'go']);
  assert.equal(s.phase, 'racing');
});

test('ready phase: a race run after start() matches one without the wait', () => {
  const track = tracks[0];
  const a = createSession(track, null);
  const b = createSession(track, null, { waitForReady: true });
  for (let i = 0; i < 2 * TICK_HZ; i++) b.step(IDLE);
  b.start();
  a.drainEvents();
  b.drainEvents();
  for (let i = 0; i < 25 * TICK_HZ; i++) {
    a.step(autopilotInput(a.car, track));
    b.step(autopilotInput(b.car, track));
  }
  assert.equal(b.time, a.time);
  assert.deepEqual(b.car, a.car);
  assert.deepEqual(b.drainEvents(), a.drainEvents());
});

test('start() does nothing without waitForReady', () => {
  const s = createSession(tracks[0], null);
  s.drainEvents();
  for (let i = 0; i < TICK_HZ; i++) s.step(IDLE);
  const before = s.countdown;
  s.start();
  assert.equal(s.phase, 'countdown');
  assert.equal(s.countdown, before);
  assert.deepEqual(s.drainEvents().filter((e) => e.n === 3), []);
});

test('Quarry Run is harder than Meadow Loop: lower autopilot average speed', () => {
  const avg = (id) => {
    const track = tracks.find((t) => t.id === id);
    const r = firstRun(track).session.result;
    return (track.length * track.laps) / r.totalTime;
  };
  // Margin was 0.9 while the sweeper was ice; without ice the gap is about 7%.
  assert.ok(avg('quarry-run') < avg('meadow-loop') * 0.95, `quarry ${avg('quarry-run')} vs meadow ${avg('meadow-loop')} m/s`);
});

test('the car reports the surface it is driving on during a race', () => {
  const track = tracks.find((t) => t.id === 'quarry-run');
  const seen = new Set();
  runRace(track, null, {
    maxSeconds: 70,
    onTick(s) {
      if (s.phase === 'racing') {
        seen.add(s.car.surface);
        assert.equal(s.car.surface, s.car.onTrack ? track.sampleAt(s.car.s).surface : 'grass');
      }
    },
  });
  for (const id of ['tarmac', 'dirt', 'sand']) assert.ok(seen.has(id), id);
});

// ---------- milestone 3 ----------

test('flat tracks drive exactly as in milestone 2 (known autopilot totals)', () => {
  const known = { 'meadow-loop': 96.418, 'quarry-run': 97.192 };
  for (const [id, total] of Object.entries(known)) {
    const r = firstRun(tracks.find((t) => t.id === id)).session.result;
    assert.equal(r.totalTime.toFixed(3), total.toFixed(3), id);
  }
});

test('track diagnostics: length, height, lap estimate, medals and the autopilot medal', (t) => {
  for (const track of tracks) {
    const r = firstRun(track).session.result;
    const m = track.medals;
    t.diagnostic(
      `${track.name}: ${track.length.toFixed(1)} m x ${track.laps}, max height ${track.maxHeight.toFixed(1)} m, ` +
        `medals gold ${m.gold} / silver ${m.silver} / bronze ${m.bronze}, autopilot ${r.totalTime.toFixed(3)} s ` +
        `(laps ${r.lapTimes.map((x) => x.toFixed(2)).join(' / ')}) -> ${medalFor(r.totalTime, m)}`,
    );
    // the careful autopilot earns bronze, not more
    assert.equal(medalFor(r.totalTime, m), 'bronze', `${track.id}: ${r.totalTime} vs ${JSON.stringify(m)}`);
  }
});

test("'land' events: Highline's two jumps report impact and air time, every lap", () => {
  const track = tracks.find((t) => t.id === 'highline');
  const { events } = firstRun(track);
  const lands = events.filter((e) => e.type === 'land');
  assert.equal(lands.length, 2 * track.laps, JSON.stringify(lands));
  for (const e of lands) {
    assert.ok(e.airTime >= 0.15 && e.airTime < 3, `air ${e.airTime}`);
    assert.ok(e.impact > 2 && e.impact < 15, `impact ${e.impact}`);
    assert.deepEqual(Object.keys(e).sort(), ['airTime', 'impact', 'type']);
  }
});

test("'land' only for flights of 0.15 s or more", () => {
  // a crest that throws the car for a few ticks at most, and a ramp that gives a real flight
  const track = testOval({ hKeys: [[0, 1], [100, 1], [117, 1.6], [134, 1]], ramps: [{ d: 250, length: 10, height: 1.5 }] });
  const s = createSession(track, null);
  const flights = [];
  let air = 0;
  const lands = [];
  for (let i = 0; i < 20 * TICK_HZ && s.phase !== 'finished'; i++) {
    s.step(autopilotInput(s.car, track, { maxSpeed: 33 }));
    if (!s.car.grounded) air++;
    else if (air) {
      flights.push(air / TICK_HZ);
      air = 0;
    }
    lands.push(...s.drainEvents().filter((e) => e.type === 'land'));
  }
  const long = flights.filter((f) => f >= 0.15 - 1e-9);
  assert.ok(flights.length > long.length, `short hops happened too: ${flights}`);
  assert.ok(long.length >= 1);
  assert.equal(lands.length, long.length);
  lands.forEach((e, i) => assert.ok(Math.abs(e.airTime - long[i]) < 1e-9));
});

test('a checkpoint crossed in the air is credited (Highline: under the big jump)', () => {
  const track = tracks.find((t) => t.id === 'highline');
  const cp = track.checkpoints[2];
  const ramp = track.ramps.find((r) => r.height > 2);
  assert.ok(cp.s > ramp.sLip && cp.s < ramp.sLip + 40, 'the checkpoint line lies under the flight');
  const s = createSession(track, null);
  let crossed = null;
  for (let i = 0; i < 80 * TICK_HZ && !crossed; i++) {
    s.step(autopilotInput(s.car, track));
    const ev = s.drainEvents().find((e) => e.type === 'checkpoint' && e.index === 2);
    if (ev) crossed = { ev, grounded: s.car.grounded, s: s.car.s };
  }
  assert.ok(crossed, 'credited');
  assert.equal(crossed.grounded, false, 'while airborne');
  assert.equal(crossed.ev.lap, 1);
  assert.equal(s.nextCheckpoint.index, 3);
  assert.equal(s.missedCheckpoint, false);
});
