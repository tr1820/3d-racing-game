// Stunt mode, milestone 6: Spires, the large world built for height.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStuntWorld } from '../src/stunt/world.js';
import { loadPhysics, createStuntSession } from '../src/stunt/session.js';
import { replayRun } from '../src/stunt/replay.js';
import { STUNT_SIM_VERSION } from '../src/stunt/constants.js';
import { decodeInputs } from '../src/stunt/inputs.js';
import { WORLDS } from '../src/stunt/worlds/index.js';
import { LAYOUT } from '../src/stunt/worlds/spires.js';
import { DT, NONE, FULL, input, run, runUntil, hspeed, wrap, sessionAt } from './helpers/stunt-harness.mjs';
import { driveScript } from './helpers/stunt-reference.mjs';
import {
  SPIRES_FIXTURE_URL, spiresDef, SAFE_SCRIPT, RISKY_SCRIPT, driveSpires, waysUp,
} from './helpers/stunt-spires.mjs';

const REGENERATE = 'node test/helpers/stunt-spires.mjs --write';
const def = spiresDef();
const world = () => createStuntWorld(def);
const fixture = () => JSON.parse(readFileSync(SPIRES_FIXTURE_URL, 'utf8'));

test('Spires: listed after the playground; resolves; block count, bounds, colours', () => {
  const ids = WORLDS.map((d) => d.id);
  assert.ok(ids.indexOf('spires') > ids.indexOf('playground') && ids.indexOf('playground') === 0);
  const w = world();
  const n = w.blocks.length;
  const b = w.bounds;
  const across = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
  console.log(`  Spires: ${n} blocks from ${def.blocks.length} entries; bounds x ${b.min.x.toFixed(1)}..${b.max.x.toFixed(1)}, y ${b.min.y.toFixed(1)}..${b.max.y.toFixed(1)}, z ${b.min.z.toFixed(1)}..${b.max.z.toFixed(1)}`);
  assert.ok(n >= 1500 && n <= 5000, `${n} blocks`);
  assert.ok(def.blocks.length < n / 5, 'the repeat rule does most of the work');
  assert.ok(across > 300 && Math.min(b.max.x - b.min.x, b.max.z - b.min.z) > 250, 'several hundred metres across');
  assert.ok(b.max.y > 110, `well over 100 m tall: ${b.max.y}`);
  assert.ok(b.min.y > -1.5, 'nothing far below the plain');
  // readability: many colours, bouncy pads, narrow beams
  assert.ok(new Set(w.blocks.map((x) => x.color)).size >= 15, 'colour families');
  const pads = w.blocks.filter((x) => x.bounce > 0);
  assert.ok(pads.length >= 10 && pads.some((x) => x.bounce > 1), 'bouncy pads, one of them a launcher');
  assert.ok(new Set(pads.filter((x) => x.size.y < 1).map((x) => x.color)).size === 1, 'pads share one colour');
  const beams = w.blocks.filter((x) => x.shape === 'box' && Math.min(x.size.x, x.size.z) === 2 && Math.max(x.size.x, x.size.z) > 100);
  assert.equal(beams.length, 2, 'two 2 m beams over 100 m long');
  assert.equal(new Set(beams.map((x) => x.color)).size, 1, 'beams share one colour');
  assert.ok(w.blocks.some((x) => x.shape === 'cylinder') && w.blocks.some((x) => x.shape === 'ramp'));
  // timed run: a finish high up, medals
  assert.ok(w.finish && w.finish.pos.y - w.finish.size.y / 2 >= 110, 'the finish is high in the world');
  assert.ok(w.medals.gold < w.medals.silver && w.medals.silver < w.medals.bronze);
});

test('Spires: the spawn is open and faces the tallest tower', () => {
  const w = world();
  for (const b of w.blocks) {
    assert.ok(Math.hypot(b.pos.x - w.spawn.x, b.pos.z - w.spawn.z) > 25, `block ${b.index} crowds the spawn`);
  }
  const blue = LAYOUT.towers.blue;
  assert.ok(Math.abs(wrap(Math.atan2(blue.cx - w.spawn.x, blue.cz - w.spawn.z) - w.spawn.yaw)) < 0.1, 'Blue is straight ahead');
});

test('Spires: three separate ways up from the ground each reach their first deck', async () => {
  for (const way of waysUp()) {
    await loadPhysics();
    const s = createStuntSession(world());
    try {
      driveScript(s, way.script, { maxSeconds: 120 });
      const c = s.car;
      console.log(`  ${way.name}: ${way.reached(c) ? 'reached' : 'did not reach'} its ${way.deckY} m deck in ${s.time.toFixed(1)} s (at ${c.pos.x.toFixed(1)}, ${c.pos.y.toFixed(1)}, ${c.pos.z.toFixed(1)})`);
      assert.ok(way.reached(c), way.name);
      assert.equal(c.flipped, false);
    } finally {
      s.dispose();
    }
  }
});

test('Spires: the flat 2 m beam at 36 m can be crossed with straight steering', async () => {
  // from Green's bridgehead, heading +x along the beam
  const s = await sessionAt(def, { x: -92, y: 36, z: LAYOUT.beamZ, yaw: Math.PI / 2 });
  let onBeam = 0, minY = Infinity;
  for (let i = 0; i < 120 * 30 && s.car.pos.x < 88; i++) {
    s.step(input({ throttle: s.car.speed < 10 ? 0.6 : 0.1 }));
    const c = s.car;
    if (c.pos.x > -78 && c.pos.x < 78) { onBeam++; minY = Math.min(minY, c.pos.y); }
  }
  console.log(`  flat beam: ${(onBeam * DT).toFixed(1)} s on it, lowest y ${minY.toFixed(2)}`);
  assert.ok(onBeam * DT > 10, 'spent time on the beam');
  assert.ok(minY > 35.9, `stayed on top: ${minY}`);
  assert.ok(s.car.pos.x >= 88 && Math.abs(s.car.pos.y - 36) < 0.1, 'onto Orange\'s bridgehead');
  assert.equal(s.car.flipped, false);
});

test('Spires: a fall from the highest deck to the plain, then self-righting if needed, then driving away', async () => {
  // Blue's top deck (120 m), off its -x edge onto open ground
  const s = await sessionAt(def, { x: 10, y: 120, z: 392, yaw: -Math.PI / 2 });
  let maxFall = 0;
  const ev = [];
  const t = runUntil(s, (x) => x.car.pos.y < 2 && x.car.grounded, (i, x) => (x.car.pos.x > -6 ? input({ throttle: x.car.speed < 8 ? 1 : 0 }) : NONE), 120 * 20, ev);
  assert.ok(t > 0, 'fell to the plain');
  for (let i = 0; i < 120 * 3; i++) { s.step(NONE); ev.push(...s.drainEvents()); maxFall = Math.max(maxFall, -s.car.vel.y); }
  const land = ev.filter((e) => e.type === 'land' || e.type === 'impact');
  const flippedAfterFall = s.car.flipped;
  // right it if it needs it: hold the accelerator
  let righted = 0;
  if (flippedAfterFall) righted = runUntil(s, (x) => !x.car.flipped && x.car.wheelsOnGround === 4, FULL, 120 * 5);
  run(s, 60);
  const p0 = { ...s.car.pos };
  run(s, 120 * 4, FULL);
  const moved = Math.hypot(s.car.pos.x - p0.x, s.car.pos.z - p0.z);
  console.log(`  fall from 120 m: hit at ${Math.max(...land.map((e) => e.impact ?? e.speed)).toFixed(1)} m/s, ${flippedAfterFall ? `flipped, righted in ${(righted * DT).toFixed(2)} s` : 'landed on its wheels'}, then drove ${moved.toFixed(1)} m in 4 s`);
  assert.ok(Math.abs(s.car.pos.y) < 0.2, 'on the plain');
  assert.equal(s.car.flipped, false);
  assert.ok(moved > 30, `drives away: ${moved} m`);
});

test('Spires: the bounce pit throws a car dropped off the wide bridge above Orange\'s top deck', async () => {
  // roll off the wide bridge's -z edge above the pit, between two bollards (4 m apart, at x = 70 and 74)
  const pit = LAYOUT.pit;
  const s = await sessionAt(def, { x: pit.x + 2, y: 36, z: LAYOUT.bridgeZ, yaw: Math.PI });
  let apex = 0, bounced = false;
  // off the edge at 6 m/s, then hold the car level in the air (throttle lifts the nose, brake drops it)
  const level = (c) => input({ throttle: c.pitch > 0.05 ? 1 : 0, brake: c.pitch < -0.05 ? 1 : 0 });
  for (let i = 0; i < 120 * 12; i++) {
    const c = s.car;
    s.step(c.grounded ? input({ throttle: c.speed < 6 ? 1 : 0 }) : level(c));
    // a wheel landing (the controller's flag) or, coming down tail first, the
    // body landing on the pit (session.js chassisBounce): either way the car
    // leaves the pit fast and upward (since sim version 4 the pit is 0.1 m
    // tall and this drop meets it with the tail first)
    if (s._physics.controller.bounced || (s.car.pos.y < 3 && s.car.vel.y > 10)) bounced = true;
    if (bounced) apex = Math.max(apex, s.car.pos.y);
    if (bounced && s.car.vel.y < -1) break;
  }
  console.log(`  bounce pit (bounce ${pit.bounce}): dropped 36 m, rebounded to ${apex.toFixed(1)} m`);
  assert.ok(bounced, 'landed on the pit');
  assert.ok(apex > 80, `apex ${apex}`);
});

// ── the timed run ──

test('Spires: the safe route completes with the reference script; the risky route is clearly faster', async () => {
  const safe = await driveSpires(SAFE_SCRIPT);
  const risky = await driveSpires(RISKY_SCRIPT);
  console.log(`  safe route ${safe.run.time?.toFixed(3)} s, risky route ${risky.run.time?.toFixed(3)} s`);
  assert.ok(safe.run.time !== null, 'the safe route finishes');
  assert.ok(risky.run.time !== null, 'the risky route finishes');
  assert.ok(risky.run.time < safe.run.time * 0.7, 'the risky route is clearly faster');
  assert.equal(replayRun(world(), risky.run).time, risky.run.time);
  assert.deepEqual(safe.run, fixture(), `The safe script no longer produces the fixture. Fix the regression, or bump STUNT_SIM_VERSION (or Spires' version) and run: ${REGENERATE}`);
});

test('fixture: the Spires reference run replays to exactly its recorded time; medals from it', async () => {
  await loadPhysics();
  const w = world();
  const ref = fixture();
  assert.equal(ref.worldId, 'spires');
  const stale = `the fixture is for world version ${ref.worldVersion} / sim version ${ref.simVersion}, but Spires is at version ${w.version} and STUNT_SIM_VERSION is ${STUNT_SIM_VERSION}. Regenerate it: ${REGENERATE}`;
  assert.equal(ref.worldVersion, w.version, stale);
  assert.equal(ref.simVersion, STUNT_SIM_VERSION, stale);
  assert.equal(ref.timed, true);
  const rep = replayRun(w, ref);
  assert.ok(
    rep.finished && rep.time === ref.time,
    `The Spires reference run no longer reproduces: recorded ${ref.time} s, replayed ${rep.finished ? `${rep.time} s` : 'no finish'}.\n` +
      'Something changed how the stunt car moves or the world. If that was not intended, fix the regression.\n' +
      `If it was intended, bump STUNT_SIM_VERSION (physics) or Spires' version (geometry), regenerate: ${REGENERATE}, and re-derive the medals.`,
  );
  const m = w.medals;
  assert.ok(Math.abs(m.bronze - ref.time * 1.15) <= 0.05 + 1e-9, `bronze ${m.bronze} vs ${ref.time * 1.15}`);
  assert.ok(Math.abs(m.silver - ref.time * 0.95) <= 0.05 + 1e-9, `silver ${m.silver}`);
  assert.ok(Math.abs(m.gold - ref.time * 0.85) <= 0.05 + 1e-9, `gold ${m.gold}`);
  console.log(`  reference ${ref.time.toFixed(3)} s; medals gold ${m.gold}, silver ${m.silver}, bronze ${m.bronze}`);
});

// ── performance ──

test('performance in Spires: build, respawn, and the per-tick cost driving through it', async () => {
  await loadPhysics();
  const t0 = performance.now();
  const w = world();
  const s = createStuntSession(w);
  const build = performance.now() - t0;
  // the safe route's recorded inputs without the countdown: in free roam they
  // drive the same path (through the tunnel, up all three towers, over both bridges)
  const inputs = decodeInputs(fixture().inputs).slice(360);
  const t1 = performance.now();
  for (const inp of inputs) s.step(inp);
  const perTick = (performance.now() - t1) / inputs.length;
  const t2 = performance.now();
  s.respawn();
  const respawnMs = performance.now() - t2;
  s.dispose();
  console.log(`  Spires (${w.blocks.length} blocks): build ${build.toFixed(0)} ms, ${perTick.toFixed(3)} ms per tick over ${inputs.length} ticks, respawn ${respawnMs.toFixed(0)} ms`);
  assert.ok(perTick < 0.5, `${perTick} ms per tick`);
  assert.ok(build < 1000 && respawnMs < 200);
});
