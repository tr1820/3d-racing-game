// Stunt mode, sim version 4: tuned tyre grip (CarTuning.grip, gripOf) and
// power up to 25 (POWER_RANGE). See "Grip" in the header of src/stunt/car.js
// and STUNT_CAR.wheelDriveMaxPower. Measurements: cornering, slalom,
// brakingDistance, stepSteer, hardInput and launch in
// test/helpers/stunt-measure.mjs; the fingerprints in test/helpers/stunt-griphash.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STUNT_CAR } from '../src/stunt/session.js';
import { STANDARD_TOP_SPEED_MS } from '../src/sim/tuning.js';
import { cornering, slalom, brakingDistance, stepSteer, hardInput, launch, flatOut } from './helpers/stunt-measure.mjs';
import { griplessHash, GRIPLESS_TUNING } from './helpers/stunt-griphash.mjs';
import { input, sessionOf, worldDef, snapshot, scriptedInput } from './helpers/stunt-harness.mjs';

const f2 = (x) => x.toFixed(2);
const STD = Object.freeze({ power: 1, topSpeed: 1 });
/** Top speed k, the grip the menu's grip assist gives it (k^2), power k^2 to get there. */
const gripCar = (k) => ({ power: Math.min(25, k * k), topSpeed: k, grip: k * k });
const KS = [2, 3, 5];

// ── tunings without grip: unchanged ──

// sha256 of the car state every 10 ticks over a 3000-tick scripted drive on
// ordinary blocks (no pads), recorded before grip and power 25 were added.
const HASHES = [
  [GRIPLESS_TUNING, 'a1091e98aec4c7d80f6370e69de8b31a49a9165bc09bc5f472a05618c38e73f4'],
  [{ power: 3, topSpeed: 2, grip: 1 }, 'a1091e98aec4c7d80f6370e69de8b31a49a9165bc09bc5f472a05618c38e73f4'],
  [STD, 'a8f9ce10a9db42d7585d2c9b071da7a39e525c7046050f1afcb7426e7fab5f1f'],
  [{ power: 5, topSpeed: 5 }, '0e33111d601343ceb58615a332f986c712f6b1dd1b2565bd72306041fab9cb2c'],
];

test('grip: a tuning without grip (and the standard car, and the old maximum car) moves exactly as before grip existed', async () => {
  for (const [tuning, hash] of HASHES) assert.equal(await griplessHash(tuning), hash, JSON.stringify(tuning));
});

// ── cornering, roll, braking ──

test('grip: with grip k^2 the car holds a 60 m corner at about k times the standard car\'s speed, without rolling', async () => {
  const std = await cornering(STD, 60);
  console.log(`  standard car: ${f2(std.speed)} m/s on a 60 m radius (roll ${f2(std.maxRoll)} rad)`);
  assert.ok(std.speed > 25 && std.speed < 32, `standard: ${std.speed}`);
  for (const k of KS) {
    const r = await cornering(gripCar(k), 60, { from: 10 * k, rate: 0.5 * k });
    const ratio = r.speed / (k * std.speed);
    console.log(`  grip ${k * k}: ${f2(r.speed)} m/s = ${f2(r.speed / std.speed)} x standard (k = ${k}); roll ${f2(r.maxRoll)} rad, slide ${f2(r.maxSlide)} rad`);
    assert.ok(r.speed !== null && Math.abs(ratio - 1) < 0.2, `k ${k}: ${JSON.stringify(r)}`);
    assert.ok(r.maxRoll < 0.1 && !r.flipped, `k ${k}: ${JSON.stringify(r)}`);
  }
});

test('grip: a flat-out slalom at full lock keeps the roll under 0.1 rad and all wheels down', async () => {
  const std = await slalom(STD, 0.95 * STANDARD_TOP_SPEED_MS);
  console.log(`  standard car: roll ${f2(std.maxRoll)} rad`);
  for (const k of KS) {
    const r = await slalom(gripCar(k), 0.95 * STANDARD_TOP_SPEED_MS * k);
    console.log(`  grip ${k * k} from ${f2(0.95 * STANDARD_TOP_SPEED_MS * k)} m/s: roll ${f2(r.maxRoll)} rad, fewest wheels ${r.minWheels}, yaw rate up to ${f2(r.maxYawRate)} rad/s`);
    assert.ok(r.maxRoll < 0.1 && r.minWheels >= 3 && !r.flipped, `k ${k}: ${JSON.stringify(r)}`);
  }
});

test('grip: from its top speed a car with grip k^2 stops in about the standard car\'s distance, straight and level', async () => {
  const std = await brakingDistance(STD, STANDARD_TOP_SPEED_MS);
  console.log(`  standard car from ${STANDARD_TOP_SPEED_MS} m/s: ${f2(std.distance)} m in ${f2(std.time)} s, pitch ${f2(std.maxPitch)} rad`);
  for (const k of KS) {
    const r = await brakingDistance(gripCar(k), STANDARD_TOP_SPEED_MS * k);
    console.log(`  grip ${k * k} from ${STANDARD_TOP_SPEED_MS * k} m/s: ${f2(r.distance)} m in ${f2(r.time)} s, pitch ${f2(r.maxPitch)} rad`);
    assert.ok(Math.abs(r.distance / std.distance - 1) < 0.3, `k ${k}: ${r.distance} vs ${std.distance}`);
    assert.ok(r.sideways < 0.5 && Math.abs(r.yaw) < 0.05 && r.maxPitch < 0.1 && r.wheels >= 3, `k ${k}: ${JSON.stringify(r)}`);
  }
});

// ── steering ──

test('grip: a step steer at 100 m/s settles without oscillating', async () => {
  for (const k of KS) {
    for (const steer of [-0.5, -1]) {
      const r = await stepSteer(gripCar(k), 100, steer);
      console.log(`  grip ${k * k}, steer ${steer}: yaw rate ${f2(r.final)} rad/s, overshoot ${Math.round(r.overshoot * 100)} %, ${r.crossings} crossings of a 5 % band, roll ${f2(r.maxRoll)} rad, slide ${f2(r.maxSlide)} rad`);
      assert.ok(r.overshoot < 0.15 && r.crossings <= 1, `k ${k}, steer ${steer}: ${JSON.stringify(r)}`);
      assert.ok(r.minWheels === 4 && !r.flipped && r.maxRoll < 0.1 && r.maxSlide < 0.1, `k ${k}, steer ${steer}: ${JSON.stringify(r)}`);
    }
  }
});

test('grip: no snap spins: hard inputs at speed build the yaw rate at most yawAccelMax x grip^(1/4), and the car stays on its wheels', async () => {
  const cases = [
    ['full lock, lifting off', input({ steer: -1 })],
    ['full lock on the throttle', input({ steer: -1, throttle: 1 })],
    ['full lock and full brake', input({ steer: -1, brake: 1 })],
    ['full lock and the handbrake', input({ steer: -1, handbrake: true })],
  ];
  for (const k of [3, 5]) {
    const lim = STUNT_CAR.yawAccelMax * Math.pow(k * k, 0.25);
    for (const v of [50, 100, 250]) {
      if (v > STANDARD_TOP_SPEED_MS * k) continue;
      for (const [name, held] of cases) {
        const r = await hardInput(gripCar(k), v, held);
        const what = `grip ${k * k} at ${v} m/s, ${name}: ${JSON.stringify(r)}`;
        assert.ok(r.maxAccel <= lim * 1.05, `${what}: yaw acceleration`);
        assert.ok(r.minWheels >= 3 && !r.flipped && r.maxRoll < 0.1, `${what}: off its wheels`);
        // only the handbrake swings the tail round (on purpose)
        if (!held.handbrake) assert.ok(r.maxSlide < 1, `${what}: spun`);
        if (v === 100) console.log(`  grip ${k * k} at ${v} m/s, ${name}: yaw rate up to ${f2(r.maxRate)} rad/s (${f2(r.maxAccel)} rad/s^2), slide up to ${f2(r.maxSlide)} rad`);
      }
    }
  }
});

test('grip: a high-grip car can still be rolled by a ramp under one side', async () => {
  // the stunt-session test's wedge under the left wheels, at the same speed
  for (const tuning of [STD, gripCar(5)]) {
    const s = await sessionOf(worldDef([{ shape: 'ramp', pos: [0.9, 0.6, 40], size: [1.2, 1.2, 3] }]), { tuning });
    let maxRoll = 0;
    for (let i = 0; i < 120 * 6; i++) {
      const c = s.car;
      s.step(c.pos.z < 36 && c.speed < 17 ? input({ throttle: 1 }) : input({}));
      maxRoll = Math.max(maxRoll, Math.abs(s.car.roll));
    }
    console.log(`  ${JSON.stringify(tuning)}: a wedge under one side at 17 m/s rolls it ${f2(maxRoll)} rad`);
    assert.ok(maxRoll > 1.2, `${JSON.stringify(tuning)}: ${maxRoll}`);
  }
});

test('grip: deterministic, and a grip run is not the grip-less one', async () => {
  const a = await sessionOf(worldDef([{ shape: 'ramp', pos: [0, 0.5, 40], size: [10, 1, 6] }]), { tuning: gripCar(4) });
  const b = await sessionOf(worldDef([{ shape: 'ramp', pos: [0, 0.5, 40], size: [10, 1, 6] }]), { tuning: gripCar(4) });
  const c = await sessionOf(worldDef([{ shape: 'ramp', pos: [0, 0.5, 40], size: [10, 1, 6] }]), { tuning: { power: 16, topSpeed: 4 } });
  let differs = false;
  for (let i = 0; i < 2400; i++) {
    a.step(scriptedInput(i)); b.step(scriptedInput(i)); c.step(scriptedInput(i));
    if (i % 100 === 0) assert.equal(snapshot(a), snapshot(b), `tick ${i}`);
    if (snapshot(a) !== snapshot(c)) differs = true;
  }
  assert.ok(differs);
  assert.deepEqual(a.exportRun().tuning, { power: 16, topSpeed: 4, grip: 16 });
});

// ── power up to 25 ──

test('power: 0-100 km/h and time to 90 % of top speed across the range, with and without grip', async () => {
  const std = (await flatOut(STD, 60)).top;
  const cases = [[1, 1], [5, 5], [25, 5], [25, 1], [4, 2]];
  const base = await launch(STD, std);
  for (const [p, T] of cases) {
    for (const grip of T > 1 ? [1, T * T] : [1]) {
      const tuning = { power: p, topSpeed: T, ...(grip > 1 ? { grip } : {}) };
      const r = await launch(tuning, std * T, { seconds: 120 });
      console.log(`  power ${p}, top speed ${T}, grip ${grip}: 0-100 km/h ${r.t100.toFixed(3)} s, 90 % of ${f2(std * T)} m/s in ${f2(r.tTop)} s; pitch ${f2(r.maxPitch)} rad`);
      // the engine's power scales with p x T (gearing), so time to a fraction of top speed goes as T / p
      assert.ok(Math.abs(r.tTop / ((base.tTop * T) / p) - 1) < 0.15, `${JSON.stringify(tuning)}: ${r.tTop} s`);
      // 0-100 km/h as 1 / p, the launch limit (maxDriveAccel x p) included
      assert.ok(Math.abs(r.t100 / (base.t100 / p) - 1) < 0.2, `${JSON.stringify(tuning)}: ${r.t100} s`);
      assert.ok(r.finite && r.minWheels === 4 && r.maxSide < 0.01 && r.maxYaw < 0.001 && r.maxPitch < 0.05, `${JSON.stringify(tuning)}: ${JSON.stringify(r)}`);
    }
  }
});

test('power: a launch at power 25 stays finite, straight and on its wheels, also with a touch of steering', async () => {
  for (const tuning of [{ power: 25, topSpeed: 1 }, { power: 25, topSpeed: 5 }, { power: 25, topSpeed: 5, grip: 25 }, { power: 25, topSpeed: 2, grip: 4 }, { power: 10, topSpeed: 3 }]) {
    for (const steer of [0, 0.1, -0.2]) {
      const s = await sessionOf(worldDef([]), { tuning });
      let minWheels = 4, maxSlide = 0, maxRoll = 0, maxPitch = 0, finite = true;
      for (let i = 0; i < 240; i++) {
        s.step(input({ throttle: 1, steer }));
        const c = s.car;
        finite &&= [c.pos.x, c.pos.y, c.pos.z, c.vel.x, c.vel.y, c.vel.z, c.yaw, c.pitch, c.roll].every(Number.isFinite);
        minWheels = Math.min(minWheels, c.wheelsOnGround);
        maxRoll = Math.max(maxRoll, Math.abs(c.roll));
        maxPitch = Math.max(maxPitch, Math.abs(c.pitch));
        if (Math.hypot(c.vel.x, c.vel.z) > 5) maxSlide = Math.max(maxSlide, Math.abs(Math.atan2(Math.sin(c.yaw - Math.atan2(c.vel.x, c.vel.z)), Math.cos(c.yaw - Math.atan2(c.vel.x, c.vel.z)))));
      }
      const c = s.car;
      if (steer !== 0) console.log(`  ${JSON.stringify(tuning)}, steer ${steer}: after 2 s at ${f2(Math.hypot(c.vel.x, c.vel.z))} m/s, slide up to ${f2(maxSlide)} rad, roll ${f2(maxRoll)} rad`);
      assert.ok(finite && minWheels === 4 && maxRoll < 0.1 && maxPitch < 0.05, `${JSON.stringify(tuning)} steer ${steer}`);
      // Without grip a strong engine steps the tail out when steering on full
      // power, as the old maximum (power 5: 0.43 rad at steer -0.2) did; that
      // is the grip assist's job, kept on purpose. It never spins.
      assert.ok(maxSlide < (tuning.grip ? 0.15 : 0.5), `${JSON.stringify(tuning)} steer ${steer}: spun (slide ${maxSlide})`);
      if (steer === 0) assert.ok(Math.abs(c.pos.x) < 0.01 && Math.abs(c.yaw) < 0.001, `${JSON.stringify(tuning)}: not straight`);
      s.dispose();
    }
  }
});

test('power: a power-25 launch is deterministic', async () => {
  const runOnce = async () => {
    const s = await sessionOf(worldDef([{ shape: 'ramp', pos: [0, 0.5, 60], size: [10, 1, 6] }]), { tuning: { power: 25, topSpeed: 5 } });
    for (let i = 0; i < 1200; i++) s.step(scriptedInput(i));
    const out = snapshot(s);
    s.dispose();
    return out;
  };
  assert.equal(await runOnce(), await runOnce());
});
