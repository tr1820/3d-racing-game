// Stunt mode, milestone 5: recorded runs, replays, the reference run fixture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStuntWorld } from '../src/stunt/world.js';
import { loadPhysics, createStuntSession } from '../src/stunt/session.js';
import { replayRun } from '../src/stunt/replay.js';
import { STUNT_SIM_VERSION } from '../src/stunt/constants.js';
import {
  quantiseInput, encodeInputs, decodeInputs, inputTicks, checkEncodedInputs, RLE_STRIDE,
} from '../src/stunt/inputs.js';
import { WORLDS } from '../src/stunt/worlds/index.js';
import { NONE, FULL, input, run, snapshot, scriptedInput, timedDef, sessionOf } from './helpers/stunt-harness.mjs';
import { FIXTURE_URL, referenceRun, drivePlayground, FAST_SCRIPT } from './helpers/stunt-reference.mjs';

const REGENERATE = 'node test/helpers/stunt-reference.mjs --write';
const playground = () => createStuntWorld(WORLDS.find((d) => d.id === 'playground'));
const fixture = () => JSON.parse(readFileSync(FIXTURE_URL, 'utf8'));

/** An analog input that changes every tick (exercises quantisation). */
const wobbly = (i) => ({
  throttle: i % 500 < 400 ? 0.5 + 0.5 * Math.sin(i / 37) ** 2 : 0,
  brake: i % 500 >= 470 ? 0.731 : 0,
  steer: 0.6 * Math.sin(i / 53) + 0.003,
  handbrake: i % 300 > 290,
});

// ── run-length encoding and quantisation ──

test('quantiseInput: fixed steps, clamped, -0 and NaN to 0, idempotent', () => {
  assert.deepEqual(quantiseInput({ throttle: 0.123456, brake: 2, steer: -0.98765, handbrake: true }), { throttle: 0.12, brake: 1, steer: -0.99, handbrake: 1 });
  assert.deepEqual(quantiseInput({ throttle: NaN, brake: -1, steer: -0.0001, handbrake: 0 }), { throttle: 0, brake: 0, steer: 0, handbrake: 0 });
  assert.ok(Object.is(quantiseInput({ steer: -0.001 }).steer, 0), 'no negative zero');
  assert.deepEqual(quantiseInput(undefined), { throttle: 0, brake: 0, steer: 0, handbrake: 0 });
  for (let i = 0; i < 2000; i++) {
    const q = quantiseInput(wobbly(i));
    assert.deepEqual(quantiseInput({ ...q, handbrake: q.handbrake === 1 }), q, `tick ${i}`);
    // and through JSON, as a stored run would be
    assert.deepEqual(JSON.parse(JSON.stringify(q)), q);
  }
});

test('run-length encoding: round trip with long constant stretches and rapid changes', () => {
  const inputs = [];
  for (let i = 0; i < 10000; i++) inputs.push(NONE); // long stretch
  for (let i = 0; i < 3000; i++) inputs.push(wobbly(i)); // changes nearly every tick
  for (let i = 0; i < 51; i++) inputs.push(i % 2 ? FULL : input({ steer: -1, handbrake: true })); // alternating
  for (let i = 0; i < 70000; i++) inputs.push(FULL);
  const rle = encodeInputs(inputs);
  assert.equal(rle.length % RLE_STRIDE, 0);
  assert.equal(inputTicks(rle), inputs.length);
  assert.deepEqual(rle.slice(0, 5), [10000, 0, 0, 0, 0]);
  assert.deepEqual(rle.slice(-5), [70000, 1, 0, 0, 0]);
  const back = decodeInputs(rle);
  assert.equal(back.length, inputs.length);
  back.forEach((b, i) => {
    const q = quantiseInput(inputs[i]);
    assert.deepEqual(b, { throttle: q.throttle, brake: q.brake, steer: q.steer, handbrake: q.handbrake === 1 });
  });
  // no two neighbouring entries are equal, and counts are positive
  for (let k = RLE_STRIDE; k < rle.length; k += RLE_STRIDE) {
    assert.ok(rle[k] >= 1);
    assert.notDeepEqual(rle.slice(k + 1, k + 5), rle.slice(k - 4, k));
  }
  assert.deepEqual(encodeInputs([]), []);
  assert.deepEqual(decodeInputs([]), []);
  assert.deepEqual(encodeInputs(back), rle, 'decode then encode gives the same numbers');
});

test('run-length encoding: malformed arrays are rejected', () => {
  assert.throws(() => checkEncodedInputs([1, 0, 0, 0]), /5 numbers per entry/);
  assert.throws(() => checkEncodedInputs([0, 0, 0, 0, 0]), /bad count/);
  assert.throws(() => checkEncodedInputs([1.5, 0, 0, 0, 0]), /bad count/);
  assert.throws(() => checkEncodedInputs([1, 'a', 0, 0, 0]), /non-numeric/);
  assert.throws(() => decodeInputs('nope'), /array/);
});

// ── recording ──

test('exportRun: the quantised inputs of every step since the (re)spawn, countdown included', async () => {
  const s = await sessionOf(timedDef(), { timed: true });
  const given = [];
  for (let i = 0; i < 1200; i++) { const inp = wobbly(i); given.push(inp); s.step(inp); }
  const r = s.exportRun();
  assert.equal(r.worldId, 'test');
  assert.equal(r.worldVersion, 1);
  assert.equal(r.simVersion, STUNT_SIM_VERSION);
  assert.equal(r.timed, true);
  assert.deepEqual(r.inputs, encodeInputs(given));
  assert.equal(inputTicks(r.inputs), 1200);
  assert.equal(r.time, null, 'not finished');
  r.inputs.push(1, 1, 1, 1, 1);
  assert.equal(inputTicks(s.exportRun().inputs), 1200, 'exportRun returns a copy');
});

test('the car is driven by the quantised input: raw and pre-quantised inputs give identical motion', async () => {
  const a = await sessionOf(timedDef());
  const b = await sessionOf(timedDef());
  for (let i = 0; i < 1500; i++) {
    a.step(wobbly(i));
    const q = quantiseInput(wobbly(i));
    b.step({ ...q, handbrake: q.handbrake === 1 });
  }
  assert.equal(snapshot(a), snapshot(b));
});

// ── replays ──

test('a timed run recorded and exported in the test replays to exactly its time', async () => {
  const s = await sessionOf(timedDef(), { timed: true });
  let i = 0;
  while (s.phase !== 'finished' && i < 120 * 30) s.step({ ...wobbly(i++), throttle: 1, brake: 0 });
  run(s, 240, wobbly); // ignored after the finish, still recorded
  const r = s.exportRun();
  assert.ok(r.time > 0 && r.time === s.result.time);
  const rep = replayRun(createStuntWorld(timedDef()), JSON.parse(JSON.stringify(r)));
  assert.deepEqual(rep, { finished: true, time: r.time, ticks: inputTicks(r.inputs) });
});

test('a free run replays to the identical state; its time is null', async () => {
  const world = createStuntWorld(WORLDS.find((d) => d.id === 'playground'));
  await loadPhysics();
  const s = createStuntSession(world);
  run(s, 2400, scriptedInput);
  const r = s.exportRun();
  assert.equal(r.timed, false);
  assert.equal(r.time, null);
  assert.deepEqual(replayRun(world, r), { finished: false, time: null, ticks: 2400 });
  const again = createStuntSession(world);
  for (const inp of decodeInputs(r.inputs)) again.step(inp);
  assert.equal(snapshot(again), snapshot(s));
});

test('a run recorded after a respawn replays exactly', async () => {
  const def = timedDef();
  const s = await sessionOf(def, { timed: true });
  run(s, 900, wobbly); // a first attempt, abandoned
  s.respawn();
  let i = 0;
  while (s.phase !== 'finished' && i < 120 * 30) s.step(input({ throttle: 1, steer: 0.05 * Math.sin(i++ / 40) }));
  const r = s.exportRun();
  assert.equal(inputTicks(r.inputs), i, 'only the attempt since the respawn');
  assert.equal(replayRun(createStuntWorld(def), r).time, s.result.time);
});

test('replayRun refuses a run from another world, world version or sim version', () => {
  const world = playground();
  const run0 = fixture();
  assert.throws(() => replayRun(world, { ...run0, worldVersion: world.version - 1 }), new RegExp(`version ${world.version - 1} of world "playground".*version ${world.version}`));
  assert.throws(() => replayRun(world, { ...run0, simVersion: STUNT_SIM_VERSION + 1 }), /stunt sim version/);
  assert.throws(() => replayRun(world, { ...run0, worldId: 'elsewhere' }), /for world "elsewhere"/);
  assert.throws(() => replayRun(world, null), /StuntRun/);
});

// ── the playground reference run ──

test('fixture: the playground reference run replays to exactly its recorded time (guards against physics changes)', async () => {
  await loadPhysics();
  const world = playground();
  const ref = fixture();
  assert.equal(ref.worldId, 'playground');
  const stale = `the fixture is for world version ${ref.worldVersion} / sim version ${ref.simVersion}, but the playground is at version ${world.version} and STUNT_SIM_VERSION is ${STUNT_SIM_VERSION}. Regenerate it: ${REGENERATE}`;
  assert.equal(ref.worldVersion, world.version, stale);
  assert.equal(ref.simVersion, STUNT_SIM_VERSION, stale);
  assert.equal(ref.timed, true);
  const rep = replayRun(world, ref);
  assert.ok(
    rep.finished && rep.time === ref.time,
    `The playground reference run no longer reproduces: recorded ${ref.time} s, replayed ${rep.finished ? `${rep.time} s` : 'no finish'}.\n` +
      'Something changed how the stunt car moves. If that was not intended, fix the regression.\n' +
      'If it was intended, bump STUNT_SIM_VERSION in src/stunt/constants.js (this retires saved stunt records)\n' +
      `and regenerate the fixture and the playground medals: ${REGENERATE}`,
  );
  // the medals were set from it: bronze +15 %, silver -5 %, gold -15 %
  const m = world.medals;
  assert.ok(Math.abs(m.bronze - ref.time * 1.15) <= 0.05 + 1e-9, `bronze ${m.bronze} vs ${ref.time * 1.15}`);
  assert.ok(Math.abs(m.silver - ref.time * 0.95) <= 0.05 + 1e-9, `silver ${m.silver}`);
  assert.ok(Math.abs(m.gold - ref.time * 0.85) <= 0.05 + 1e-9, `gold ${m.gold}`);
  console.log(`  reference ${ref.time.toFixed(3)} s; medals gold ${m.gold}, silver ${m.silver}, bronze ${m.bronze}`);
});

test('the reference script is deterministic and produces the fixture', async () => {
  const a = await referenceRun();
  const b = await referenceRun();
  assert.deepEqual(a, b);
  assert.ok(a.time > 20 && a.time < 40, `a 20-40 s route: ${a.time}`);
  assert.deepEqual(a, fixture(), `The reference script no longer produces the fixture. Fix the regression, or bump STUNT_SIM_VERSION and run: ${REGENERATE}`);
});

test('a faster scripted line exists (gold is reachable)', async () => {
  const { run: r } = await drivePlayground(FAST_SCRIPT);
  console.log(`  fast script ${r.time?.toFixed(3)} s`);
  assert.ok(r.time !== null && r.time < fixture().time - 3);
  assert.equal(replayRun(playground(), r).time, r.time);
});
