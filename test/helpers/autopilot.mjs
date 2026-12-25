// Simple deterministic driver for tests: pure-pursuit steering toward a
// look-ahead point on the centreline, and braking for upcoming curvature and
// for the grip and braking of the surface ahead.
//
// Milestone 3: corner speeds account for the bank (in favour of the turn or
// against it) and for crests, which unload the tyres (v^2 * vertical
// curvature); braking is weaker downhill; in the air the wheel is held
// straight and the throttle steady, so jumps are taken straight.
//
// It reads the car's CarTuning grip (gripOf(car.tuning)) and scales its grip,
// brakes, steering lock and look-ahead by it; with grip 1 every number is
// exactly what it was before grip existed.

import { CAR, maxSteerAngle, gripAt } from '../../src/sim/car.js';
import { surfaceOf } from '../../src/sim/surfaces.js';
import { createSession } from '../../src/sim/session.js';
import { createTrack } from '../../src/sim/track.js';
import { TICK_HZ } from '../../src/sim/constants.js';
import { gripOf } from '../../src/sim/tuning.js';

const G = 9.81;
const profileCache = new WeakMap();

/**
 * Per sample: signed curvature (1/m, > 0 left) smoothed over a few metres,
 * bank, slope and vertical curvature (1/m, < 0 on a crest), centreline only.
 */
function profileOf(track) {
  let p = profileCache.get(track);
  if (p) return p;
  const S = track.samples;
  const n = S.length;
  const ds = track.length / n;
  const span = 3;
  const k = new Float64Array(n);
  const kv = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = S[(i - span + n) % n].tangent;
    const b = S[(i + span) % n].tangent;
    const cross = a.z * b.x - a.x * b.z; // > 0 turning left
    const dot = a.x * b.x + a.z * b.z;
    k[i] = Math.atan2(cross, dot) / (2 * span * ds);
    kv[i] = ((S[(i + span) % n].slope ?? 0) - (S[(i - span + n) % n].slope ?? 0)) / (2 * span * ds);
  }
  // vertical curvature of the most crest-like line across the road (centre and
  // 4 m either side): where a bank winds or unwinds, the edges crest even when
  // the centreline does not. Used for grippier cars only (see autopilotInput).
  const kvMin = new Float64Array(n);
  if (track.surfaceAt) {
    const h = span * ds;
    for (let i = 0; i < n; i++) {
      const s = i * ds;
      let m = kv[i];
      for (const l of [-4, 4]) {
        const c = (track.surfaceAt(s - h, l).y - 2 * track.surfaceAt(s, l).y + track.surfaceAt(s + h, l).y) / (h * h);
        if (c < m) m = c;
      }
      kvMin[i] = m;
    }
  } else kvMin.set(kv);
  p = { k, kv, kvMin };
  profileCache.set(track, p);
  return p;
}

/** Highest speed the autopilot takes a point at: curvature k (signed), bank, vertical curvature kv. */
function cornerSpeed(k, bank, kv, grip, gripUse, gm) {
  const ak = Math.abs(k);
  // bank in favour of the turn: a left turn (k > 0) wants the right side high (bank < 0)
  const fav = k > 0 ? -bank : bank;
  const cb = Math.cos(fav);
  const sb = Math.sin(fav);
  const holds = (v) => {
    const v2 = v * v;
    const load = G * cb + v2 * ak * sb + v2 * Math.min(0, kv);
    // a grippier car (gm > 1) reaches loads the car caps at CAR.loadMax (steep banks at speed)
    const tyreLoad = gm > 1 ? Math.min(load, CAR.loadMax * G) : load;
    return load > 0.35 * G && v2 * ak * cb - G * sb <= gripUse * gripAt(v, gm) * grip * tyreLoad;
  };
  let lo = 1;
  let hi = 80 * Math.sqrt(gm);
  if (holds(hi)) return Infinity;
  for (let it = 0; it < 16; it++) {
    const mid = 0.5 * (lo + hi);
    if (holds(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

const lipsCache = new WeakMap();
/** Sample indices of the track's ramp lips (and the few samples before each). */
function rampLipsOf(track) {
  let set = lipsCache.get(track);
  if (set) return set;
  set = new Set();
  const n = track.samples.length;
  const ds = track.length / n;
  for (const r of track.ramps || []) {
    const i = Math.round(r.sLip / ds);
    for (let j = -3; j <= 0; j++) set.add((((i + j) % n) + n) % n);
  }
  lipsCache.set(track, set);
  return set;
}

/**
 * @param car    CarState
 * @param track  Track
 * @param opts   { gripUse = 0.75 (fraction of the lateral grip used), brakeUse = 0.7 (fraction of braking used),
 *                 noBrake = false, maxSpeed = Infinity, rampSpeed = 40 (grip > 1 only) }
 * @returns CarInput
 */
export function autopilotInput(car, track, opts = {}) {
  const gripUse = opts.gripUse ?? 0.75;
  const brakeUse = opts.brakeUse ?? 0.7;
  const v = Math.max(car.speed, 0);
  // the car's CarTuning grip (1 for the standard car and a car without grip assist):
  // scales the grip, the brakes, and the look-ahead (a grip-k^2 car at k v sees the
  // corner the standard car sees at v)
  const gm = gripOf(car.tuning);

  // In the air: wheel straight, throttle steady. Jumps are committed.
  if (car.grounded === false) return { throttle: 1, brake: 0, steer: 0, handbrake: false };

  // Steering: pure pursuit.
  const look = 6 + 0.35 * (v / Math.sqrt(gm));
  const tp = track.sampleAt(car.s + look).pos;
  const dx = tp.x - car.pos.x;
  const dz = tp.z - car.pos.z;
  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  const fwd = dx * fx + dz * fz;
  const left = -(dx * -fz + dz * fx);
  const alpha = Math.atan2(left, fwd);
  const ld = Math.hypot(dx, dz);
  const delta = Math.atan((2 * CAR.wheelbase * Math.sin(alpha)) / Math.max(ld, 1));
  const steer = Math.max(-1, Math.min(1, -delta / maxSteerAngle(v, gm)));

  if (opts.noBrake) return { throttle: 1, brake: 0, steer, handbrake: false };

  // Speed: the slowest corner within braking range sets the target. Each point
  // ahead is judged with its own surface grip, bank and crest, and the braking
  // available on the way there is the weakest passed over (surface and slope,
  // the car's own included).
  const prof = profileOf(track);
  const kap = prof.k;
  const n = kap.length;
  const ds = track.length / n;
  const i0 = Math.round(car.s / ds);
  const S = track.samples;
  const brakeAt = (smp) => brakeUse * CAR.brakeAccel * surfaceOf(smp.surface).braking * gm + G * Math.min(0, smp.slope ?? 0);
  let aBrake = Math.min(brakeUse * CAR.brakeAccel * surfaceOf(car.surface).braking * gm, brakeAt(S[i0 % n]));
  const minBrake = brakeUse * CAR.brakeAccel * 0.2 * gm;
  const horizon = Math.ceil((v * v) / (2 * minBrake) + 30);
  let target = opts.maxSpeed ?? Infinity;
  // A grippier car than the tracks were built for (grip > 1) corners far faster
  // than the crests and jumps allow: it also respects crests on straights (the
  // same 0.35 g load margin as in corners, judged on the most crest-like line
  // across the road, see profileOf) and takes ramp lips at no more than
  // rampSpeed (default 40 m/s, about the standard car's), so it lands where the
  // track expects. Neither applies at grip 1, which keeps the standard autopilot.
  const careful = gm > 1;
  const kvert = careful ? prof.kvMin : prof.kv;
  const lips = careful ? rampLipsOf(track) : null;
  const rampSpeed = opts.rampSpeed ?? 40;
  for (let d = 0; d <= horizon; d += 1) {
    const i = (i0 + Math.round(d / ds)) % n;
    const smp = S[i];
    const surf = surfaceOf(smp.surface);
    aBrake = Math.max(1, Math.min(aBrake, brakeAt(smp)));
    const k = kap[i];
    if (careful && lips.has(i)) {
      const allowed = Math.sqrt(rampSpeed * rampSpeed + 2 * aBrake * d);
      if (allowed < target) target = allowed;
    }
    if (Math.abs(k) < 1e-4 && !(careful && kvert[i] < 0)) continue;
    const vc = cornerSpeed(k, smp.bank ?? 0, kvert[i], surf.grip, gripUse, gm);
    const allowed = Math.sqrt(vc * vc + 2 * aBrake * d);
    if (allowed < target) target = allowed;
  }

  let throttle = 0;
  let brake = 0;
  if (v > target + 0.5) brake = Math.min(1, (v - target) / 3);
  else if (v < target - 0.5) throttle = 1;
  else throttle = 0.4;
  return { throttle, brake, steer, handbrake: false };
}

// ---- shared test helpers ----
/**
 * A flat, endless surface for car-only tests. Pass a surface id ('ice'), or
 * true / false for tarmac / grass.
 */
export function openGround(surface = true) {
  const id = typeof surface === 'string' ? surface : surface ? 'tarmac' : 'grass';
  const onTrack = id !== 'grass';
  return {
    start: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 },
    query: () => ({ s: 0, lateral: 0, height: 0, normal: { x: 0, y: 1, z: 0 }, onTrack, surface: id }),
  };
}

/**
 * Drive a full session with the autopilot.
 * onTick(session) is called after every step. tuning: CarTuning for the session (omitted: none passed).
 */
export function runRace(track, best = null, { maxSeconds = 600, onTick, autopilot, tuning } = {}) {
  const session = tuning === undefined ? createSession(track, best) : createSession(track, best, { tuning });
  const events = [];
  let offTrackTicks = 0;
  for (let i = 0; i < maxSeconds * TICK_HZ && session.phase !== 'finished'; i++) {
    session.step(autopilotInput(session.car, track, autopilot));
    if (session.phase === 'racing' && !session.car.onTrack) offTrackTicks++;
    if (onTick) onTick(session);
    events.push(...session.drainEvents());
  }
  return { session, events, offTrackTicks };
}

// ---- synthetic tracks for tests ----
/**
 * Plan-view points along turtle segments, starting at (0, 0) heading +Z.
 * segments: { straight: m } | { left: radius, deg } | { right: radius, deg }.
 * Points every `spacing` metres or less (0.3 R on arcs); each carries d, its distance along
 * the path. The first point is d = 0; the end point is not repeated.
 */
export function turtlePoints(segments, spacing = 8) {
  let x = 0;
  let z = 0;
  let yaw = 0;
  let d = 0;
  const pts = [{ x, z, d }];
  for (const seg of segments) {
    if (seg.straight !== undefined) {
      const n = Math.max(1, Math.ceil(seg.straight / spacing));
      const step = seg.straight / n;
      for (let i = 0; i < n; i++) {
        x += Math.sin(yaw) * step;
        z += Math.cos(yaw) * step;
        d += step;
        pts.push({ x, z, d });
      }
    } else {
      const R = seg.left ?? seg.right;
      const dir = seg.left !== undefined ? 1 : -1;
      const ang = (seg.deg * Math.PI) / 180;
      const n = Math.max(2, Math.ceil((R * ang) / Math.min(spacing, R * 0.3)));
      // centre of the arc is to the left (dir 1) or right (dir -1)
      const cx = x + dir * Math.cos(yaw) * R;
      const cz = z - dir * Math.sin(yaw) * R;
      const y0 = yaw;
      for (let i = 1; i <= n; i++) {
        yaw = y0 + (dir * ang * i) / n;
        x = cx - dir * Math.cos(yaw) * R;
        z = cz + dir * Math.sin(yaw) * R;
        d += (R * ang) / n;
        pts.push({ x, z, d });
      }
    }
  }
  const last = pts.pop();
  return { points: pts, length: d, end: { ...last, yaw } };
}

/**
 * Smooth profile through keys [[d, value], ...] (ascending d), held flat
 * before the first and after the last key.
 * mode 'pchip' (default): monotone cubic, so the value never overshoots and
 *   a key that is a local high or low point is a smooth crest or dip.
 * mode 'ease': smoothstep between keys (flat at every key), for banks.
 */
export function profile(keys, mode = 'pchip') {
  const n = keys.length;
  const m = new Array(n).fill(0);
  if (mode === 'pchip') {
    const sec = [];
    for (let i = 0; i < n - 1; i++) sec.push((keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]));
    for (let i = 1; i < n - 1; i++) {
      const a = sec[i - 1];
      const b = sec[i];
      if (a * b > 0) {
        const h0 = keys[i][0] - keys[i - 1][0];
        const h1 = keys[i + 1][0] - keys[i][0];
        const w1 = 2 * h1 + h0;
        const w2 = h1 + 2 * h0;
        m[i] = (w1 + w2) / (w1 / a + w2 / b);
      }
    }
  }
  return (d) => {
    if (d <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < n; i++) {
      const [d1, v1] = keys[i];
      if (d <= d1) {
        const [d0, v0] = keys[i - 1];
        const h = d1 - d0;
        const u = (d - d0) / h;
        const u2 = u * u;
        const u3 = u2 * u;
        return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * h * m[i - 1] + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * h * m[i];
      }
    }
    return keys[n - 1][1];
  };
}

/**
 * Test oval: two straights and two left 180s, with height and bank profiles
 * over design distance d (the first straight runs from d = 0 along +Z, and
 * there s = d). ramps: [{ d (lip), length, height }].
 */
export function testOval({ hKeys = [[0, 0]], bKeys = [[0, 0]], ramps = [], straight = 300, R = 50, embankmentSlope, laps = 1 } = {}) {
  const { points, length } = turtlePoints([{ straight }, { left: R, deg: 180 }, { straight }, { left: R, deg: 180 }]);
  const h = profile(hKeys);
  const b = profile(bKeys, 'ease');
  return createTrack({
    id: 'test-oval',
    name: 'Test Oval',
    version: 1,
    laps,
    width: 12,
    checkpoints: [0.5],
    embankmentSlope,
    points: points.map((p) => ({ x: p.x, z: p.z, y: h(p.d), bank: b(p.d) })),
    ramps: ramps.map((r) => ({ at: r.d / length, length: r.length, height: r.height })),
  });
}
