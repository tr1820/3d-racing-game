// Helpers for the stunt-mode tests: tiny worlds, scripted driving, measurements.
import { createStuntWorld } from '../../src/stunt/world.js';
import { loadPhysics, createStuntSession } from '../../src/stunt/session.js';
import { DT, TICK_HZ } from '../../src/sim/constants.js';

export { DT, TICK_HZ };
export const NONE = Object.freeze({ throttle: 0, brake: 0, steer: 0, handbrake: false });
export const FULL = Object.freeze({ throttle: 1, brake: 0, steer: 0, handbrake: false });
export const BRAKE = Object.freeze({ throttle: 0, brake: 1, steer: 0, handbrake: false });
export const input = (o) => ({ ...NONE, ...o });

/** A world def with the given blocks and spawn (default: the origin, facing +z). */
export function worldDef(blocks = [], spawn = { x: 0, y: 0, z: 0, yaw: 0 }, id = 'test') {
  return { id, name: id, description: '', version: 1, spawn, blocks };
}

/** Medals for test worlds with a finish. */
export const TEST_MEDALS = Object.freeze({ gold: 5, silver: 6, bronze: 7 });

/**
 * A test world with a finish box: by default a flat plain and a 10 m wide,
 * 4 m tall, 2 m deep box whose near face is at z = 59 (centre z = 60).
 */
export function timedDef(blocks = [], finish = { pos: [0, 2, 60], size: [10, 4, 2] }, spawn) {
  return { ...worldDef(blocks, spawn), finish, medals: { ...TEST_MEDALS } };
}

/** A fresh session on a world def; opts as createStuntSession's. */
export async function sessionOf(def, opts) {
  await loadPhysics();
  return createStuntSession(createStuntWorld(def), opts);
}

/** A fresh session on a test world. */
export async function session(blocks = [], spawn) {
  await loadPhysics();
  return createStuntSession(createStuntWorld(worldDef(blocks, spawn)));
}

/** A fresh session on a world def with its spawn replaced. */
export async function sessionAt(def, spawn) {
  await loadPhysics();
  return createStuntSession(createStuntWorld({ ...def, spawn }));
}

/** Step n ticks with a constant input or a function (tick, session) => input. Returns all events. */
export function run(s, n, inp = NONE) {
  const ev = [];
  for (let i = 0; i < n; i++) {
    s.step(typeof inp === 'function' ? inp(i, s) : inp);
    ev.push(...s.drainEvents());
  }
  return ev;
}

/** Step until pred(session) or maxTicks. Returns the number of ticks stepped, or -1 on timeout. */
export function runUntil(s, pred, inp = NONE, maxTicks = 120 * 60, events = []) {
  for (let i = 0; i < maxTicks; i++) {
    if (pred(s)) return i;
    s.step(typeof inp === 'function' ? inp(i, s) : inp);
    events.push(...s.drainEvents());
  }
  return pred(s) ? maxTicks : -1;
}

export const hspeed = (car) => Math.hypot(car.vel.x, car.vel.z);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Body forward (+z) and up (+y) axes rebuilt from Pose angles, R = Ry(yaw) Rx(pitch) Rz(roll). */
export function axesFromPose(yaw, pitch, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  return {
    fwd: { x: cp * sy, y: -sp, z: cp * cy },
    up: { x: -sr * cy + cr * sp * sy, y: cr * cp, z: sr * sy + cr * sp * cy },
  };
}

/** Rotate (x, y, z) by quaternion {x, y, z, w}. */
export function rotate(q, x, y, z) {
  const tx = 2 * (q.y * z - q.z * y);
  const ty = 2 * (q.z * x - q.x * z);
  const tz = 2 * (q.x * y - q.y * x);
  return {
    x: x + q.w * tx + (q.y * tz - q.z * ty),
    y: y + q.w * ty + (q.z * tx - q.x * tz),
    z: z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

/** Exact snapshot of the car state and clock, for determinism checks. */
export const snapshot = (s) => JSON.stringify({ car: s.car, time: s.time });

/** A long scripted input sequence that exercises every control. */
export function scriptedInput(i) {
  return {
    throttle: i < 500 ? 1 : i % 200 < 100 ? 1 : 0,
    brake: i > 900 && i < 1000 ? 1 : 0,
    steer: Math.sin(i / 90) * (i > 300 ? 1 : 0.2),
    handbrake: i % 400 > 380,
  };
}
