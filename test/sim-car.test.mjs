import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAR, createCar, stepCar, maxSteerAngle, attitudeOn, takeLanding } from '../src/sim/car.js';
import { SURFACES, surfaceOf } from '../src/sim/surfaces.js';
import { createTrack } from '../src/sim/track.js';
import { TRACKS } from '../src/sim/tracks/index.js';
import { DT, TICK_HZ } from '../src/sim/constants.js';
import { autopilotInput, openGround, testOval } from './helpers/autopilot.mjs';

const G = 9.81;
const FULL = { throttle: 1, brake: 0, steer: 0, handbrake: false };
const COAST = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const BRAKE = { throttle: 0, brake: 1, steer: 0, handbrake: false };

// ---------- helpers ----------

/** Car on open ground of the given surface, heading +Z at speed v. */
function carAt(surface, v) {
  const ground = openGround(surface);
  const car = createCar(ground);
  car.vel.z = v;
  car.speed = v;
  return { car, ground };
}
const speedOf = (car) => Math.hypot(car.vel.x, car.vel.z);
/** Slip angle: > 0 when the nose points left of the direction of travel. */
function betaOf(car) {
  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  return Math.atan2(car.vel.x * -fz + car.vel.z * fx, car.vel.x * fx + car.vel.z * fz);
}
/** Throttle that holds roughly speed v0. */
const holdThrottle = (car, v0) => Math.max(0, Math.min(1, 0.4 + (v0 - speedOf(car)) * 1.5));
/** Acceleration perpendicular to the velocity over the last tick, m/s^2. */
function pathAccel(car, vx, vz) {
  const ax = (car.vel.x - vx) / DT;
  const az = (car.vel.z - vz) / DT;
  return Math.abs(car.vel.x * az - car.vel.z * ax) / speedOf(car);
}

/** Full-lock left step steer at speed v0 with the speed held. Steady values are means over 2..3 s. */
function stepSteer(v0, surface = 'tarmac') {
  const { car, ground } = carAt(surface, v0);
  const yaw = [];
  const lat = [];
  for (let i = 0; i < 3 * TICK_HZ; i++) {
    const vx = car.vel.x;
    const vz = car.vel.z;
    stepCar(car, { throttle: holdThrottle(car, v0), brake: 0, steer: -1, handbrake: false }, ground, DT);
    yaw.push(car.yawRate);
    lat.push(pathAccel(car, vx, vz));
  }
  const mean = (a) => a.slice(2 * TICK_HZ).reduce((x, y) => x + y, 0) / (a.length - 2 * TICK_HZ);
  const steadyYaw = mean(yaw);
  const steadyLat = mean(lat);
  const t90 = (yaw.findIndex((r) => r >= 0.9 * steadyYaw) + 1) * DT;
  return { steadyYaw, t90, g: steadyLat / G, radius: speedOf(car) ** 2 / steadyLat, speed: speedOf(car), beta: betaOf(car) };
}

// ---------- basics ----------

test('steering sign: steer -1 (left) moves +X, steer +1 moves -X', () => {
  for (const [steer, sign] of [[-1, 1], [1, -1]]) {
    const { car, ground } = carAt('tarmac', 10);
    for (let i = 0; i < 0.5 * TICK_HZ; i++) stepCar(car, { ...FULL, steer }, ground, DT);
    assert.ok(car.pos.z > 2, 'drove forward');
    assert.ok(car.pos.x * sign > 1, `steer ${steer}: x = ${car.pos.x}`);
    assert.ok(car.steerAngle * -steer > 0, 'steerAngle positive means left');
    assert.ok(car.yawRate * -steer > 0, 'turning left increases yaw');
  }
});

test('performance: 0-100 km/h about 4 s, top speed about 55 m/s, brakes about 1.3 g', () => {
  const ground = openGround();
  const car = createCar(ground);
  let t100 = null;
  for (let i = 1; i <= 90 * TICK_HZ; i++) {
    stepCar(car, FULL, ground, DT);
    if (t100 === null && car.speed >= 100 / 3.6) t100 = i * DT;
  }
  assert.ok(t100 > 3.3 && t100 < 4.8, `0-100 in ${t100}`);
  assert.ok(car.speed > 52 && car.speed < 58, `top speed ${car.speed}`);

  // braking from 100 km/h (drag small there)
  car.vel.x = 0;
  car.vel.z = 100 / 3.6;
  car.yaw = 0;
  car.speed = car.vel.z;
  let ticks = 0;
  while (car.speed > 0.6 && ticks < 10 * TICK_HZ) {
    stepCar(car, BRAKE, ground, DT);
    ticks++;
  }
  const g = (100 / 3.6) / (ticks * DT) / G;
  assert.ok(g > 1.15 && g < 1.5, `braking ${g} g`);
});

test('brake reverses once stopped', () => {
  const ground = openGround();
  const car = createCar(ground);
  for (let i = 0; i < 2 * TICK_HZ; i++) stepCar(car, BRAKE, ground, DT);
  assert.ok(car.speed < -2, `reversing at ${car.speed}`);
  assert.ok(car.pos.z < -1);
});

test('car reports surface, throttle and brake actually applied', () => {
  const { car, ground } = carAt('dirt', 10);
  assert.equal(car.surface, 'dirt');
  assert.equal(car.throttle, 0);
  assert.equal(car.brake, 0);
  stepCar(car, { throttle: 0.7, brake: 0.2, steer: 0, handbrake: false }, ground, DT);
  assert.equal(car.throttle, 0.7);
  assert.equal(car.brake, 0.2);
  stepCar(car, { throttle: 3, brake: -1, steer: 0, handbrake: false }, ground, DT);
  assert.equal(car.throttle, 1, 'clamped');
  assert.equal(car.brake, 0);
  const grass = carAt(false, 10);
  stepCar(grass.car, COAST, grass.ground, DT);
  assert.equal(grass.car.surface, 'grass');
});

// ---------- handling targets (tarmac) ----------

test('response: full-lock step steer reaches 90% of its steady yaw rate within 0.25 s', (t) => {
  for (const v of [15, 30, 45]) {
    const r = stepSteer(v);
    t.diagnostic(`${v} m/s: t90 ${r.t90.toFixed(3)} s, steady yaw rate ${r.steadyYaw.toFixed(3)} rad/s`);
    assert.ok(r.steadyYaw > 0.2, `${v} m/s: steady yaw rate ${r.steadyYaw}`);
    assert.ok(r.t90 <= 0.25, `${v} m/s: t90 ${r.t90}`);
  }
});

test('response: a 0.1 s tap visibly turns the car at every speed', () => {
  for (const v of [5, 15, 30, 45, 55]) {
    const { car, ground } = carAt('tarmac', v);
    for (let i = 0; i < 0.1 * TICK_HZ; i++) stepCar(car, { throttle: 0.5, brake: 0, steer: -1, handbrake: false }, ground, DT);
    assert.ok(car.steerAngle > 0.7 * maxSteerAngle(v), `${v} m/s: steer angle ${car.steerAngle}`);
    for (let i = 0; i < 0.1 * TICK_HZ; i++) stepCar(car, { throttle: 0.5, brake: 0, steer: 0, handbrake: false }, ground, DT);
    // heading change after 0.2 s, compared with the most the tyres could turn it (grip / v over 0.1 s)
    assert.ok(car.yaw > 0.01, `${v} m/s: yaw ${car.yaw}`);
  }
});

test('grip: steady full-lock lateral acceleration >= 1.8 g at 15-30 m/s, >= 1.4 g near top speed', (t) => {
  for (const v of [15, 20, 25, 30, 40, 53]) {
    const r = stepSteer(v);
    t.diagnostic(`${v} m/s: ${r.g.toFixed(2)} g, radius ${r.radius.toFixed(1)} m, slip ${r.beta.toFixed(3)} rad`);
    const min = v <= 30 ? 1.8 : 1.4;
    assert.ok(r.g >= min, `${v} m/s: ${r.g} g`);
    assert.ok(r.g < 2.4, `${v} m/s: ${r.g} g is too much`);
  }
});

test('grip: full lock at 10 m/s turns on a radius of 9 m or less', (t) => {
  const r = stepSteer(10);
  t.diagnostic(`radius ${r.radius.toFixed(2)} m`);
  assert.ok(r.radius <= 9, `radius ${r.radius}`);
  assert.ok(r.speed > 8, 'speed held');
});

test('overdriving at 30 m/s (full lock, full throttle): nose leads the travel, no spin', (t) => {
  const { car, ground } = carAt('tarmac', 30);
  let maxAbs = 0;
  let leadTicks = 0;
  for (let i = 0; i < 5 * TICK_HZ; i++) {
    stepCar(car, { throttle: 1, brake: 0, steer: -1, handbrake: false }, ground, DT);
    const b = betaOf(car);
    maxAbs = Math.max(maxAbs, Math.abs(b));
    if (i >= 0.5 * TICK_HZ && b > 0.01) leadTicks++;
  }
  t.diagnostic(`slip at the end ${betaOf(car).toFixed(3)} rad, max ${maxAbs.toFixed(3)}`);
  assert.equal(leadTicks, 4.5 * TICK_HZ, 'heading leads the direction of travel throughout');
  assert.ok(maxAbs < Math.PI / 2);
  assert.ok(car.slip > 0, 'slip reported');
});

test('no surface spins the car past 90 degrees without the handbrake', () => {
  for (const id of Object.keys(SURFACES)) {
    for (const throttle of [0, 1]) {
      const { car, ground } = carAt(id, 30);
      for (let i = 0; i < 6 * TICK_HZ; i++) {
        stepCar(car, { throttle, brake: 0, steer: -1, handbrake: false }, ground, DT);
        assert.ok(Math.abs(betaOf(car)) < Math.PI / 2, `${id}, throttle ${throttle}: slip ${betaOf(car)}`);
      }
    }
  }
});

test('lifting off or braking mid-corner tightens the line', () => {
  const curvature = (inp) => {
    const { car, ground } = carAt('tarmac', 30);
    for (let i = 0; i < TICK_HZ; i++) stepCar(car, { throttle: holdThrottle(car, 30), brake: 0, steer: -1, handbrake: false }, ground, DT);
    const h0 = Math.atan2(car.vel.x, car.vel.z);
    let dist = 0;
    for (let i = 0; i < 0.6 * TICK_HZ; i++) {
      stepCar(car, { ...inp, steer: -1, handbrake: false }, ground, DT);
      dist += speedOf(car) * DT;
    }
    return (Math.atan2(car.vel.x, car.vel.z) - h0) / dist;
  };
  const power = curvature({ throttle: 1, brake: 0 });
  const lift = curvature({ throttle: 0, brake: 0 });
  const brake = curvature({ throttle: 0, brake: 0.5 });
  assert.ok(lift > power * 1.05, `lift ${lift} vs power ${power}`);
  assert.ok(brake > lift, `brake ${brake} vs lift ${lift}`);
});

test('handbrake starts a drift that is held on steering and throttle and recovers within a second of release', () => {
  const { car, ground } = carAt('tarmac', 25);
  for (let i = 0; i < 0.5 * TICK_HZ; i++) stepCar(car, { throttle: 0.5, brake: 0, steer: -1, handbrake: true }, ground, DT);
  assert.ok(betaOf(car) > 0.4, `drift angle after 0.5 s of handbrake ${betaOf(car)}`);
  for (let i = 0; i < TICK_HZ; i++) {
    stepCar(car, { throttle: 1, brake: 0, steer: -1, handbrake: false }, ground, DT);
    assert.ok(betaOf(car) > 0.3, `drift held: ${betaOf(car)}`);
  }
  let recovered = null;
  for (let i = 0; i < 2 * TICK_HZ && recovered === null; i++) {
    stepCar(car, { throttle: 0.5, brake: 0, steer: 0, handbrake: false }, ground, DT);
    if (Math.abs(betaOf(car)) < 0.05) recovered = (i + 1) * DT;
  }
  assert.ok(recovered !== null && recovered <= 1, `recovered after ${recovered} s`);
  // steering controls the drift: less lock, less angle
  const angleWith = (steer) => {
    const c = carAt('tarmac', 25);
    for (let i = 0; i < 0.5 * TICK_HZ; i++) stepCar(c.car, { throttle: 0.5, brake: 0, steer: -1, handbrake: true }, c.ground, DT);
    for (let i = 0; i < 0.5 * TICK_HZ; i++) stepCar(c.car, { throttle: 1, brake: 0, steer, handbrake: false }, c.ground, DT);
    return betaOf(c.car);
  };
  assert.ok(angleWith(-0.4) < angleWith(-1) - 0.1, 'easing the lock straightens the drift');
});

// ---------- surfaces ----------

test('SURFACES: every entry is complete; surfaceOf falls back to tarmac', () => {
  const keys = ['grip', 'traction', 'braking', 'dragMul', 'rollingDecel', 'looseness', 'roughness', 'color'];
  for (const id of ['tarmac', 'grass', 'dirt', 'sand', 'ice']) {
    const s = SURFACES[id];
    assert.ok(s, id);
    assert.equal(s.id, id);
    assert.equal(typeof s.name, 'string');
    for (const k of keys) assert.equal(typeof s[k], 'number', `${id}.${k}`);
    assert.ok(s.looseness >= 0 && s.looseness <= 1);
  }
  assert.equal(SURFACES.tarmac.grip, 1);
  assert.equal(SURFACES.tarmac.looseness, 0);
  assert.equal(surfaceOf('nope'), SURFACES.tarmac);
  assert.equal(surfaceOf('ice'), SURFACES.ice);
});

function topSpeed(id) {
  const ground = openGround(id);
  const car = createCar(ground);
  for (let i = 0; i < 90 * TICK_HZ; i++) stepCar(car, FULL, ground, DT);
  return car.speed;
}
function timeTo(id, v) {
  const ground = openGround(id);
  const car = createCar(ground);
  for (let i = 1; i <= 60 * TICK_HZ; i++) {
    stepCar(car, FULL, ground, DT);
    if (car.speed >= v) return i * DT;
  }
  return Infinity;
}
function brakingDistance(id) {
  const { car, ground } = carAt(id, 30);
  while (car.speed > 0.3) stepCar(car, BRAKE, ground, DT);
  return car.pos.z;
}
function coastSpeed(id) {
  const { car, ground } = carAt(id, 30);
  for (let i = 0; i < 5 * TICK_HZ; i++) stepCar(car, COAST, ground, DT);
  return car.speed;
}
/** Largest held speed at which a pursuit driver stays within 3 m of a circle of radius R. */
function corneringSpeed(id, R = 40) {
  const holds = (v0) => {
    const { car, ground } = carAt(id, v0);
    // circle centred at (R, 0); the car starts on it heading +Z, so it turns left
    for (let i = 0; i < 6 * TICK_HZ; i++) {
      const ang = Math.atan2(car.pos.z, car.pos.x - R) - (8 + 0.3 * speedOf(car)) / R;
      const dx = R + R * Math.cos(ang) - car.pos.x;
      const dz = R * Math.sin(ang) - car.pos.z;
      const fx = Math.sin(car.yaw);
      const fz = Math.cos(car.yaw);
      const alpha = Math.atan2(-(dx * -fz + dz * fx), dx * fx + dz * fz);
      const delta = Math.atan((2 * CAR.wheelbase * Math.sin(alpha)) / Math.hypot(dx, dz));
      const steer = Math.max(-1, Math.min(1, -delta / maxSteerAngle(speedOf(car))));
      stepCar(car, { throttle: holdThrottle(car, v0), brake: 0, steer, handbrake: false }, ground, DT);
      if (i > TICK_HZ && Math.abs(Math.hypot(car.pos.x - R, car.pos.z) - R) > 3) return false;
    }
    return true;
  };
  let lo = 3;
  let hi = 60;
  for (let k = 0; k < 12; k++) {
    const m = (lo + hi) / 2;
    if (holds(m)) lo = m;
    else hi = m;
  }
  return lo;
}
/** Seconds until the slip angle falls under 0.05 rad, from 0.5 rad at 25 m/s with the wheel straight. */
function slideRecovery(id) {
  const { car, ground } = carAt(id, 25);
  car.yaw = 0.5;
  for (let i = 1; i <= 10 * TICK_HZ; i++) {
    stepCar(car, { throttle: 0.3, brake: 0, steer: 0, handbrake: false }, ground, DT);
    if (Math.abs(betaOf(car)) < 0.05) return i * DT;
  }
  return Infinity;
}

test('surfaces: top speed, braking distance and cornering speed all differ from tarmac in the expected direction', (t) => {
  const m = {};
  for (const id of Object.keys(SURFACES)) {
    m[id] = { top: topSpeed(id), brake: brakingDistance(id), corner: corneringSpeed(id), coast: coastSpeed(id), to20: timeTo(id, 20), recover: slideRecovery(id) };
    const r = m[id];
    t.diagnostic(
      `${id}: top ${r.top.toFixed(1)} m/s, 0-20 m/s ${r.to20.toFixed(2)} s, brake 30-0 ${r.brake.toFixed(1)} m, ` +
        `R40 corner ${r.corner.toFixed(1)} m/s, coast 5 s from 30 -> ${r.coast.toFixed(1)} m/s, slide recovery ${r.recover.toFixed(2)} s`,
    );
  }
  const tar = m.tarmac;
  for (const id of ['grass', 'dirt', 'sand', 'ice']) {
    assert.ok(m[id].top < tar.top - 2, `${id} top speed ${m[id].top}`);
    assert.ok(m[id].brake > tar.brake * 1.1, `${id} braking distance ${m[id].brake}`);
    assert.ok(m[id].corner < tar.corner - 1, `${id} cornering speed ${m[id].corner}`);
    assert.ok(m[id].recover > tar.recover, `${id} slide recovery ${m[id].recover}`);
  }
  // tarmac itself is sane: R 40 at about 1.6-1.9 g
  assert.ok(tar.corner > 24 && tar.corner < 29, `tarmac corner ${tar.corner}`);
  // sand bogs the car down: slowest of the road surfaces, blunt acceleration, scrubs speed
  assert.ok(m.sand.top < m.dirt.top && m.sand.top < m.ice.top, 'sand has the lowest top speed of the road surfaces');
  assert.ok(m.sand.to20 > tar.to20 * 1.8, `sand 0-20 ${m.sand.to20}`);
  assert.ok(m.sand.coast < tar.coast - 5, 'sand soaks up speed');
  // ice: very little grip or braking, but almost no drag
  assert.ok(m.ice.brake > tar.brake * 2.5, 'ice brakes very poorly');
  assert.ok(m.ice.corner < m.dirt.corner && m.ice.corner < m.sand.corner, 'ice has the least grip');
  assert.ok(m.ice.coast > tar.coast + 1, `ice coasts further: ${m.ice.coast}`);
  assert.ok(m.ice.top > m.dirt.top, 'ice carries speed');
  // a slide on ice lasts clearly longer than on tarmac
  assert.ok(m.ice.recover > tar.recover * 3, `ice recovery ${m.ice.recover} vs tarmac ${tar.recover}`);
});

test('dirt is loose: the tail steps out under power and comes back off it', () => {
  const run = (id, throttle) => {
    const { car, ground } = carAt(id, 20);
    for (let i = 0; i < 2 * TICK_HZ; i++) stepCar(car, { throttle, brake: 0, steer: -1, handbrake: false }, ground, DT);
    return car;
  };
  const tarmac = betaOf(run('tarmac', 1));
  const dirtCar = run('dirt', 1);
  const dirt = betaOf(dirtCar);
  assert.ok(dirt > tarmac + 0.2, `dirt slip ${dirt} vs tarmac ${tarmac}`);
  // ease off and straighten: it comes back within about a second
  let back = null;
  for (let i = 0; i < 2 * TICK_HZ && back === null; i++) {
    stepCar(dirtCar, { throttle: 0.3, brake: 0, steer: 0, handbrake: false }, openGround('dirt'), DT);
    if (Math.abs(betaOf(dirtCar)) < 0.05) back = (i + 1) * DT;
  }
  assert.ok(back !== null && back < 1.2, `dirt slide back after ${back} s`);
});

test('grass is slower than tarmac', () => {
  const run = (onTrack) => {
    const ground = openGround(onTrack);
    const car = createCar(ground);
    for (let i = 0; i < 10 * TICK_HZ; i++) stepCar(car, FULL, ground, DT);
    return car;
  };
  const tarmac = run(true);
  const grass = run(false);
  assert.ok(grass.pos.z < tarmac.pos.z * 0.8, `grass ${grass.pos.z} m vs tarmac ${tarmac.pos.z} m`);
  assert.ok(grass.speed < tarmac.speed * 0.75);
});

// ---------- on a real track ----------

function placeBeforeTightest(track, before, speed) {
  // tightest corner = largest tangent change over a few metres
  const S = track.samples;
  const n = S.length;
  let best = 0;
  let bestK = 0;
  for (let i = 0; i < n; i++) {
    const a = S[(i - 3 + n) % n].tangent;
    const b = S[(i + 3) % n].tangent;
    const k = Math.acos(Math.min(1, a.x * b.x + a.z * b.z));
    if (k > bestK) {
      bestK = k;
      best = i;
    }
  }
  const smp = track.sampleAt(S[best].s - before);
  const car = createCar(track);
  car.pos.x = smp.pos.x;
  car.pos.z = smp.pos.z;
  car.yaw = Math.atan2(smp.tangent.x, smp.tangent.z);
  car.vel.x = smp.tangent.x * speed;
  car.vel.z = smp.tangent.z * speed;
  car.speed = speed;
  const q = track.query(car.pos.x, car.pos.z);
  car.s = q.s;
  car.surface = q.surface;
  return car;
}

test('corners still matter: flat out into the hairpin leaves the road; braking makes it', () => {
  {
    const track = createTrack(TRACKS.find((d) => d.id === 'meadow-loop'));
    const def = track.def;
    const drive = (noBrake) => {
      const car = placeBeforeTightest(track, 70, 35);
      let left = false;
      for (let i = 0; i < 5 * TICK_HZ; i++) {
        stepCar(car, autopilotInput(car, track, { noBrake }), track, DT);
        if (!car.onTrack) left = true;
      }
      return left;
    };
    assert.equal(drive(true), true, `${def.id}: flat out should run wide`);
    assert.equal(drive(false), false, `${def.id}: braking should keep it on the road`);
  }
});

test('CAR exports tunables as plain numbers', () => {
  for (const [k, v] of Object.entries(CAR)) assert.equal(typeof v, 'number', k);
});

// ---------- milestone 3: slopes, banking, crests, jumps, walls ----------

/**
 * A car on `track` at centreline distance s (and lateral offset), grounded on
 * the surface with speed v along its heading, or in the air at `height`.
 */
function placeOn(track, s, v, { lateral = 0, yawOffset = 0, grounded = true, height } = {}) {
  const car = createCar(track);
  const p = track.surfaceAt(s, lateral);
  const smp = track.sampleAt(s);
  const q = track.query(p.x, p.z, s);
  car.yaw = Math.atan2(smp.tangent.x, smp.tangent.z) + yawOffset;
  car.pos.x = p.x;
  car.pos.z = p.z;
  car.pos.y = height ?? q.height;
  car.s = q.s;
  car.lateral = q.lateral;
  car.surface = q.surface;
  car.onTrack = q.onTrack;
  car.grounded = grounded;
  const att = grounded ? attitudeOn(q.normal, car.yaw) : { pitch: 0, roll: 0 };
  car.pitch = att.pitch;
  car.roll = att.roll;
  const cp = Math.cos(att.pitch);
  car.vel.x = Math.sin(car.yaw) * cp * v;
  car.vel.y = -Math.sin(att.pitch) * v;
  car.vel.z = Math.cos(car.yaw) * cp * v;
  car.speed = v;
  return car;
}
/** The car's up axis from yaw, pitch and roll: R = Ry(yaw) Rx(pitch) Rz(roll) applied to (0, 1, 0). */
function upOf(car) {
  const [sy, cy, sp, cpi, sr, cr] = [Math.sin(car.yaw), Math.cos(car.yaw), Math.sin(car.pitch), Math.cos(car.pitch), Math.sin(car.roll), Math.cos(car.roll)];
  return { x: -sr * cy + cr * sp * sy, y: cr * cpi, z: sr * sy + cr * sp * cy };
}
/** The car's forward axis: R applied to (0, 0, 1). */
function forwardOf(car) {
  return { x: Math.sin(car.yaw) * Math.cos(car.pitch), y: -Math.sin(car.pitch), z: Math.cos(car.yaw) * Math.cos(car.pitch) };
}
const dot3 = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
/** Hold roughly speed v on the throttle, wheel straight. */
const holdSpeed = (v) => (car) => ({ throttle: Math.max(0, Math.min(1, 0.4 + (v - car.speed) * 1.5)), brake: 0, steer: 0, handbrake: false });

// Climb 2 -> 10 m over d 60..160, descend to 2 m by 260; second straight at 4 m
// with a left-hand bank (bank < 0) around d 530 and a right-hand bank around d 680.
const hillOval = testOval({
  hKeys: [[0, 2], [60, 2], [160, 10], [260, 2], [380, 4]],
  bKeys: [[0, 0], [480, 0], [500, -0.2], [560, -0.2], [580, 0], [630, 0], [650, 0.2], [710, 0.2], [730, 0]],
});

test('orientation: the up axis rebuilt from yaw, pitch and roll equals the ground normal', () => {
  const spots = { climb: 110, descent: 210, 'left bank': 530, 'right bank': 680 };
  for (const [name, s] of Object.entries(spots)) {
    for (const yawOffset of [0, 0.4, -0.9, 1.6, Math.PI, -2.5]) {
      for (const lateral of [-4, 0, 3]) {
        const car = placeOn(hillOval, s, 3, { yawOffset, lateral });
        stepCar(car, { throttle: 0, brake: 0, steer: 0, handbrake: false }, hillOval, DT);
        assert.equal(car.grounded, true);
        const n = hillOval.query(car.pos.x, car.pos.z, car.s).normal;
        const up = upOf(car);
        const err = Math.hypot(up.x - n.x, up.y - n.y, up.z - n.z);
        assert.ok(err < 1e-9, `${name}, heading ${yawOffset}, lateral ${lateral}: up off the normal by ${err}`);
        assert.ok(Math.abs(dot3(forwardOf(car), n)) < 1e-9, 'forward lies in the ground plane');
        assert.ok(n.y < 0.999, `${name} is not flat`);
      }
    }
  }
  // signs: nose up on the climb (pitch < 0), nose down on the descent; roll > 0 lowers the right side
  const along = (s) => {
    const car = placeOn(hillOval, s, 0);
    stepCar(car, { throttle: 0, brake: 0, steer: 0, handbrake: false }, hillOval, DT);
    return car;
  };
  assert.ok(along(110).pitch < -0.05, 'climbing: nose up');
  assert.ok(along(210).pitch > 0.05, 'descending: nose down');
  assert.ok(along(680).roll > 0.15, 'bank > 0 (right edge low): roll > 0');
  assert.ok(along(530).roll < -0.15, 'bank < 0: roll < 0');
});

test('slopes: a climb slows the car and a descent speeds it', (t) => {
  const slope = testOval({ hKeys: [[0, 0], [20, 0], [40, 1.2], [360, 20.4], [380, 21.6]], straight: 400 }); // 6% from d 40 to 360
  const flat = testOval({ straight: 400 });
  const coast = (track, s0, reverse) => {
    const car = placeOn(track, s0, 25, { yawOffset: reverse ? Math.PI : 0 });
    for (let i = 0; i < 3 * TICK_HZ; i++) stepCar(car, COAST, track, DT);
    assert.equal(car.grounded, true);
    return car.speed;
  };
  const vFlat = coast(flat, 150);
  const vUp = coast(slope, 120);
  const vDown = coast(slope, 300, true);
  t.diagnostic(`coast 3 s from 25 m/s: flat ${vFlat.toFixed(2)}, 6% climb ${vUp.toFixed(2)}, 6% descent ${vDown.toFixed(2)} m/s`);
  // about g * 0.06 * 3 s = 1.8 m/s either way
  assert.ok(vUp < vFlat - 1.4 && vUp > vFlat - 2.2, `climb ${vUp}`);
  assert.ok(vDown > vFlat + 1.4 && vDown < vFlat + 2.2, `descent ${vDown}`);
  // flat out, the climb also costs top speed
  const top = (track, s0) => {
    const car = placeOn(track, s0, 40);
    for (let i = 0; i < 6 * TICK_HZ; i++) stepCar(car, FULL, track, DT);
    return car.speed;
  };
  const [upTop, flatTop] = [top(slope, 40), top(flat, 40)];
  t.diagnostic(`full throttle 6 s from 40 m/s: flat ${flatTop.toFixed(1)}, 6% climb ${upTop.toFixed(1)} m/s`);
  assert.ok(upTop < flatTop - 2, `climb ${upTop} vs flat ${flatTop}`);
});

/** Highest steady speed at which a pursuit driver holds a circle of radius R with the given bank. */
function circleLimit(R, bank) {
  const track = testOval({ hKeys: [[0, 3]], bKeys: [[0, bank]], straight: 0.01, R });
  const holds = (v0) => {
    const car = placeOn(track, 1, v0);
    for (let i = 0; i < 5 * TICK_HZ; i++) {
      const tp = track.sampleAt(car.s + 8 + 0.3 * car.speed).pos;
      const dx = tp.x - car.pos.x;
      const dz = tp.z - car.pos.z;
      const fx = Math.sin(car.yaw);
      const fz = Math.cos(car.yaw);
      const alpha = Math.atan2(-(dx * -fz + dz * fx), dx * fx + dz * fz);
      const delta = Math.atan((2 * CAR.wheelbase * Math.sin(alpha)) / Math.hypot(dx, dz));
      const steer = Math.max(-1, Math.min(1, -delta / maxSteerAngle(car.speed)));
      stepCar(car, { throttle: holdThrottle(car, v0), brake: 0, steer, handbrake: false }, track, DT);
      if (i > TICK_HZ && (Math.abs(car.lateral) > 3 || !car.grounded)) return false;
    }
    return true;
  };
  let lo = 5;
  let hi = 60;
  for (let k = 0; k < 11; k++) {
    const m = (lo + hi) / 2;
    if (holds(m)) lo = m;
    else hi = m;
  }
  return lo;
}

test('banking: a properly banked corner is taken faster than the same corner flat, adverse camber slower', (t) => {
  // the test oval turns left, so bank < 0 (right side high) is banked for the turn
  const flat = circleLimit(40, 0);
  const banked = circleLimit(40, -0.15);
  const adverse = circleLimit(40, 0.15);
  t.diagnostic(`R 40 steady limit: flat ${flat.toFixed(1)}, banked 8.6 deg ${banked.toFixed(1)}, adverse ${adverse.toFixed(1)} m/s`);
  assert.ok(banked > flat * 1.1, `banked ${banked} vs flat ${flat}`);
  assert.ok(adverse < flat * 0.93, `adverse ${adverse} vs flat ${flat}`);
});

test('load: a crest lightens the car (less braking), a dip loads it (more braking)', () => {
  // gentle crest and dip, each with zero slope at the measuring point
  const track = testOval({ hKeys: [[0, 6], [100, 6], [160, 10], [220, 6], [280, 2], [340, 6]], straight: 400 });
  const flat = testOval({ hKeys: [[0, 6]], straight: 400 });
  const decelAt = (tr, s, v) => {
    const car = placeOn(tr, s - v * 0.1, v);
    for (let i = 0; i < 0.2 * TICK_HZ; i++) stepCar(car, BRAKE, tr, DT);
    assert.equal(car.grounded, true);
    return (v - car.speed) / 0.2;
  };
  const v = 26;
  const crest = decelAt(track, 160, v);
  const dip = decelAt(track, 280, v);
  const level = decelAt(flat, 160, v);
  assert.ok(crest < level * 0.85, `crest ${crest} vs flat ${level}`);
  assert.ok(dip > level * 1.1, `dip ${dip} vs flat ${level}`);
});

test('crests: a sharp crest at speed gives airtime; the same crest slowly does not', (t) => {
  const track = testOval({ hKeys: [[0, 0], [100, 0], [160, 6], [220, 0]], straight: 400 }); // takeoff near 30 m/s
  const run = (v) => {
    const car = placeOn(track, 60, v);
    let air = 0;
    let longest = 0;
    let flight = 0;
    for (let i = 0; i < 4 * TICK_HZ; i++) {
      stepCar(car, holdSpeed(v)(car), track, DT);
      if (!car.grounded) {
        air++;
        // 0 on the tick the car leaves the ground, then counting up
        assert.ok(Math.abs(car.airTime - flight) < 1e-9, 'airTime counts the flight');
        flight += DT;
        longest = Math.max(longest, car.airTime);
      } else {
        assert.equal(car.airTime, 0);
        flight = 0;
      }
    }
    return { air, longest };
  };
  const slow = run(15);
  const fast = run(40);
  t.diagnostic(`crest at 15 m/s: ${slow.air} ticks airborne; at 40 m/s: ${fast.air} ticks, longest flight ${fast.longest.toFixed(2)} s`);
  assert.equal(slow.air, 0, 'slowly: stays on the ground');
  assert.ok(fast.longest > 0.3, 'at speed: a real flight');
});

const rampOval = testOval({ hKeys: [[0, 1]], ramps: [{ d: 150, length: 12, height: 2.2 }], straight: 400 });

/** Plan-view flight distance from the ramp lip to touchdown, and the landing. */
function jump(v) {
  const r = rampOval.ramps[0];
  const car = placeOn(rampOval, r.sStart - 20, v);
  let landing = null;
  let tookOff = false;
  for (let i = 0; i < 5 * TICK_HZ && !landing; i++) {
    stepCar(car, holdSpeed(v)(car), rampOval, DT);
    if (!car.grounded) tookOff = true;
    const l = takeLanding(car);
    if (l && tookOff) landing = { ...l, s: car.s, speed: car.speed };
  }
  assert.ok(landing, `landed after the ramp at ${v} m/s`);
  return { distance: landing.s - r.sLip, ...landing };
}

test('ramps: the flight length grows with speed; landing removes the fall and reports it', (t) => {
  const runs = [10, 20, 30, 40].map((v) => ({ v, ...jump(v) }));
  for (const r of runs) t.diagnostic(`${r.v} m/s: ${r.distance.toFixed(1)} m in ${r.airTime.toFixed(2)} s, impact ${r.impact.toFixed(1)} m/s, speed after ${r.speed.toFixed(1)}`);
  for (let i = 1; i < runs.length; i++) assert.ok(runs[i].distance > runs[i - 1].distance + 5, 'longer when faster');
  for (const r of runs) {
    assert.ok(r.airTime > 0.5 && r.impact > 3, 'a real flight');
    assert.ok(r.speed > r.v * 0.85, 'a hard landing costs only a little speed');
  }
});

test('in the air: only a little yaw from the steering, pitch follows the flight path, pedals do nothing', () => {
  const ground = openGround();
  const fly = (input) => {
    const car = createCar(ground);
    car.grounded = false;
    car.pos.y = 30;
    car.vel.z = 30;
    car.vel.y = 3;
    const pitches = [];
    for (let i = 0; i < TICK_HZ; i++) {
      stepCar(car, input, ground, DT);
      pitches.push(car.pitch);
    }
    assert.equal(car.grounded, false);
    return { car, pitches };
  };
  const left = fly({ throttle: 0, brake: 0, steer: -1, handbrake: false }).car;
  assert.ok(left.yaw > 0.1 && left.yaw < CAR.airYawRate, `air yaw after 1 s: ${left.yaw}`);
  const gas = fly(FULL).car;
  const brakes = fly(BRAKE).car;
  assert.deepEqual(gas.vel, brakes.vel, 'throttle and brake have no effect in the air');
  assert.ok(gas.vel.z < 29.5 && gas.vel.z > 28.5, 'a little air drag');
  const { pitches } = fly(COAST);
  // rising at first (nose up, pitch < 0), then nose down as it falls; gradually, never a jump
  assert.ok(pitches[20] < 0 && pitches.at(-1) > 0.1);
  for (let i = 1; i < pitches.length; i++) assert.ok(Math.abs(pitches[i] - pitches[i - 1]) < 0.02);
});

test('landing: pitch and roll settle onto the ground over a few ticks; a hard landing costs a little speed', () => {
  const ground = openGround();
  const drop = (h, pitch = 0.3) => {
    const car = createCar(ground);
    car.grounded = false;
    car.pos.y = h;
    car.vel.z = 30;
    car.pitch = pitch;
    car.roll = -0.2;
    let landedAt = -1;
    const after = [];
    for (let i = 0; i < 3 * TICK_HZ; i++) {
      stepCar(car, COAST, ground, DT);
      if (landedAt < 0 && car.grounded) landedAt = i;
      if (landedAt >= 0) after.push([car.pitch, car.roll, car.speed]);
    }
    return { after, landing: takeLanding(car) };
  };
  const { after } = drop(0.05);
  assert.ok(after[0][0] > 0.1, 'not snapped flat on the touchdown tick');
  assert.ok(Math.abs(after[3][0]) < Math.abs(after[0][0]), 'easing toward the ground');
  assert.equal(after[Math.round(0.25 * TICK_HZ)][0], 0, 'settled within a quarter of a second');
  assert.equal(after[Math.round(0.25 * TICK_HZ)][1], 0);
  const soft = drop(0.5).after[0][2];
  const hard = drop(6).after[0][2];
  assert.ok(hard < soft * 0.97 && hard > soft * 0.85, `hard landing ${hard} vs soft ${soft}`);
});

test('landing sideways is recoverable: no spin, straight again within two seconds', () => {
  const ground = openGround();
  for (const yaw of [0.5, -0.7]) {
    const car = createCar(ground);
    car.grounded = false;
    car.pos.y = 2;
    car.vel.z = 28;
    car.yaw = yaw;
    let straight = null;
    for (let i = 0; i < 4 * TICK_HZ && straight === null; i++) {
      stepCar(car, { throttle: 0.3, brake: 0, steer: 0, handbrake: false }, ground, DT);
      assert.ok(Math.abs(betaOf(car)) < Math.PI / 2, `slip ${betaOf(car)}`);
      if (car.grounded && Math.abs(betaOf(car)) < 0.05) straight = i * DT;
    }
    assert.ok(straight !== null && straight < 2.5, `straight after ${straight} s`);
    assert.ok(car.speed > 15, 'kept going');
  }
});

test("walls: a ramp's back face and sides block the car; it never climbs onto the wedge", () => {
  const r = rampOval.ramps[0];
  const top = (s) => rampOval.surfaceAt(s, 0).y;
  // reversing into the lip from the landing side, and driving at it head on (wrong way)
  for (const [yawOffset, input] of [[0, { throttle: 0, brake: 1, steer: 0, handbrake: false }], [Math.PI, FULL]]) {
    // facing along the track and rolling backward at 8 m/s, or facing the lip at 15 m/s
    const car = placeOn(rampOval, r.sLip + 6, yawOffset ? 15 : -8, { yawOffset });
    let maxRise = 0;
    for (let i = 0; i < 3 * TICK_HZ; i++) {
      stepCar(car, input, rampOval, DT);
      maxRise = Math.max(maxRise, car.pos.y - top(car.s));
      assert.ok(car.s > r.sLip - 0.01, `stayed off the wedge: s ${car.s} vs lip ${r.sLip}`);
    }
    assert.ok(maxRise < 0.05, 'never lifted onto the ramp');
    assert.ok(Math.abs(car.speed) < 3, `stopped at the face: ${car.speed}`);
  }
  // at an angle: deflected along the face, not stopped dead and not lifted
  const car = placeOn(rampOval, r.sLip + 8, 15, { yawOffset: Math.PI - 0.6, lateral: 2 });
  for (let i = 0; i < 2 * TICK_HZ; i++) {
    stepCar(car, { throttle: 0.5, brake: 0, steer: 0, handbrake: false }, rampOval, DT);
    assert.ok(car.pos.y - top(car.s) < 0.05);
  }
  // from the grass beside the wedge, near its high end
  const side = placeOn(rampOval, r.sLip - 2, 10, { lateral: 12, yawOffset: 1.2 });
  for (let i = 0; i < 2 * TICK_HZ; i++) {
    stepCar(side, { throttle: 1, brake: 0, steer: 0, handbrake: false }, rampOval, DT);
    const onWedge = Math.abs(side.lateral) <= 6 && side.s > r.sStart + 3 && side.s < r.sLip;
    assert.ok(!onWedge || side.pos.y < top(side.s) + 0.4, 'not on top of the wedge');
  }
});

test('grass banks are slopes, not walls: the car drives down one and back up', () => {
  const raised = testOval({ hKeys: [[0, 5]], straight: 400 });
  // off the right edge at a shallow angle, slowly: down the bank to the plain
  const car = placeOn(raised, 100, 8, { yawOffset: -0.5, lateral: 3 });
  let minY = Infinity;
  for (let i = 0; i < 4 * TICK_HZ; i++) {
    stepCar(car, { throttle: 0.2, brake: 0, steer: 0, handbrake: false }, raised, DT);
    minY = Math.min(minY, car.pos.y);
  }
  assert.equal(minY, 0, 'reached the plain');
  assert.ok(car.lateral > 6 + 5 * 1.5, 'beyond the bank');
  // back up it, under power
  const up = placeOn(raised, 100, 10, { yawOffset: 0.7, lateral: 6 + 5 * 1.5 + 4 });
  let reached = false;
  for (let i = 0; i < 4 * TICK_HZ && !reached; i++) {
    stepCar(up, FULL, raised, DT);
    if (up.onTrack && up.grounded) reached = true;
  }
  assert.ok(reached, 'climbed back onto the road');
  assert.ok(Math.abs(up.pos.y - 5) < 0.01, 'on the raised road');
  // off the top of the bank at speed: the ground falls away and the car flies
  const fast = placeOn(raised, 100, 35, { yawOffset: -0.35, lateral: 2 });
  let air = 0;
  for (let i = 0; i < 2 * TICK_HZ; i++) {
    stepCar(fast, { throttle: 0.5, brake: 0, steer: 0, handbrake: false }, raised, DT);
    if (!fast.grounded) air++;
  }
  assert.ok(air > 0.1 * TICK_HZ, `airborne for ${air} ticks off the top of the bank`);
});

test('a car moved by hand is re-seated on the ground under it', () => {
  const car = placeOn(hillOval, 110, 10);
  const target = hillOval.surfaceAt(210, 2);
  car.pos.x = target.x;
  car.pos.z = target.z;
  car.pos.y = 50; // grounded, so it is put back on the ground
  stepCar(car, COAST, hillOval, DT);
  assert.equal(car.grounded, true);
  assert.ok(Math.abs(car.pos.y - hillOval.query(car.pos.x, car.pos.z, car.s).height) < 1e-9);
});
