import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadPhysics, createStuntSession, STUNT_CAR } from '../src/stunt/session.js';
import { createStuntWorld } from '../src/stunt/world.js';
import { WORLDS } from '../src/stunt/worlds/index.js';
import {
  DT, NONE, FULL, BRAKE, input, session, sessionAt, run, runUntil, hspeed, wrap,
  axesFromPose, rotate, snapshot, scriptedInput, worldDef,
} from './helpers/stunt-harness.mjs';

const playground = WORLDS.find((d) => d.id === 'playground');
const KMH100 = 100 / 3.6;

test('loadPhysics can be called again; dispose frees the session', async () => {
  await loadPhysics();
  await loadPhysics();
  const s = await session();
  s.step(NONE);
  s.dispose();
  assert.throws(() => s.step(NONE), /after dispose/);
});

test('settles at rest within a second, level at ride height, and stays still', async () => {
  const s = await session();
  run(s, 120);
  const c = s.car;
  assert.ok(Math.abs(c.pos.y) < 0.02, `pos.y ${c.pos.y}`);
  assert.ok(Math.abs(c.pitch) < 0.01 && Math.abs(c.roll) < 0.01, `pitch ${c.pitch} roll ${c.roll}`);
  assert.equal(c.wheelsOnGround, 4);
  assert.ok(c.grounded);
  assert.equal(c.airTime, 0);
  assert.ok(Math.abs(c.groundY) < 1e-3);
  assert.equal(c.flipped, false);
  // settle time: the body's vertical speed stays under 5 cm/s from this tick on
  const s2 = await session();
  let lastMoving = 0;
  for (let i = 0; i < 240; i++) {
    s2.step(NONE);
    if (Math.abs(s2.car.vel.y) > 0.05) lastMoving = i + 1;
  }
  console.log(`  settle time ${(lastMoving * DT).toFixed(3)} s`);
  assert.ok(lastMoving * DT < 1);
  // stays put for 10 s more
  const p0 = { ...c.pos };
  run(s, 1200);
  assert.ok(Math.hypot(c.pos.x - p0.x, c.pos.z - p0.z) < 0.01, 'no creep');
  assert.ok(Math.abs(c.yaw) < 1e-3);
  assert.ok(hspeed(s.car) < 0.01);
});

test('rests on a 10 degree slope without rolling away', async () => {
  // spawn on the middle of a long gentle ramp (it rises toward +z)
  const s = await session([{ shape: 'ramp', pos: [0, 3.5, 0], size: [10, 7, 40] }], { x: 0, y: 3.5, z: 0, yaw: Math.PI / 2 });
  run(s, 240);
  const p0 = { ...s.car.pos };
  run(s, 600);
  assert.ok(Math.hypot(s.car.pos.x - p0.x, s.car.pos.z - p0.z) < 0.05, 'held by the tyres');
  assert.equal(s.car.wheelsOnGround, 4);
});

test('throttle, top speed, 0-100 km/h, braking and reverse', async () => {
  const s = await session();
  run(s, 60);
  const t100 = runUntil(s, (x) => x.car.speed >= KMH100, FULL, 120 * 20) * DT;
  console.log(`  0-100 km/h ${t100.toFixed(2)} s`);
  assert.ok(t100 > 3.3 && t100 < 4.8, `0-100 in ${t100}`);
  assert.ok(s.car.throttle === 1 && s.car.brake === 0);

  // braking distance from 100 km/h
  const z0 = s.car.pos.z;
  const tStop = runUntil(s, (x) => x.car.speed <= 0.05, BRAKE, 120 * 10) * DT;
  const dist = s.car.pos.z - z0;
  console.log(`  100-0 km/h ${dist.toFixed(1)} m in ${tStop.toFixed(2)} s`);
  assert.ok(dist > 25 && dist < 45, `braking distance ${dist}`);
  assert.ok(Math.abs(s.car.pitch) < 0.1, 'no nose-plant');

  // holding brake at a standstill reverses
  run(s, 240, BRAKE);
  assert.ok(s.car.speed < -3, `reversing at ${s.car.speed}`);
  assert.ok(s.car.speed >= -STUNT_CAR.reverseMaxSpeed - 0.5);
  assert.ok(s.car.pos.z < z0 + dist, 'moving backwards');

  // top speed
  const s2 = await session();
  run(s2, 120 * 40, FULL);
  console.log(`  top speed ${s2.car.speed.toFixed(1)} m/s`);
  assert.ok(s2.car.speed > 50 && s2.car.speed < 60, `top speed ${s2.car.speed}`);
  assert.ok(Math.abs(s2.car.pos.x) < 0.5, 'runs straight');
  assert.ok(Math.abs(s2.car.pitch) < 0.05 && Math.abs(s2.car.roll) < 0.02);
});

test('steering sign: steer -1 turns left (yaw up) and moves the car toward +x', async () => {
  const s = await session();
  run(s, 240, FULL);
  assert.ok(Math.abs(s.car.yaw) < 1e-3 && Math.abs(s.car.pos.x) < 1e-2);
  run(s, 60, input({ throttle: 0.5, steer: -1 }));
  assert.ok(s.car.steerAngle > 0, 'positive steerAngle = left');
  assert.ok(s.car.yaw > 0.2, `yaw ${s.car.yaw}`);
  assert.ok(s.car.pos.x > 0.5, `x ${s.car.pos.x}`);
  // and right turns the other way
  const r = await session();
  run(r, 240, FULL);
  run(r, 60, input({ throttle: 0.5, steer: 1 }));
  assert.ok(r.car.yaw < -0.2 && r.car.pos.x < -0.5);
});

test('steering is smoothed and the lock shrinks with speed', async () => {
  const s = await session();
  run(s, 30);
  s.step(input({ steer: -1 }));
  assert.ok(s.car.steerAngle > 0 && s.car.steerAngle < STUNT_CAR.steerMax * 0.2, 'one tick is a small step');
  run(s, 60, input({ steer: -1 }));
  const lockSlow = s.car.steerAngle;
  assert.ok(Math.abs(lockSlow - STUNT_CAR.steerMax) < 0.05, `full lock at rest ${lockSlow}`);
  const f = await session();
  run(f, 120 * 8, FULL);
  run(f, 30, input({ throttle: 1, steer: -1 }));
  assert.ok(f.car.steerAngle < lockSlow * 0.3, `lock at ${f.car.speed.toFixed(0)} m/s is ${f.car.steerAngle}`);
});

test('a wide corner flat out stays on four wheels', async () => {
  const s = await session();
  run(s, 120 * 6, FULL); // ~ 35 m/s
  let maxRoll = 0;
  let minWheels = 4;
  for (let i = 0; i < 120 * 6; i++) {
    s.step(input({ throttle: 1, steer: -0.5 }));
    maxRoll = Math.max(maxRoll, Math.abs(s.car.roll));
    minWheels = Math.min(minWheels, s.car.wheelsOnGround);
  }
  assert.ok(s.car.speed > 25, `still fast: ${s.car.speed}`);
  assert.ok(maxRoll < 0.15, `body roll ${maxRoll}`);
  assert.equal(minWheels, 4);
  assert.equal(s.car.flipped, false);
});

test('no tunnelling: a flat-out run at a 0.5 m wall stops at it', async () => {
  // the wall's near face is at z = 999.75; the car's nose is 2.1 m ahead of its centre
  const s = await session([{ shape: 'box', pos: [0, 2, 1000], size: [400, 4, 0.5] }]);
  const ev = [];
  let vMax = 0;
  let maxZ = -Infinity;
  for (let i = 0; i < 120 * 35; i++) {
    s.step(FULL);
    ev.push(...s.drainEvents());
    vMax = Math.max(vMax, s.car.speed);
    maxZ = Math.max(maxZ, s.car.pos.z);
  }
  // the car may slew sideways against the wall after the hit (M6's slippery
  // chassis), so its centre can come within half its width (0.95 m) of the face
  assert.ok(maxZ < 999.75 - 0.9, `the car's centre got to z = ${maxZ}`);
  assert.ok(vMax > 50, `hit it at ${vMax} m/s`);
  const impacts = ev.filter((e) => e.type === 'impact');
  assert.ok(impacts.length >= 1, 'an impact event');
  assert.ok(impacts[0].speed > 30, `impact speed ${impacts[0].speed}`);
});

test('no tunnelling: a drop from 40 m lands on a 0.25 m platform', async () => {
  const s = await session([{ shape: 'box', pos: [0, 9.875, 0], size: [20, 0.25, 20] }], { x: 0, y: 50, z: 0, yaw: 0 });
  const ev = [];
  let minY = Infinity;
  let vMin = 0;
  for (let i = 0; i < 120 * 8; i++) {
    s.step(NONE);
    ev.push(...s.drainEvents());
    minY = Math.min(minY, s.car.pos.y);
    vMin = Math.min(vMin, s.car.vel.y);
  }
  assert.ok(vMin < -25, `fell at ${vMin} m/s`);
  assert.ok(minY > 9.5, `lowest ${minY}`);
  assert.ok(Math.abs(s.car.pos.y - 10) < 0.05, `rests on top: ${s.car.pos.y}`);
  assert.ok(Math.abs(s.car.groundY - 10) < 0.01);
  const land = ev.find((e) => e.type === 'land');
  assert.ok(land && land.airTime > 2.5 && land.impact > 25, JSON.stringify(land));
});

test('driving off a ledge: gravity, airTime, a land event, wheels 4 -> 0 -> 4', async () => {
  const s = await session([{ shape: 'box', pos: [0, 2.5, 10], size: [10, 5, 30] }], { x: 0, y: 5, z: 0, yaw: 0 });
  run(s, 60);
  assert.ok(Math.abs(s.car.pos.y - 5) < 0.02 && Math.abs(s.car.groundY - 5) < 0.01);
  const seen = [];
  const ev = [];
  let air = 0;
  let prevVy = 0;
  let maxAir = 0;
  const accels = [];
  for (let i = 0; i < 120 * 6; i++) {
    s.step(s.car.pos.z < 20 ? input({ throttle: 0.6 }) : NONE);
    ev.push(...s.drainEvents());
    const c = s.car;
    if (seen[seen.length - 1] !== c.wheelsOnGround) seen.push(c.wheelsOnGround);
    if (c.wheelsOnGround === 0) {
      air++;
      maxAir = Math.max(maxAir, c.airTime);
      // free fall: well clear of both the ledge and the plain
      if (air > 30 && c.pos.y > 2 && ev.length === 0) accels.push((c.vel.y - prevVy) / DT);
      assert.ok(Math.abs(c.airTime - air * DT) < 1e-9, 'airTime counts the ticks in the air');
      assert.ok(!c.grounded);
    } else {
      assert.equal(c.airTime, 0);
    }
    prevVy = c.vel.y;
  }
  assert.ok(seen.includes(0), 'left the ground');
  assert.equal(seen[seen.length - 1], 4, 'back on four wheels');
  assert.ok(maxAir > 0.4, `airTime ${maxAir}`);
  const g = accels.reduce((a, b) => a + b, 0) / accels.length;
  assert.ok(accels.length > 20);
  assert.ok(Math.abs(g + 9.81) < 0.3, `vertical acceleration in the air ${g}`);
  const land = ev.find((e) => e.type === 'land');
  assert.ok(land, 'land event');
  assert.ok(Math.abs(land.airTime - maxAir) < 0.02 && land.impact > 5, JSON.stringify(land));
  assert.ok(Math.abs(s.car.groundY) < 0.01, 'on the plain again');
});

test('groundY reads the wedge exactly under the car', async () => {
  // ramp 4 m high over 20 m: surface height at z is 2 + z / 5
  for (const z of [-5, 0, 5]) {
    const s = await session([{ shape: 'ramp', pos: [0, 2, 0], size: [10, 4, 20] }], { x: 0, y: 20, z, yaw: Math.PI / 2 });
    s.step(NONE);
    assert.ok(Math.abs(s.car.groundY - (2 + z / 5)) < 0.01, `z ${z}: groundY ${s.car.groundY}`);
  }
});

/** Kicker launch; returns the pitch after `airTicks` in the air with the given air input. */
async function kickerFlight(airInput, airTicks = 70) {
  const s = await session([{ shape: 'ramp', pos: [0, 1, 40], size: [8, 2, 8] }]);
  let inAir = 0;
  let launched = false;
  for (let i = 0; i < 120 * 8 && inAir < airTicks; i++) {
    const c = s.car;
    if (c.wheelsOnGround === 0 && c.pos.z > 40) launched = true;
    s.step(launched ? airInput : c.speed < 22 ? FULL : NONE);
    if (launched && s.car.wheelsOnGround === 0) inAir++;
  }
  return { s, launched, inAir };
}

test('a ramp launches the car; air control pitches it', async () => {
  const free = await kickerFlight(NONE);
  assert.ok(free.launched && free.inAir === 70, 'airborne for 70 ticks');
  assert.ok(free.s.car.pos.y > 1.5, `flying at ${free.s.car.pos.y}`);
  const up = await kickerFlight(input({ throttle: 1 }));
  const down = await kickerFlight(input({ brake: 1 }));
  const p0 = free.s.car.pitch, pu = up.s.car.pitch, pd = down.s.car.pitch;
  // pitch > 0 is nose down
  assert.ok(pu < p0 - 0.1, `throttle lifts the nose: ${pu} vs ${p0}`);
  assert.ok(pd > p0 + 0.1, `brake drops the nose: ${pd} vs ${p0}`);
  const yawL = await kickerFlight(input({ steer: -1 }));
  assert.ok(wrap(yawL.s.car.yaw - free.s.car.yaw) > 0.1, 'steering yaws the car in the air');
  // M6 strengths: 0.58 s of full input turns the car a good way, but not over
  // (M5's modest control stayed under 1 rad; it now allows flips off big ramps)
  console.log(`  kicker, 0.58 s of air input: pitch ${(pu - p0).toFixed(2)} / +${(pd - p0).toFixed(2)} rad, yaw ${wrap(yawL.s.car.yaw - free.s.car.yaw).toFixed(2)} rad`);
  assert.ok(Math.abs(pu - p0) > 0.6 && Math.abs(pd - p0) > 0.6);
  assert.ok(Math.abs(pu - p0) < Math.PI / 2 && Math.abs(pd - p0) < Math.PI / 2);
});

test('a bouncy block throws the car higher than an ordinary one', async () => {
  const apex = async (bounce) => {
    const s = await session([{ shape: 'box', pos: [0, 0.5, 0], size: [12, 1, 12], bounce }], { x: 0, y: 11, z: 0, yaw: 0 });
    let touched = false;
    let best = 0;
    for (let i = 0; i < 120 * 5; i++) {
      s.step(NONE);
      if (s.car.wheelsOnGround > 0 || s.car.pos.y < 1.5) touched = true;
      if (touched) best = Math.max(best, s.car.pos.y);
    }
    return best;
  };
  const plain = await apex(undefined);
  const bouncy = await apex(0.9);
  console.log(`  rebound apex: ordinary ${plain.toFixed(2)} m, bouncy ${bouncy.toFixed(2)} m (dropped from 10 m above the block)`);
  assert.ok(bouncy > plain + 2, `${bouncy} vs ${plain}`);
});

test('clipping a wedge with one side rolls the car onto its roof; flipped; cameraYaw stays smooth', async () => {
  // a narrow 1.2 m wedge under the left wheels only
  const s = await session([{ shape: 'ramp', pos: [0.9, 0.6, 40], size: [1.2, 1.2, 3] }]);
  let maxCamStep = 0;
  let maxRoll = 0;
  let prev = s.car.cameraYaw;
  const flippedAt = [];
  for (let i = 0; i < 120 * 10; i++) {
    const c = s.car;
    s.step(c.pos.z < 36 && c.speed < 17 ? FULL : NONE);
    maxCamStep = Math.max(maxCamStep, Math.abs(wrap(s.car.cameraYaw - prev)));
    prev = s.car.cameraYaw;
    maxRoll = Math.max(maxRoll, Math.abs(s.car.roll));
    if (s.car.flipped) flippedAt.push(i);
  }
  const c = s.car;
  assert.ok(maxRoll > 2.5, `rolled ${maxRoll}`);
  assert.ok(c.flipped, 'flipped at rest');
  assert.ok(Math.abs(Math.abs(c.roll) - Math.PI) < 0.2, `on its roof: roll ${c.roll}`);
  assert.ok(Math.abs(c.pos.y - STUNT_CAR.carHeight) < 0.05, 'origin sits a car height up when upside down');
  assert.equal(c.wheelsOnGround, 0);
  assert.ok(flippedAt[0] > 0 && flippedAt.length === 1200 - flippedAt[0], 'flipped stays true once at rest');
  assert.ok(maxCamStep < 0.05, `cameraYaw step ${maxCamStep} rad/tick`);
  // the same clip a little slower or faster rolls it too (not a knife-edge
  // setup); from about 19 m/s (sim version 3) it goes all the way round and
  // lands back on its wheels
  for (const v of [15, 18, 19]) {
    const t = await session([{ shape: 'ramp', pos: [0.9, 0.6, 40], size: [1.2, 1.2, 3] }]);
    let most = 0;
    run(t, 120 * 10, (i, x) => {
      most = Math.max(most, Math.abs(x.car.roll));
      return x.car.pos.z < 36 && x.car.speed < v ? FULL : NONE;
    });
    assert.ok(most > 2.5, `rolled at ${v} m/s: ${most}`);
    if (v < 19) assert.ok(t.car.flipped, `on its roof at ${v} m/s`);
  }
});

test('cameraYaw follows travel, keeps the heading when slow, and is smoothed', async () => {
  const s = await session();
  assert.equal(s.car.cameraYaw, 0);
  run(s, 240, FULL);
  run(s, 120, input({ throttle: 0.6, steer: -1 }));
  const travel = Math.atan2(s.car.vel.x, s.car.vel.z);
  assert.ok(Math.abs(wrap(s.car.cameraYaw - travel)) < 0.4, 'roughly behind the travel');
  assert.ok(Math.abs(wrap(s.car.cameraYaw - travel)) > 1e-4, 'but lagging (smoothed)');
  run(s, 600, BRAKE); // stop and reverse
  assert.ok(s.car.speed < -2);
  run(s, 240, BRAKE);
  assert.ok(Math.abs(wrap(s.car.cameraYaw - s.car.yaw)) < 0.05, 'reversing: behind the heading, not the travel');
});

test('determinism: the same inputs twice give bit-identical motion', async () => {
  const world = createStuntWorld(playground);
  await loadPhysics();
  const a = createStuntSession(world);
  const b = createStuntSession(world);
  const evA = run(a, 2400, scriptedInput);
  const evB = run(b, 2400, scriptedInput);
  assert.equal(snapshot(a), snapshot(b));
  assert.deepEqual(evA, evB);
  const qa = a._physics.body.rotation();
  const qb = b._physics.body.rotation();
  assert.deepEqual([qa.x, qa.y, qa.z, qa.w], [qb.x, qb.y, qb.z, qb.w]);
  assert.ok(a.car.pos.z !== 0 && a.time === 20, 'it actually drove');
});

test('respawn: back to a fresh state, and a replay matches the first run', async () => {
  const world = createStuntWorld(playground);
  await loadPhysics();
  const fresh = createStuntSession(world);
  const s = createStuntSession(world);
  const ev1 = run(s, 2400, scriptedInput);
  const first = snapshot(s);
  s.step(FULL); // leave an undrained tick
  s.respawn();
  assert.equal(snapshot(s), snapshot(fresh), 'same state as a fresh session');
  assert.equal(s.time, 0);
  assert.deepEqual(s.drainEvents(), [], 'events cleared');
  const ev2 = run(s, 2400, scriptedInput);
  assert.equal(snapshot(s), first, 'replay after respawn is identical');
  assert.deepEqual(ev2, ev1);
  // twice in a row, and after a crash
  s.respawn();
  s.respawn();
  run(s, 2400, scriptedInput);
  assert.equal(snapshot(s), first);
});

test('Pose conversion: yaw, pitch, roll rebuild the body axes while tumbling', async () => {
  const s = await session([], { x: 0, y: 300, z: 0, yaw: 0.7 });
  const { body } = s._physics;
  body.setAngvel({ x: 2.3, y: -1.1, z: 3.7 }, true);
  let checked = 0;
  let minPitchMargin = Infinity;
  for (let i = 0; i < 240; i++) {
    s.step(NONE);
    if (i % 7 !== 0) continue;
    const q = body.rotation();
    const fwd = rotate(q, 0, 0, 1);
    const up = rotate(q, 0, 1, 0);
    const a = axesFromPose(s.car.yaw, s.car.pitch, s.car.roll);
    for (const k of ['x', 'y', 'z']) {
      assert.ok(Math.abs(a.fwd[k] - fwd[k]) < 1e-5, `tick ${i} forward.${k}`);
      assert.ok(Math.abs(a.up[k] - up[k]) < 1e-5, `tick ${i} up.${k}`);
    }
    // and pos is the body point at ride height under the centre, along the body's down axis
    const t = body.translation();
    assert.deepEqual(s.car.pos, { x: t.x, y: t.y, z: t.z });
    minPitchMargin = Math.min(minPitchMargin, Math.PI / 2 - Math.abs(s.car.pitch));
    checked++;
  }
  assert.ok(checked > 30);
  assert.ok(Math.abs(s.car.roll) > 0 && s.car.wheelsOnGround === 0);
  // the car model origin lines up: at rest, the body's chassis bottom is chassisBottom above pos
  const r = await session();
  run(r, 120);
  const ax = axesFromPose(r.car.yaw, r.car.pitch, r.car.roll);
  assert.ok(Math.abs(ax.up.y - 1) < 1e-4);
});

test('the playground: climb the staircase to the 15 m platform with straight steering', async () => {
  const s = await sessionAt(playground, { x: 55, y: 0, z: -110, yaw: 0 });
  let maxY = 0;
  // 14 m/s up the ramps, 9 m/s on the last one so the car can stop on top
  const target = (c) => (c.pos.y > 10 ? 9 : 14);
  const t = runUntil(s, (x) => x.car.pos.z > -9, (i, x) => input({ throttle: x.car.speed < target(x.car) ? 1 : 0.2 }), 120 * 30);
  maxY = s.car.pos.y;
  assert.ok(t > 0, 'reached the top platform');
  run(s, 120 * 2, BRAKE);
  console.log(`  staircase: top reached in ${(t * DT).toFixed(1)} s, resting at y = ${s.car.pos.y.toFixed(2)}`);
  assert.ok(Math.abs(s.car.pos.y - 15) < 0.05, `on the 15 m platform: ${s.car.pos.y} (was ${maxY})`);
  assert.equal(s.car.flipped, false);
});

test('the playground: cross the 2 m beam with straight steering', async () => {
  const s = await sessionAt(playground, { x: -70, y: 0, z: -100, yaw: 0 });
  let onBeam = 0;
  let minY = Infinity;
  for (let i = 0; i < 120 * 15 && s.car.pos.z < 30; i++) {
    s.step(input({ throttle: s.car.speed < 10 ? 0.6 : 0.1 }));
    const c = s.car;
    if (c.pos.z > -50 && c.pos.z < -14) {
      onBeam++;
      minY = Math.min(minY, c.pos.y);
    }
  }
  assert.ok(onBeam > 120, 'spent time on the beam');
  assert.ok(minY > 5.9, `stayed on top of the beam: lowest y ${minY}`);
  assert.ok(s.car.pos.z >= 30 && Math.abs(s.car.pos.y) < 0.1, 'down the far ramp');
  assert.equal(s.car.flipped, false);
});

test('the playground: the big ramp jump', async () => {
  const s = await sessionAt(playground, { x: -30, y: 0, z: -95, yaw: 0 });
  let takeoff = null;
  let land = null;
  let apex = 0;
  for (let i = 0; i < 120 * 10 && !land; i++) {
    const c = s.car;
    s.step(c.wheelsOnGround > 0 ? FULL : NONE);
    if (!takeoff && s.car.wheelsOnGround === 0 && s.car.pos.z > -20) takeoff = { ...s.car.pos, speed: s.car.speed };
    if (takeoff) apex = Math.max(apex, s.car.pos.y);
    if (takeoff && s.drainEvents().some((e) => e.type === 'land')) land = { ...s.car.pos };
  }
  assert.ok(takeoff && land);
  const dist = land.z - takeoff.z;
  console.log(`  big ramp: takeoff at ${takeoff.speed.toFixed(1)} m/s, apex ${apex.toFixed(1)} m, landed ${dist.toFixed(1)} m from the lip`);
  assert.ok(dist > 25 && apex > 6);
  run(s, 240);
  assert.equal(s.car.flipped, false, 'a clean flat-out jump lands on its wheels');
});

test('performance: 5,000 static boxes, car driving among them', async () => {
  // a 50 x 100 grid of pillars, 8 m apart, with a clear lane down x = 0
  const blocks = [{ shape: 'box', pos: [-196, 1.5, -400], size: [2, 3, 2], repeat: [{ count: 25, step: [8, 0, 0] }, { count: 100, step: [0, 0, 8] }] },
    { shape: 'box', pos: [4, 1.5, -400], size: [2, 3, 2], repeat: [{ count: 25, step: [8, 0, 0] }, { count: 100, step: [0, 0, 8] }] }];
  const t0 = performance.now();
  const s = await session(blocks, { x: 0, y: 0, z: -380, yaw: 0 });
  const build = performance.now() - t0;
  assert.equal(s.world.blocks.length, 5000);
  run(s, 120);
  const n = 1800;
  const t1 = performance.now();
  run(s, n, (i, x) => input({ throttle: x.car.speed < 30 ? 1 : 0, steer: 0.08 * Math.sin(i / 50) }));
  const perTick = (performance.now() - t1) / n;
  const t2 = performance.now();
  s.respawn();
  const respawnMs = performance.now() - t2;
  console.log(`  5,000 blocks: build ${build.toFixed(0)} ms, ${perTick.toFixed(3)} ms per tick, respawn ${respawnMs.toFixed(0)} ms`);
  assert.ok(perTick < 0.6, `${perTick} ms per tick`);
});

test('src/stunt imports no three.js and touches no window or document; Rapier only outside world.js', () => {
  const dir = new URL('../src/stunt/', import.meta.url);
  const files = [...readdirSync(dir).filter((f) => f.endsWith('.js')), ...readdirSync(new URL('worlds/', dir)).map((f) => `worlds/${f}`)];
  assert.ok(files.includes('session.js') && files.includes('worlds/index.js'));
  for (const f of files) {
    const code = readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /from\s+['"]three['"]|import\(\s*['"]three/, `${f} imports three.js`);
    assert.doesNotMatch(code, /\bwindow\b|\bdocument\b/, `${f} touches the DOM`);
    if (f === 'world.js' || f.startsWith('worlds/')) assert.doesNotMatch(code, /rapier/i, `${f} must not import Rapier`);
  }
});
