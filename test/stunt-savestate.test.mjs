// Stunt mode: save states (session._saveState / _restoreState), the tool API
// that tool-assisted search (test/helpers/stunt-chain-search.mjs) branches from.
// Save, step N ticks, restore, step the same N ticks: bit-identical both times,
// and identical to a session that never saved. Checked across a launch pad, a
// bounce pad and a countdown.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStuntWorld } from '../src/stunt/world.js';
import { loadPhysics, createStuntSession } from '../src/stunt/session.js';
import { decodeInputs } from '../src/stunt/inputs.js';
import { WORLDS } from '../src/stunt/worlds/index.js';
import { STUNT_SIM_VERSION } from '../src/stunt/constants.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const worldOf = (id) => createStuntWorld(WORLDS.find((d) => d.id === id));

/** Everything observable about a session at this tick. */
function stateOf(s) {
  const { body, controller: c } = s._physics;
  const t = body.translation(), q = body.rotation(), v = body.linvel(), w = body.angvel();
  return JSON.stringify({
    car: s.car, time: s.time, phase: s.phase, countdown: s.countdown, result: s.result, run: s.exportRun(),
    body: [t, q, v, w], ctl: { steer: c.steerAngle, launches: c.launches, clock: c.clock, latch: c.launchLatch, pads: [...c.padLastOn], rec: c.recovering, wheels: c.wheels.map((x) => [x.contact, x.compression]) },
  });
}

/**
 * Drive `inputs` in a fresh session; at tick `at` save, step `n` more ticks
 * (A), restore, step the same `n` ticks again (B). Also a session that never
 * saved (C). Returns the three end states and the tick-by-tick states of A and B.
 */
function branch(world, run, at, n) {
  const inputs = decodeInputs(run.inputs);
  const s = createStuntSession(world, { timed: run.timed, tuning: run.tuning });
  const ref = createStuntSession(world, { timed: run.timed, tuning: run.tuning });
  try {
    for (let i = 0; i < at; i++) { s.step(inputs[i]); ref.step(inputs[i]); }
    const st = s._saveState();
    const a = [], b = [];
    for (let i = at; i < at + n; i++) { s.step(inputs[i]); a.push(stateOf(s)); s.drainEvents(); }
    const evA = s.drainEvents();
    s._restoreState(st);
    for (let i = at; i < at + n; i++) { s.step(inputs[i]); b.push(stateOf(s)); s.drainEvents(); }
    for (let i = at; i < at + n; i++) ref.step(inputs[i]);
    return { a, b, ref: stateOf(ref), evA, s };
  } finally {
    s.dispose();
    ref.dispose();
  }
}

test('save states: the sim version is unchanged (4)', () => {
  assert.equal(STUNT_SIM_VERSION, 4);
});

test('save states: across a launch pad (Chain reaction, pad 1): restore and re-step is bit-identical, as is a session that never saved', async () => {
  await loadPhysics();
  const run = fixture('stunt-chain-reference.json');
  const world = worldOf('chain-reaction');
  // pad 1 fires at tick 1910 (12.9 s after GO): save 2 s before it and step 5 s on
  const at = 1910 - 240, n = 600;
  const { a, b, ref } = branch(world, run, at, n);
  for (let i = 0; i < n; i++) assert.equal(b[i], a[i], `tick ${at + i}`);
  assert.equal(a[n - 1], ref);
  assert.equal(JSON.parse(a[0]).ctl.launches, 0);
  assert.equal(JSON.parse(a[n - 1]).ctl.launches, 1, 'pad 1 fired in the branch');
});

test('save states: across bounce pads (playground reference run) and through the finish', async () => {
  await loadPhysics();
  const run = fixture('stunt-playground-reference.json');
  const world = worldOf('playground');
  const total = decodeInputs(run.inputs).length;
  for (const at of [400, 1500, Math.floor(total / 2)]) {
    const n = Math.min(900, total - at);
    const { a, b, ref } = branch(world, run, at, n);
    for (let i = 0; i < n; i++) assert.equal(b[i], a[i], `branch at ${at}, tick ${at + i}`);
    assert.equal(a[n - 1], ref);
  }
  // to the end: the restored branch finishes at the recorded time
  const at = 700;
  const { b } = branch(world, run, at, total - at);
  assert.equal(JSON.parse(b.at(-1)).result.time, run.time);
});

test('save states: during the countdown, then on past GO', async () => {
  await loadPhysics();
  const run = fixture('stunt-spires-reference.json');
  const world = worldOf('spires');
  const { a, b, ref } = branch(world, run, 100, 800);
  for (let i = 0; i < a.length; i++) assert.equal(b[i], a[i], `tick ${100 + i}`);
  assert.equal(a.at(-1), ref);
  assert.equal(JSON.parse(a[0]).phase, 'countdown');
  assert.notEqual(JSON.parse(a.at(-1)).phase, 'countdown');
});

test('save states: one state restored several times, and saving does not disturb the run', async () => {
  await loadPhysics();
  const run = fixture('stunt-chain-reference.json');
  const world = worldOf('chain-reaction');
  const inputs = decodeInputs(run.inputs);
  const s = createStuntSession(world, { timed: true, tuning: run.tuning });
  try {
    for (let i = 0; i < 1200; i++) { s.step(inputs[i]); if (i % 97 === 0) s._saveState(); }
    const st = s._saveState();
    const ends = [];
    for (let k = 0; k < 3; k++) {
      s._restoreState(st);
      for (let i = 1200; i < inputs.length; i++) s.step(inputs[i]);
      ends.push(stateOf(s));
    }
    assert.equal(ends[1], ends[0]);
    assert.equal(ends[2], ends[0]);
    assert.equal(JSON.parse(ends[0]).result.time, run.time, 'the full run still finishes at its recorded time');
    assert.deepEqual(s.exportRun().inputs, run.inputs, 'the recorded inputs are the run\'s');
  } finally {
    s.dispose();
  }
});
