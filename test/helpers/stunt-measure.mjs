// Measurements of the stunt car's handling (milestone 6 tuning targets).
// Each function builds a small scene, drives it with scripted inputs and returns
// numbers. Used by test/stunt-tuning.test.mjs, and printable on their own:
//   node test/helpers/stunt-measure.mjs
import { fileURLToPath } from 'node:url';
import { createStuntWorld } from '../../src/stunt/world.js';
import { loadPhysics, createStuntSession } from '../../src/stunt/session.js';
import { WORLDS } from '../../src/stunt/worlds/index.js';
import { DT, TICK_HZ } from '../../src/sim/constants.js';
import { steerLock } from '../../src/stunt/car.js';

const NONE = Object.freeze({ throttle: 0, brake: 0, steer: 0, handbrake: false });
const FULL = Object.freeze({ throttle: 1, brake: 0, steer: 0, handbrake: false });
const input = (o) => ({ ...NONE, ...o });
const playground = () => WORLDS.find((d) => d.id === 'playground');

async function sessionOn(blocks, spawn = { x: 0, y: 0, z: 0, yaw: 0 }) {
  await loadPhysics();
  return createStuntSession(createStuntWorld({ id: 'measure', name: 'measure', description: '', version: 1, spawn, blocks }));
}

/** Rotate (x, y, z) by quaternion {x, y, z, w}. */
function rot(q, x, y, z) {
  const tx = 2 * (q.y * z - q.z * y);
  const ty = 2 * (q.z * x - q.x * z);
  const tz = 2 * (q.x * y - q.y * x);
  return { x: x + q.w * tx + (q.y * tz - q.z * ty), y: y + q.w * ty + (q.z * tx - q.x * tz), z: z + q.w * tz + (q.x * ty - q.y * tx) };
}
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
/** Angular rate about the body's x (left), y (up), z (forward) axes. */
function bodyRates(s) {
  const { body } = s._physics;
  const q = body.rotation();
  const w = body.angvel();
  return { x: dot(w, rot(q, 1, 0, 0)), y: dot(w, rot(q, 0, 1, 0)), z: dot(w, rot(q, 0, 0, 1)) };
}
const upY = (s) => rot(s._physics.body.rotation(), 0, 1, 0).y;

/**
 * Off the playground's big ramp at full throttle (the "normal approach"): hold
 * `airInput` from takeoff to touchdown. Returns airtime, takeoff speed and the
 * rotation turned about each body axis (integral of the rate), radians.
 */
export async function bigRampFlight(airInput = NONE) {
  await loadPhysics();
  const s = createStuntSession(createStuntWorld({ ...playground(), spawn: { x: -30, y: 0, z: -95, yaw: 0 } }));
  let air = 0, takeoff = null;
  const turned = { pitch: 0, yaw: 0, roll: 0 };
  for (let i = 0; i < 120 * 12; i++) {
    const c = s.car;
    const flying = takeoff && c.wheelsOnGround === 0;
    s.step(flying ? airInput : takeoff ? NONE : FULL);
    if (!takeoff && s.car.wheelsOnGround === 0 && s.car.pos.z > -20) takeoff = { speed: s.car.speed, tick: i };
    if (takeoff && s.car.wheelsOnGround === 0) {
      air++;
      const r = bodyRates(s);
      turned.pitch += Math.abs(r.x) * DT;
      turned.yaw += Math.abs(r.y) * DT;
      turned.roll += Math.abs(r.z) * DT;
    } else if (takeoff && air > 10) break;
  }
  s.dispose();
  return { airtime: air * DT, takeoffSpeed: takeoff?.speed ?? 0, turned };
}

/**
 * A full flip off the big ramp, flown by a simple pilot: spin about `axis`
 * ('pitch' backflip with throttle, 'roll' barrel roll with handbrake + steer)
 * until the car has turned most of a revolution, then counter-steer to stop
 * level. Returns whether it landed on its wheels and the angle turned.
 */
export async function bigRampFlip(axis = 'pitch') {
  await loadPhysics();
  const s = createStuntSession(createStuntWorld({ ...playground(), spawn: { x: -30, y: 0, z: -95, yaw: 0 } }));
  let takeoff = false, turned = 0, landed = false, maxTilt = 0;
  const spinIn = axis === 'pitch' ? input({ throttle: 1 }) : input({ steer: -1, handbrake: true });
  const counter = axis === 'pitch' ? input({ brake: 1 }) : input({ steer: 1, handbrake: true });
  for (let i = 0; i < 120 * 12 && !landed; i++) {
    const c = s.car;
    let inp = FULL;
    if (takeoff && c.wheelsOnGround === 0) {
      const r = bodyRates(s);
      const rate = axis === 'pitch' ? -r.x : -r.z; // nose-up pitch is about -x; rolling onto the left side is about -z
      // stop when the remaining angle equals the stopping distance at full counter-input
      const remaining = 2 * Math.PI - turned;
      const stopDist = (rate * rate) / (2 * 6);
      inp = remaining > stopDist + 0.15 ? spinIn : rate > 0.3 ? counter : NONE;
    } else if (takeoff) {
      inp = NONE;
    }
    s.step(inp);
    if (!takeoff && s.car.wheelsOnGround === 0 && s.car.pos.z > -20) takeoff = true;
    if (takeoff && s.car.wheelsOnGround === 0) {
      const r = bodyRates(s);
      turned += (axis === 'pitch' ? -r.x : -r.z) * DT;
      maxTilt = Math.max(maxTilt, 1 - upY(s));
    }
    if (takeoff && s.drainEvents().some((e) => e.type === 'land')) landed = true;
  }
  for (let i = 0; i < 240; i++) s.step(NONE);
  const out = { turned, upright: upY(s) > 0.9, flipped: s.car.flipped, wheels: s.car.wheelsOnGround };
  s.dispose();
  return out;
}

/**
 * Air control response: in free fall high above the plain, a full input on one
 * axis for `holdS` seconds, then released. Returns the peak rate and the rate
 * `afterS` seconds after release (how quickly leftover spin dies away).
 */
export async function airResponse(airInput, axis, holdS = 0.25, afterS = 0.5) {
  const s = await sessionOn([], { x: 0, y: 500, z: 0, yaw: 0 });
  const pick = (r) => (axis === 'pitch' ? -r.x : axis === 'yaw' ? r.y : r.z);
  let peak = 0;
  for (let i = 0; i < Math.round(holdS * TICK_HZ); i++) { s.step(airInput); peak = Math.max(peak, Math.abs(pick(bodyRates(s)))); }
  for (let i = 0; i < Math.round(afterS * TICK_HZ); i++) s.step(NONE);
  const after = Math.abs(pick(bodyRates(s)));
  s.dispose();
  return { peak, after };
}

/**
 * Wheels-down landing on the plain from `height` m, with `forward` m/s of
 * horizontal speed. Returns the highest the car rose again after the first
 * touchdown (above its resting height), the time from touchdown until three or
 * more wheels stay down, how many ticks it spent off the ground after the first
 * touch, and the time from touchdown until steering visibly turns the car.
 */
export async function dropLanding(height = 5, forward = 0) {
  const s = await sessionOn([], { x: 0, y: height, z: 0, yaw: 0 });
  s._physics.body.setLinvel({ x: 0, y: 0, z: forward }, true);
  let touch = -1, maxRise = -Infinity, offTicks = 0, lastLow = -1;
  const N = 120 * 2;
  for (let i = 0; i < N; i++) {
    s.step(NONE);
    const c = s.car;
    if (touch < 0 && c.wheelsOnGround > 0) touch = i;
    if (touch >= 0) {
      maxRise = Math.max(maxRise, c.pos.y);
      if (c.wheelsOnGround === 0) offTicks++;
      if (c.wheelsOnGround < 3) lastLow = i;
    }
  }
  const settle = s.car.pos.y;
  s.dispose();
  // steerable: the same drop, full steer from touchdown + delay; yaw rate builds
  const steerAfter = await steerResponseAfterLanding(height, Math.max(forward, 12));
  return {
    rebound: maxRise - settle,
    wheelsDownAfter: lastLow < 0 ? 0 : (lastLow - touch + 1) * DT,
    offTicks,
    steerAfter,
  };
}

/** Time after touchdown at which a full-lock steer input starts turning the car (yaw rate > 0.15 rad/s). */
async function steerResponseAfterLanding(height, forward) {
  const s = await sessionOn([], { x: 0, y: height, z: 0, yaw: 0 });
  s._physics.body.setLinvel({ x: 0, y: 0, z: forward }, true);
  let touch = -1;
  for (let i = 0; i < 120 * 3; i++) {
    s.step(touch >= 0 ? input({ steer: -1, throttle: 0.3 }) : NONE);
    if (touch < 0 && s.car.wheelsOnGround > 0) touch = i;
    if (touch >= 0 && s._physics.body.angvel().y > 0.15) { s.dispose(); return (i - touch) * DT; }
  }
  s.dispose();
  return Infinity;
}

/**
 * Off a flat ledge `height` m up at `speed` m/s onto a slope that falls away at
 * `slopeDeg` degrees. Returns the speed just before the wheels touch and 0.3 s
 * after, and the ratio of the speed along the slope kept.
 */
export async function downslopeLanding(speed = 20, slopeDeg = 20, height = 40) {
  // ledge: top at `height`, its far edge at z = 0. The slope starts below the
  // edge at y = height - 4 and falls toward +z, 80 m long.
  const a = (slopeDeg * Math.PI) / 180;
  const len = 80, thick = 1;
  const top = height - 4;
  const cz = (Math.cos(a) * len) / 2, cy = top - (Math.sin(a) * len) / 2;
  const blocks = [
    { shape: 'box', pos: [0, height / 2, -100], size: [12, height, 200] },
    // slab centred half a thickness below the sloping surface
    { shape: 'box', pos: [0, cy - (thick / 2) * Math.cos(a), cz - (thick / 2) * Math.sin(a)], size: [12, thick, len], rot: [slopeDeg, 0, 0] },
    { shape: 'box', pos: [0, (top - Math.sin(a) * len) / 2, cz + 2], size: [12, Math.max(0.5, top - Math.sin(a) * len), 2], color: 0x777777 },
  ];
  const s = await sessionOn(blocks, { x: 0, y: height, z: -60, yaw: 0 });
  s._physics.body.setLinvel({ x: 0, y: 0, z: speed }, true);
  let before = null, after = null, touchTick = -1, tick = 0, lastAir = null;
  for (; tick < 120 * 6; tick++) {
    const c = s.car;
    s.step(c.pos.z < -1 && c.speed < speed ? FULL : NONE);
    if (s.car.pos.z > 0 && s.car.wheelsOnGround === 0) lastAir = { ...s.car.vel };
    if (touchTick < 0 && s.car.pos.z > 0 && s.car.wheelsOnGround > 0 && lastAir) { touchTick = tick; before = lastAir; }
    if (touchTick >= 0 && tick === touchTick + 36) { after = { ...s.car.vel }; break; }
  }
  s.dispose();
  if (!before || !after) return { ok: false };
  // speed along the slope's downhill direction (0, -sin a, cos a)
  const along = (v) => -v.y * Math.sin(a) + v.z * Math.cos(a);
  // gravity adds g sin a per second along the slope over the 0.3 s
  const gain = 9.81 * Math.sin(a) * 0.3;
  return { ok: true, before: Math.hypot(before.x, before.y, before.z), after: Math.hypot(after.x, after.y, after.z), kept: (along(after) - gain) / along(before) };
}

/**
 * Bounce: the car drops from `height` m above a 0.5 m bouncy slab (bounce b),
 * with `forward` m/s of horizontal speed and an initial pitch of `pitchDeg`.
 * Returns the apex of the rebound above the slab top.
 */
export async function bounceApex(bounce, height = 8, forward = 0, pitchDeg = 0) {
  const slab = { shape: 'box', pos: [0, 0.25, 30], size: [30, 0.5, 120], bounce };
  const s = await sessionOn([slab], { x: 0, y: 0.5 + height, z: 0, yaw: 0 });
  const { body } = s._physics;
  if (pitchDeg) {
    const h = (-pitchDeg * Math.PI) / 360; // nose up = negative rotation about +x
    body.setRotation({ x: Math.sin(h), y: 0, z: 0, w: Math.cos(h) }, true);
  }
  body.setLinvel({ x: 0, y: 0, z: forward }, true);
  // the apex of the first rise after the drop: from when the car first moves up
  // until it starts to fall again
  let rising = false, apex = 0;
  for (let i = 0; i < 120 * 6; i++) {
    s.step(NONE);
    if (!rising && s.car.vel.y > 0.3) rising = true;
    if (rising) apex = Math.max(apex, s.car.pos.y - 0.5);
    if (rising && s.car.vel.y < -0.5) break;
    if (s.car.pos.z > 85) break;
  }
  for (let i = 0; i < 120 * 2; i++) s.step(NONE);
  const flipped = upY(s) < 0.5;
  s.dispose();
  return { apex, flipped };
}

/**
 * Bounce while driving: off a 3 m ledge at `speed` m/s onto a long bouncy slab.
 * Returns the apex of the first rebound above the slab.
 */
export async function bounceDriving(bounce, speed) {
  const blocks = [
    { shape: 'box', pos: [0, 1.5, -40], size: [12, 3, 80] },
    { shape: 'box', pos: [0, 0.25, 60], size: [20, 0.5, 120], bounce },
  ];
  const s = await sessionOn(blocks, { x: 0, y: 3, z: -12, yaw: 0 });
  s._physics.body.setLinvel({ x: 0, y: 0, z: speed }, true);
  let touched = false, rising = false, apex = 0, left = false;
  for (let i = 0; i < 120 * 8; i++) {
    const c = s.car;
    s.step(c.pos.z < 0 && c.speed < speed ? FULL : NONE);
    if (s.car.pos.z > 0 && s.car.wheelsOnGround === 0) left = true;
    if (left && !touched && s.car.wheelsOnGround > 0) touched = true;
    if (touched && !rising && s.car.vel.y > 0.3) rising = true;
    if (rising) apex = Math.max(apex, s.car.pos.y - 0.5);
    if (rising && s.car.vel.y < -0.5) break;
  }
  s.dispose();
  return { apex };
}

/**
 * Drive onto a launchpad from the ground (sim version 3). A 6 m x 10 m pad,
 * 0.3 m tall (or `height`), with `bounce`, axis-aligned, its centre 25 m from
 * the spawn along the approach heading `angleDeg` (0 = head-on onto the 6 m
 * face, 90 = onto the 10 m side, 45 = diagonally at its corner). The car
 * starts at `speed` m/s and holds it: throttle below it while on the ground
 * (`pedalDown`: instead full throttle all the time, in the air too, like a
 * player keeping the pedal down);
 * `reverse`: the car faces away and backs onto the pad (brake = reverse below
 * reverseMaxSpeed, coasting above it). Returns:
 *   kicks         drive-on launches given
 *   apex          highest car position above the pad top after the first kick (m)
 *   firstApex     ... during that first hop only (until it falls back)
 *   rise          highest car position above the pad top over the whole run (m;
 *                 for an ordinary block, bounce 0, how far the kerb itself throws it)
 *   minAlong      the lowest velocity along the approach (m/s; < 0 = pushed back)
 *   minAlongOn    ... until the wheels are back down after the first hop (a pad
 *                 with bounce > 1 then keeps bouncing the car higher, as any
 *                 landing on it does, and a tilted landing up there may go anywhere)
 *   along         how far the car got along the approach (m from the spawn)
 *   reached       its centre passed the pad's near face
 *   upright       ended on its wheels
 *   bounces       ticks on which a bounce impulse was given (wheels)
 *   over          ticks with the car's centre over the pad; counted: those
 *                 after the first quarter second there; onWheels: of the
 *                 counted ones, with three or more wheels down; share = onWheels / counted
 *   hop           highest car position above the pad top while its centre is over the pad (m)
 *   brake         (option) full brake once the centre is over the pad; then
 *                 stoppedOn: it came to rest with its centre over the pad
 */
export async function padDriveOn(bounce, speed, { angleDeg = 0, reverse = false, pedalDown = false, height = 0.3, brake = false, seconds = Math.max(8, 45 / speed) } = {}) {
  const a = (angleDeg * Math.PI) / 180;
  const dir = { x: Math.sin(a), z: Math.cos(a) };
  const pad = { shape: 'box', pos: [dir.x * 25, height / 2, dir.z * 25], size: [6, height, 10], bounce };
  const s = await sessionOn([pad], { x: 0, y: 0, z: 0, yaw: reverse ? a + Math.PI : a });
  s._physics.body.setLinvel({ x: dir.x * speed, y: 0, z: dir.z * speed }, true);
  const ctl = () => s._physics.controller;
  let kicks = 0, apex = -Infinity, firstApex = -Infinity, falling = false, minAlong = Infinity, along = 0, rise = -Infinity;
  let minAlongOn = Infinity, hopDone = false;
  let bounces = 0, over = 0, counted = 0, onWheels = 0, firstOver = -1, hop = -Infinity, braking = false;
  const isOver = (c) => Math.abs(c.pos.x - pad.pos[0]) < 3 && Math.abs(c.pos.z - pad.pos[2]) < 5;
  // distance along the approach line to where it enters the pad (slab method)
  let nearFace = -Infinity;
  for (const [d, c, h] of [[dir.x, pad.pos[0], 3], [dir.z, pad.pos[2], 5]]) {
    if (Math.abs(d) < 1e-9) continue;
    nearFace = Math.max(nearFace, Math.min((c - h) / d, (c + h) / d));
  }
  for (let i = 0; i < seconds * TICK_HZ; i++) {
    const c = s.car;
    const vAlong = c.vel.x * dir.x + c.vel.z * dir.z;
    const ground = c.wheelsOnGround > 0;
    let inp = NONE;
    if (brake && isOver(c)) braking = true;
    if (braking) {
      inp = Math.abs(c.speed) > 0.3 ? (reverse ? FULL : input({ brake: 1 })) : NONE;
    } else if (reverse) {
      if (speed <= 12 && vAlong < speed && ground) inp = input({ brake: 1 });
    } else if (pedalDown || (ground && vAlong < speed)) {
      inp = FULL;
    }
    s.step(inp);
    if (ctl().kicked) kicks++;
    if (ctl().bounced) bounces++;
    const y = s.car.pos.y - height;
    if (isOver(s.car)) {
      if (firstOver < 0) firstOver = i;
      over++;
      hop = Math.max(hop, y);
      if (i - firstOver >= TICK_HZ / 4) { counted++; if (s.car.wheelsOnGround >= 3) onWheels++; }
    }
    if (braking && i - firstOver > 3 * TICK_HZ && Math.hypot(s.car.vel.x, s.car.vel.z) < 0.05) break;
    rise = Math.max(rise, y);
    if (kicks > 0) {
      apex = Math.max(apex, y);
      if (!falling) firstApex = Math.max(firstApex, y);
      if (s.car.vel.y < -0.5) falling = true;
    }
    const va = s.car.vel.x * dir.x + s.car.vel.z * dir.z;
    minAlong = Math.min(minAlong, va);
    if (!hopDone) minAlongOn = Math.min(minAlongOn, va);
    if (falling && s.car.wheelsOnGround > 0) hopDone = true;
    along = s.car.pos.x * dir.x + s.car.pos.z * dir.z;
    if (along > nearFace + 40) break;
  }
  const stoppedOn = isOver(s.car) && Math.hypot(s.car.vel.x, s.car.vel.z) < 0.1;
  for (let i = 0; i < 120 * 3; i++) s.step(NONE);
  const out = {
    kicks, apex, firstApex, rise, minAlong, minAlongOn, along, nearFace, reached: along > nearFace, upright: upY(s) > 0.8 && s.car.wheelsOnGround >= 3,
    bounces, over, counted, onWheels, share: counted ? onWheels / counted : 1, hop, stoppedOn,
  };
  s.dispose();
  return out;
}

/**
 * Landing on a launchpad from above: the car drops from `drop` m above a low
 * (0.3 m) pad, 30 m x 120 m (the car starts over its near end), with `bounce`. Returns the apex of the first
 * rebound above the pad top and whether the car ended on its roof or side.
 */
export async function padLanding(bounce, drop, forward = 0, pitchDeg = 0) {
  const pad = { shape: 'box', pos: [0, 0.15, 50], size: [30, 0.3, 120], bounce };
  const s = await sessionOn([pad], { x: 0, y: 0.3 + drop, z: 0, yaw: 0 });
  const { body } = s._physics;
  if (pitchDeg) {
    const h = (-pitchDeg * Math.PI) / 360;
    body.setRotation({ x: Math.sin(h), y: 0, z: 0, w: Math.cos(h) }, true);
  }
  body.setLinvel({ x: 0, y: 0, z: forward }, true);
  let rising = false, apex = 0;
  for (let i = 0; i < 120 * 6; i++) {
    s.step(NONE);
    if (!rising && s.car.vel.y > 0.3) rising = true;
    if (rising) apex = Math.max(apex, s.car.pos.y - 0.3);
    if (rising && s.car.vel.y < -0.5) break;
  }
  for (let i = 0; i < 120 * 2; i++) s.step(NONE);
  const flipped = upY(s) < 0.5;
  s.dispose();
  return { apex, flipped };
}

/** The playground's 3 x 3 grid of pads: its footprint (x, z) and top height, from the world data. */
export function playgroundGrid() {
  const pad = playground().blocks.find((b) => b.bounce > 0 && b.repeat && b.size[1] < 1);
  const [cx, cy, cz] = pad.pos;
  const [sx, sy, sz] = pad.size;
  const nx = pad.repeat[0].count, sxStep = pad.repeat[0].step[0];
  const nz = pad.repeat[1].count, szStep = pad.repeat[1].step[2];
  return {
    minX: cx - sx / 2, maxX: cx + (nx - 1) * sxStep + sx / 2,
    minZ: cz - sz / 2, maxZ: cz + (nz - 1) * szStep + sz / 2,
    top: cy + sy / 2, bounce: pad.bounce, height: sy,
  };
}

/**
 * The player's measurement on the playground's own pad grid (sim version 4).
 * The car heads for the grid's centre (offset `lateral` m to the left of the
 * line) travelling at `heading` rad (0 = north, +z; pi / 2 = east... +x; the
 * Pose yaw convention), starting `back` m before the grid's edge. `runUp`: from
 * rest, full throttle (`back` = runUp). Otherwise `speed` m/s, held (throttle
 * below it while on the ground). `reverse`: the car faces away and backs in
 * (brake = reverse). `brake`: full brake once the car's centre is over the
 * grid, then nothing once stopped. `steer`: held while the centre is over the
 * grid. Counts the ticks with the car's centre over the grid's footprint
 * (`over`) and, after the first quarter second there, those with three or
 * more wheels down (`onWheels` of `counted`); `hop` is the highest body
 * position above the pad tops seen over the grid. Mind the neighbours: the
 * bouncy wall is 7 m east of the grid, the small quarter-pipe south-west of it.
 */
export async function playgroundPads({ runUp = null, speed = 8, brake = false, heading = 0, lateral = 0, reverse = false, back = 30, steer = 0, seconds = 20 } = {}) {
  await loadPhysics();
  const g = playgroundGrid();
  const dir = { x: Math.sin(heading), z: Math.cos(heading) };
  const left = { x: dir.z, z: -dir.x }; // the car's left (+x when heading north)
  const cx = (g.minX + g.maxX) / 2 + left.x * lateral, cz = (g.minZ + g.maxZ) / 2 + left.z * lateral;
  const hx = (g.maxX - g.minX) / 2, hz = (g.maxZ - g.minZ) / 2;
  const toEdge = Math.min(Math.abs(dir.x) > 1e-9 ? hx / Math.abs(dir.x) : Infinity, Math.abs(dir.z) > 1e-9 ? hz / Math.abs(dir.z) : Infinity);
  const d0 = toEdge + (runUp ?? back);
  const yaw = heading + (reverse ? Math.PI : 0);
  const s = createStuntSession(createStuntWorld({ ...playground(), spawn: { x: cx - dir.x * d0, y: 0, z: cz - dir.z * d0, yaw } }));
  if (runUp === null) s._physics.body.setLinvel({ x: dir.x * speed, y: 0, z: dir.z * speed }, true);
  const isOver = (c) => c.pos.x > g.minX && c.pos.x < g.maxX && c.pos.z > g.minZ && c.pos.z < g.maxZ;
  let over = 0, counted = 0, onWheels = 0, firstOver = -1, arrive = null, maxY = -Infinity, minY = Infinity, braking = false;
  let bounces = 0, everLeft = false, kicks = 0;
  const go = reverse ? input({ brake: 1 }) : FULL;
  for (let i = 0; i < seconds * TICK_HZ; i++) {
    const c = s.car;
    const along = c.vel.x * dir.x + c.vel.z * dir.z;
    if (brake && isOver(c)) braking = true;
    let inp = NONE;
    if (braking) inp = Math.abs(c.speed) > 0.3 ? (reverse ? FULL : input({ brake: 1 })) : NONE;
    else if (runUp !== null || (c.wheelsOnGround > 0 && along < speed)) inp = go;
    if (steer && isOver(c)) inp = { ...inp, steer };
    s.step(inp);
    const ctl = s._physics.controller;
    if (ctl.bounced) bounces++;
    if (ctl.kicked) kicks++;
    const n = s.car;
    if (isOver(n)) {
      if (firstOver < 0) { firstOver = i; arrive = Math.hypot(n.vel.x, n.vel.z); }
      over++;
      maxY = Math.max(maxY, n.pos.y);
      minY = Math.min(minY, n.pos.y);
      if (i - firstOver >= TICK_HZ / 4) { counted++; if (n.wheelsOnGround >= 3) onWheels++; }
    } else if (firstOver >= 0) {
      everLeft = true;
      if (!braking) break;
    }
    if (braking && i - firstOver > 3 * TICK_HZ && Math.hypot(n.vel.x, n.vel.z) < 0.05) break;
  }
  const c = s.car;
  const out = {
    arrive, over, counted, onWheels, share: counted ? onWheels / counted : 1, maxY, minY, hop: maxY - g.top,
    top: g.top, bounces, kicks, leftGrid: everLeft && !isOver(c), stoppedOnPads: isOver(c) && Math.hypot(c.vel.x, c.vel.z) < 0.1,
    upright: upY(s) > 0.9, flipped: upY(s) < 0.5, wheels: c.wheelsOnGround,
  };
  s.dispose();
  return out;
}

/**
 * Bouncing on a pad: the car is dropped from `drop` m above a large pad (top
 * 0.1 m) with bounce `bounce`, no input, for `seconds`. Returns the apex of
 * every rebound (m above the pad top), how many bounce impulses were given,
 * and whether it ended at rest on three or more wheels (and when, s).
 */
export async function padBounces(bounce, drop, seconds = 30) {
  const pad = { shape: 'box', pos: [0, 0.05, 0], size: [40, 0.1, 40], bounce };
  const s = await sessionOn([pad], { x: 0, y: 0.1 + drop, z: 0, yaw: 0 });
  const apexes = [];
  let rising = false, top = 0, bounces = 0, lastBounce = -1;
  for (let i = 0; i < seconds * TICK_HZ; i++) {
    s.step(NONE);
    const c = s.car;
    if (s._physics.controller.bounced) { bounces++; lastBounce = i; }
    if (c.vel.y > 0.3) { rising = true; top = Math.max(top, c.pos.y - 0.1); }
    if (rising && c.vel.y < -0.3) { apexes.push(top); rising = false; top = 0; }
  }
  const c = s.car;
  const settled = c.wheelsOnGround >= 3 && Math.hypot(c.vel.x, c.vel.y, c.vel.z) < 0.05 && upY(s) > 0.9;
  s.dispose();
  return { apexes, bounces, settled, lastBounce: lastBounce < 0 ? null : (lastBounce + 1) * DT };
}

async function tunedOn(tuning, spawn = { x: 0, y: 0, z: 0, yaw: 0 }, blocks = []) {
  await loadPhysics();
  return createStuntSession(createStuntWorld({ id: 'measure', name: 'measure', description: '', version: 1, spawn, blocks }), { tuning });
}
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Steady cornering: a driver follows a left-hand circle of `radius` m on open
 * ground (centre on the car's left at the start) while the target speed rises
 * slowly from `from` m/s (`rate` m/s per second). The steady cornering speed
 * is the speed at which the car can no longer hold the circle: it runs more
 * than `tolerance` m wide. Returns that speed (`speed`), and the most body
 * roll and slide (nose vs travel, rad) seen while it held the circle.
 */
export async function cornering(tuning, radius = 60, { from = 10, rate = 0.5, tolerance = 3, seconds = 120 } = {}) {
  const s = await tunedOn(tuning);
  const R = radius;
  const cx = R, cz = 0; // centre on the left (+x) of the spawn facing +z
  s._physics.body.setLinvel({ x: 0, y: 0, z: from }, true);
  const L = 2.6;
  let speed = null, maxRoll = 0, maxSlide = 0;
  for (let i = 0; i < seconds * TICK_HZ; i++) {
    const c = s.car;
    const t = i * DT;
    const vt = from + rate * t;
    const dx = c.pos.x - cx, dz = c.pos.z - cz;
    const r = Math.hypot(dx, dz);
    const e = r - R; // > 0: outside the circle
    // tangent for a left-hand (counter-clockwise seen from above, yaw increasing) circle
    const tangent = Math.atan2(dx, dz) + Math.PI / 2;
    const v = Math.hypot(c.vel.x, c.vel.z);
    const travel = Math.atan2(c.vel.x, c.vel.z);
    const hErr = wrapA(tangent - travel); // > 0: should turn left more
    const curv = 1 / R + 0.02 * e + (1.5 * hErr) / Math.max(5, v * 0.5);
    const lock = steerLock(v, tuning.grip ?? 1);
    const steer = Math.max(-1, Math.min(1, -(L * curv) / lock));
    const thr = Math.max(0, Math.min(1, (vt - v) * 0.5));
    const brk = v > vt + 2 ? Math.min(1, (v - vt - 2) * 0.2) : 0;
    s.step(input({ steer, throttle: brk > 0 ? 0 : thr, brake: brk }));
    if (t > 3) {
      if (e > tolerance) { speed = v; break; }
      maxRoll = Math.max(maxRoll, Math.abs(s.car.roll));
      maxSlide = Math.max(maxSlide, Math.abs(wrapA(s.car.yaw - travel)));
    }
  }
  const out = { speed, maxRoll, maxSlide, flipped: s.car.flipped || upY(s) < 0.5 };
  s.dispose();
  return out;
}

/**
 * Flat-out slalom on open ground: from `speed` m/s, full throttle, the steering
 * swung between full left and full right every `half` seconds, for `seconds`.
 * Returns the most body roll (rad), the fewest wheels down after the first
 * second, whether it flipped, and the speed at the end.
 */
export async function slalom(tuning, speed, { half = 1, seconds = 10, amount = 1 } = {}) {
  const s = await tunedOn(tuning);
  s._physics.body.setLinvel({ x: 0, y: 0, z: speed }, true);
  let maxRoll = 0, minWheels = 4, maxYawRate = 0;
  for (let i = 0; i < seconds * TICK_HZ; i++) {
    const side = Math.floor((i * DT) / half) % 2 === 0 ? -1 : 1;
    s.step(input({ throttle: 1, steer: side * amount }));
    maxRoll = Math.max(maxRoll, Math.abs(s.car.roll));
    maxYawRate = Math.max(maxYawRate, Math.abs(s._physics.body.angvel().y));
    if (i > TICK_HZ) minWheels = Math.min(minWheels, s.car.wheelsOnGround);
  }
  const out = { maxRoll, minWheels, maxYawRate, flipped: s.car.flipped || upY(s) < 0.5, speed: Math.hypot(s.car.vel.x, s.car.vel.z) };
  s.dispose();
  return out;
}

/** Full brake in a straight line from `speed` m/s: the distance to a stop (m), the most pitch (rad) and whether it stayed straight. */
export async function brakingDistance(tuning, speed) {
  const s = await tunedOn(tuning);
  s._physics.body.setLinvel({ x: 0, y: 0, z: speed }, true);
  let maxPitch = 0, i = 0;
  for (; i < 60 * TICK_HZ; i++) {
    s.step(input({ brake: 1 }));
    maxPitch = Math.max(maxPitch, Math.abs(s.car.pitch));
    if (s.car.speed < 0.5) break;
  }
  const c = s.car;
  const out = { distance: c.pos.z, time: (i + 1) * DT, maxPitch, sideways: Math.abs(c.pos.x), yaw: c.yaw, wheels: c.wheelsOnGround };
  s.dispose();
  return out;
}

/**
 * Step steer: straight at `speed` m/s (throttle holding it), then at 0.5 s the
 * steering goes to `steer` and stays. Returns the yaw rate's peak, its final
 * value (mean over the last second), the overshoot (peak / final - 1), how many
 * times the yaw rate crossed its final value after first reaching it, the
 * most roll and slide, and whether the car stayed on its wheels.
 */
export async function stepSteer(tuning, speed, steer = -1, seconds = 4) {
  const s = await tunedOn(tuning);
  s._physics.body.setLinvel({ x: 0, y: 0, z: speed }, true);
  const rates = [];
  let maxRoll = 0, maxSlide = 0, minWheels = 4;
  for (let i = 0; i < seconds * TICK_HZ; i++) {
    const c = s.car;
    const v = Math.hypot(c.vel.x, c.vel.z);
    const st = i * DT >= 0.5 ? steer : 0;
    s.step(input({ steer: st, throttle: v < speed ? 1 : 0 }));
    const w = s._physics.body.angvel().y;
    if (i * DT >= 0.5) {
      rates.push(w);
      maxRoll = Math.max(maxRoll, Math.abs(s.car.roll));
      maxSlide = Math.max(maxSlide, Math.abs(wrapA(s.car.yaw - Math.atan2(s.car.vel.x, s.car.vel.z))));
      minWheels = Math.min(minWheels, s.car.wheelsOnGround);
    }
  }
  const tail = rates.slice(-TICK_HZ);
  const final = tail.reduce((a, b) => a + b, 0) / tail.length;
  const sgn = Math.sign(final) || 1;
  const peak = Math.max(...rates.map((r) => r * sgn)) * sgn;
  let crossings = 0, reached = false, above = false;
  for (const r of rates) {
    const d = (r - final) * sgn;
    if (!reached) { if (d >= 0) { reached = true; above = true; } continue; }
    // count crossings of a band of 5 % around the final value
    if (above && d < -0.05 * Math.abs(final)) { crossings++; above = false; } else if (!above && d > 0.05 * Math.abs(final)) { crossings++; above = true; }
  }
  const out = { peak, final, overshoot: peak / final - 1, crossings, maxRoll, maxSlide, minWheels, flipped: s.car.flipped || upY(s) < 0.5, speed: Math.hypot(s.car.vel.x, s.car.vel.z) };
  s.dispose();
  return out;
}

/**
 * A hard input at speed: straight at `speed` m/s on open ground (a quarter
 * second of throttle), then `held` (an input) for three seconds or until the
 * car is nearly stopped. Returns the fastest yaw rate (rad/s) and yaw
 * acceleration (rad/s^2, tick to tick), the largest slide (nose vs travel,
 * rad, only while faster than 10 m/s), the most roll, the fewest wheels down
 * and whether it ended on its roof or side.
 */
export async function hardInput(tuning, speed, held) {
  const s = await tunedOn(tuning);
  s._physics.body.setLinvel({ x: 0, y: 0, z: speed }, true);
  let maxRate = 0, maxAccel = 0, maxSlide = 0, maxRoll = 0, minWheels = 4, prev = 0;
  for (let i = 0; i < 120 * 3.25; i++) {
    const on = i >= 30;
    s.step(on ? held : FULL);
    const c = s.car;
    const w = s._physics.body.angvel().y;
    if (on) {
      maxRate = Math.max(maxRate, Math.abs(w));
      maxAccel = Math.max(maxAccel, Math.abs(w - prev) * TICK_HZ);
      maxRoll = Math.max(maxRoll, Math.abs(c.roll));
      minWheels = Math.min(minWheels, c.wheelsOnGround);
      if (Math.hypot(c.vel.x, c.vel.z) > 10) maxSlide = Math.max(maxSlide, Math.abs(wrapA(c.yaw - Math.atan2(c.vel.x, c.vel.z))));
    }
    prev = w;
    if (on && Math.hypot(c.vel.x, c.vel.z) < 1) break;
  }
  const out = { maxRate, maxAccel, maxSlide, maxRoll, minWheels, flipped: upY(s) < 0.5 };
  s.dispose();
  return out;
}

/**
 * A launch: flat out from rest on open ground with `tuning`, the steering
 * centred. Returns the time to 100 km/h and to `topFraction` (default 0.9) of
 * `topSpeed` m/s (Infinity if not within `seconds`), how far it strayed
 * sideways and turned, the most it pitched, the fewest wheels down, the
 * highest the body rose, and whether every number stayed finite.
 */
export async function launch(tuning, topSpeed, { seconds = 90, topFraction = 0.9 } = {}) {
  const s = await tunedOn(tuning);
  let t100 = Infinity, tTop = Infinity, maxSide = 0, maxYaw = 0, maxPitch = 0, minWheels = 4, maxY = -Infinity, finite = true;
  for (let i = 0; i < seconds * TICK_HZ; i++) {
    s.step(FULL);
    const c = s.car;
    const v = Math.hypot(c.vel.x, c.vel.z);
    finite &&= [c.pos.x, c.pos.y, c.pos.z, c.vel.x, c.vel.y, c.vel.z, c.yaw, c.pitch, c.roll].every(Number.isFinite);
    if (t100 === Infinity && v >= 100 / 3.6) t100 = (i + 1) * DT;
    if (tTop === Infinity && v >= topFraction * topSpeed) tTop = (i + 1) * DT;
    maxSide = Math.max(maxSide, Math.abs(c.pos.x));
    maxYaw = Math.max(maxYaw, Math.abs(c.yaw));
    maxPitch = Math.max(maxPitch, Math.abs(c.pitch));
    minWheels = Math.min(minWheels, c.wheelsOnGround);
    maxY = Math.max(maxY, c.pos.y);
    if (tTop !== Infinity && i * DT > 2) break;
  }
  s.dispose();
  return { t100, tTop, maxSide, maxYaw, maxPitch, minWheels, maxY, finite };
}

/** Flat out from rest on open ground with `tuning`: seconds until the horizontal speed reaches `speed` m/s (Infinity if not within `maxSeconds`). */
export async function accelTime(tuning, speed = 100 / 3.6, maxSeconds = 30) {
  await loadPhysics();
  const s = createStuntSession(createStuntWorld({ id: 'measure', name: 'measure', description: '', version: 1, spawn: { x: 0, y: 0, z: 0, yaw: 0 }, blocks: [] }), { tuning });
  let t = Infinity;
  for (let i = 0; i < maxSeconds * TICK_HZ; i++) {
    s.step(FULL);
    if (Math.hypot(s.car.vel.x, s.car.vel.z) >= speed) { t = (i + 1) * DT; break; }
  }
  s.dispose();
  return t;
}

/**
 * Flat out on open ground with `tuning` for `seconds`: the speed reached, the
 * time at which it first got within 1 % of that, and the lowest and highest
 * body height seen after the first second (ride height is 0).
 */
export async function flatOut(tuning, seconds = 60) {
  await loadPhysics();
  const s = createStuntSession(createStuntWorld({ id: 'measure', name: 'measure', description: '', version: 1, spawn: { x: 0, y: 0, z: 0, yaw: 0 }, blocks: [] }), { tuning });
  const speeds = new Float64Array(seconds * TICK_HZ);
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < speeds.length; i++) {
    s.step(FULL);
    speeds[i] = Math.hypot(s.car.vel.x, s.car.vel.z);
    if (i > TICK_HZ) { minY = Math.min(minY, s.car.pos.y); maxY = Math.max(maxY, s.car.pos.y); }
  }
  const top = speeds[speeds.length - 1];
  let within = speeds.findIndex((v) => v >= 0.99 * top);
  s.dispose();
  return { top, within1pc: (within + 1) * DT, minY, maxY };
}

/**
 * Glance a long wall at `angleDeg` (0 = parallel) at `speed` m/s. Returns the
 * speed kept 1 s after the hit, the change of heading, the most the car rolled,
 * and whether it ended on its roof or side.
 */
export async function wallHit(angleDeg, speed = 25) {
  // wall along z at x = -10 (to the car's right), 3 m tall
  const wall = { shape: 'box', pos: [-10.5, 1.5, 200], size: [1, 3, 500] };
  const a = (angleDeg * Math.PI) / 180;
  // start 20 m before the wall along the approach, heading toward -x (right) by `a`
  const d = 9 / Math.max(Math.sin(a), 0.05);
  const spawn = { x: 0, y: 0, z: 0, yaw: -a };
  const s = await sessionOn([wall], spawn);
  const v = { x: -Math.sin(a) * speed, y: 0, z: Math.cos(a) * speed };
  s._physics.body.setLinvel(v, true);
  let hit = -1, maxRoll = 0;
  for (let i = 0; i < 120 * 10; i++) {
    const c = s.car;
    s.step(hit < 0 && c.speed < speed ? FULL : NONE);
    // touching: the car's centre within half its diagonal of the wall face (x = -10)
    if (hit < 0 && (s.car.pos.x < -10 + 2.4 || s.drainEvents().some((x) => x.type === 'impact'))) {
      // confirm by a velocity change across the wall
      if (s.car.vel.x > -Math.sin(a) * speed * 0.9 || s.car.pos.x < -8) hit = i;
    }
    if (hit >= 0) maxRoll = Math.max(maxRoll, Math.abs(s.car.roll));
    if (hit >= 0 && i - hit === 120) break;
    if (hit < 0 && i > (d / speed) * 120 + 240) break;
  }
  const c = s.car;
  const out = {
    hit: hit >= 0,
    kept: Math.hypot(c.vel.x, c.vel.z) / speed,
    heading: Math.atan2(c.vel.x, c.vel.z),
    maxRoll,
    upright: upY(s) > 0.8,
  };
  for (let i = 0; i < 240; i++) s.step(NONE);
  out.flipped = s.car.flipped;
  s.dispose();
  return out;
}

/**
 * The playground's main quarter-pipe (z = 78..90): straight at it at `speed`
 * m/s, coast up and back down. Returns the highest point, whether the car came
 * back down onto its wheels upright, its heading afterwards and how far it is
 * from the line it went up on.
 */
export async function quarterPipe(speed, steerUp = 0, yaw = 0) {
  await loadPhysics();
  // at an angle: start off to the side so the car meets the pipe near its middle
  const x0 = -Math.tan(yaw) * 38;
  const s = createStuntSession(createStuntWorld({ ...playground(), spawn: { x: x0, y: 0, z: 40, yaw } }));
  s._physics.body.setLinvel({ x: Math.sin(yaw) * speed, y: 0, z: Math.cos(yaw) * speed }, true);
  let maxY = 0, back = false, turned = false;
  for (let i = 0; i < 120 * 8; i++) {
    const c = s.car;
    const up = c.pos.z > 76;
    s.step(!up && c.speed < speed && !turned ? FULL : up ? input({ steer: steerUp }) : NONE);
    if (s.car.pos.y > 3) turned = true;
    maxY = Math.max(maxY, s.car.pos.y);
    if (turned && s.car.pos.z < 70) { back = true; break; }
  }
  for (let i = 0; i < 120; i++) s.step(NONE);
  const c = s.car;
  const out = { maxY, back, upright: upY(s) > 0.9 && c.wheelsOnGround >= 3, heading: c.yaw, x: c.pos.x, speed: Math.hypot(c.vel.x, c.vel.z) };
  s.dispose();
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const f = (x, n = 2) => (typeof x === 'number' ? x.toFixed(n) : String(x));
  const which = process.argv[2] || 'all';
  const on = (k) => which === 'all' || which === k;
  if (on('air')) {
    for (const [name, inp] of [['none', NONE], ['pitch', input({ throttle: 1 })], ['yaw', input({ steer: -1 })], ['roll', input({ steer: -1, handbrake: true })]]) {
      const r = await bigRampFlight(inp);
      console.log(`air ${name}: airtime ${f(r.airtime)} s, takeoff ${f(r.takeoffSpeed, 1)} m/s, turned pitch ${f(r.turned.pitch)} yaw ${f(r.turned.yaw)} roll ${f(r.turned.roll)} rad`);
    }
    for (const axis of ['pitch', 'roll']) console.log(`flip ${axis}:`, JSON.stringify(await bigRampFlip(axis)));
    for (const [name, inp, ax] of [['pitch', input({ throttle: 1 }), 'pitch'], ['yaw', input({ steer: -1 }), 'yaw'], ['roll', input({ steer: -1, handbrake: true }), 'roll']]) {
      const r = await airResponse(inp, ax);
      console.log(`tap ${name} 0.25 s: peak ${f(r.peak)} rad/s, 0.5 s after release ${f(r.after)} rad/s`);
    }
  }
  if (on('land')) {
    for (const [h, v] of [[5, 0], [5, 15], [10, 0], [2, 20]]) {
      const r = await dropLanding(h, v);
      console.log(`drop ${h} m at ${v} m/s: rebound ${f(r.rebound, 3)} m, <3 wheels until ${f(r.wheelsDownAfter)} s, ${r.offTicks} ticks airborne after touch, steer bites after ${f(r.steerAfter)} s`);
    }
    for (const [v, a] of [[20, 15], [20, 25], [30, 20]]) {
      const r = await downslopeLanding(v, a);
      console.log(`downslope ${a} deg at ${v} m/s: ${f(r.before)} -> ${f(r.after)} m/s, along-slope kept ${f(r.kept, 3)}`);
    }
  }
  if (on('bounce')) {
    for (const b of [0, 0.3, 0.5, 0.7, 0.9]) {
      const row = [];
      for (const h of [2, 4, 6, 8, 10, 12]) row.push(f((await bounceApex(b, h)).apex));
      console.log(`bounce ${b} drop 2..12 m: ${row.join(' ')}`);
    }
    for (const p of [-20, -10, 0, 10, 20]) {
      const row = [];
      for (const v of [0, 10, 20, 30]) { const r = await bounceApex(0.9, 8, v, p); row.push(f(r.apex) + (r.flipped ? '!' : '')); }
      console.log(`bounce 0.9 drop 8 m pitch ${p} deg, forward 0..30: ${row.join(' ')}`);
    }
    for (const b of [0.5, 0.9]) {
      const row = [];
      for (const v of [5, 10, 15, 20, 25, 30, 35]) row.push(f((await bounceDriving(b, v)).apex));
      console.log(`bounce ${b} off a 3 m ledge at 5..35 m/s: ${row.join(' ')}`);
    }
  }
  if (on('wall')) {
    for (const a of [5, 10, 20, 30, 45, 60, 90]) {
      const r = await wallHit(a);
      console.log(`wall ${a} deg at 25 m/s: hit ${r.hit}, kept ${f(r.kept)}, heading ${f(r.heading)}, max roll ${f(r.maxRoll)}, upright ${r.upright}, flipped ${r.flipped}`);
    }
    for (const yaw of [0, 0.4]) {
      for (const v of [12, 16, 20, 25, 30]) {
        const r = await quarterPipe(v, 0, yaw);
        console.log(`quarter-pipe ${v} m/s at ${f(yaw)} rad: max y ${f(r.maxY)}, back ${r.back}, upright ${r.upright}, heading ${f(r.heading)}, x ${f(r.x)}, speed ${f(r.speed)}`);
      }
    }
  }
}
