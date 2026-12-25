// Arcade car model. No physics library. Deterministic: plain arithmetic only.
//
// State that matters: heading (yaw), yaw rate, and the velocity split into a
// forward part vF and a sideways part vR (positive = to the car's right). The
// slip angle beta = atan(vR / vF) is how far the heading leads the direction of
// travel; positive beta in a left turn means the nose points into the corner.
//
// Per tick:
//   1. Steering: fast rate-limited smoothing toward the input. Full lock shrinks
//      with speed so that full lock always asks for steerLockGrip times the
//      tarmac grip limit: plenty of bite at every speed, never a dead key.
//   2. Longitudinal: engine (traction- then power-limited), brakes / reverse,
//      handbrake, drag ~ v^2 and rolling resistance. Surface-scaled.
//   3. Yaw: the yaw rate follows a target quickly (yawResponse). The target is
//      the kinematic bicycle yaw rate, boosted by "rotation" (lifting off,
//      braking, power on loose ground, handbrake) and capped a little above what
//      the tyres can turn the velocity by. Because the cap sits above the grip
//      limit, an overdriven car rotates: the nose leads the travel, the tail
//      steps out. A restoring term -stability * beta pulls the nose back toward
//      the direction of travel, so a slide settles at a finite angle and
//      recovers once the steering is straightened. Both scale with grip / speed,
//      so slide angles do not grow at low speed and recovery is slow on ice.
//      Looseness weakens the restoring term; throttle in a big slide weakens it
//      further (a drift can be held on the power); a spin guard stops the car
//      swapping ends unless the handbrake is on.
//   4. Lateral: the tyres remove sideways velocity, at most the lateral grip per
//      tick; the rest is slide. Sideways grip drops once sliding on loose ground.
//   5. Vertical: the car moves in the tangent plane of the ground and is kept
//      on it while the ground can hold it (see "Third dimension" below).
//
// Every surface-dependent number comes from surfaceOf(car.surface).
// Car frame on flat ground: forward = (sin yaw, 0, cos yaw), right = (-cos yaw, 0, sin yaw).
//
// Third dimension (milestone 3). On the ground the arcade model above runs
// unchanged in the tangent plane of the ground: forward is the heading tilted
// into that plane (the car's body axis), right = forward x normal, and vF / vR
// are the velocity along them. On flat ground (normal straight up) every term
// below is exactly zero or one, so flat results are bit-identical to milestone 2.
//   - Gravity acts along the surface: -g * forward.y on vF (climbs cost speed,
//     descents add it) and -g * right.y on vR (a bank pulls the car toward its
//     low side; the tyres hold it or not).
//   - Load: after moving, the velocity is compared with the normal at the new
//     point. The normal acceleration the ground must supply to keep the car on
//     it is the load: load / g = (g * n.y - v.n / dt) / g. It scales grip,
//     traction (not engine power), braking and the yaw cap, smoothed over a
//     few ticks. Crests unload, dips and banked corners load the tyres.
//   - Banking: the bank's gravity component also widens the yaw cap toward the
//     low side, so a properly banked corner is taken faster and adverse camber
//     slower.
//   - Leaving the ground: when the load would be negative (the surface falls
//     away faster than gravity can follow) or the ground drops away by more
//     than snapDown in one tick (a ramp lip, a step), the car flies: gravity,
//     a little drag, a small yaw authority from the steering and nothing else.
//     Pitch follows the flight path gradually; roll levels out.
//   - Landing: the velocity into the surface is removed, a hard landing costs
//     some speed, and pitch and roll settle onto the ground over a few ticks.
//   - Walls: ground that rises more than wallStep in one tick (the back face
//     or side of a ramp) stops the car; it never climbs onto it.
// Orientation (contracts.d.ts): R = Ry(yaw) Rx(pitch) Rz(roll); on the ground
// the up axis equals the ground normal: pitch = atan2(n.forward, n.y), roll =
// asin(n.right). pitch > 0 is nose down, roll > 0 lowers the right side.
//
// Tuning (CarTuning, src/sim/tuning.js): car.tuning = { power: p, topSpeed: k }.
//   - power multiplies both the traction-limited drive (maxDriveAccel) and the
//     engine power (powerPerMass), so on level tarmac every speed is reached in
//     1 / p of the time when k = 1 (resistance scales by p too, see below).
//     The friction-circle use of the drive is measured against the scaled
//     maxDriveAccel, so a strong engine does not wipe out lateral grip.
//   - topSpeed: v^2 drag is scaled by p / k^3 and rolling resistance by p / k.
//     Then p * P / v = (p / k^3) c v^2 + (p / k) r has the root v = k * V0 for
//     every surface (V0 = that surface's standard top speed): the top speed is
//     k times the standard one on every surface, whatever the power. Air drag
//     uses the same scale. Brakes, grip and everything else are unchanged.
//   - grip (gripOf(tuning) = g, 1 when missing; the menu's grip assist gives
//     g = k^2): multiplies the sideways grip (gripAt, so also the steering lock
//     derived from it, the yaw cap, the restoring "stability" turn and the
//     lateral grip of step 4) and every braking force (brakes, throttle-as-brake
//     when rolling back, handbrake), on every surface, before the surface's own
//     multipliers and the load. Grip fade: the fade speed is stretched by
//     sqrt(g), so gripAt(k v, k^2) = k^2 gripAt(v) exactly. With g = k^2 the car
//     at k v therefore has the standard car's corner geometry at v: the same
//     lock, radius and slip angles; every turn rate is k times faster, and the
//     brakes (k^2) stop it from k times the speed in the standard distance.
//     Unchanged on purpose: angle-based slide terms (already scale-free), drive
//     traction (power scales it) and its friction-circle share (a fraction of
//     the scaled drive), gravity on slopes and banks, the load factor and its
//     loadMax cap (load is relative to gravity: grip does not hold the car down
//     on a crest, and the cap keeps a steep bank from giving unlimited grip).
//     Two limits keep a grippy car drivable, both off at g <= 1: the wheel
//     turns in g^(1/4) times slower (0.07 s to full lock becomes 0.16 s at
//     g = 25), and the yaw rate may build by at most yawAccelMax * g^(1/4)
//     rad/s^2, so the k-times-faster yaw response never snaps round (a full
//     brake-and-handbrake stop at 32 g would otherwise spin the car at 60 rad/s).
//     Neither limit affects steady cornering.
//     A car without grip (g = 1) runs exactly the model above: its slides are
//     a choice in the menu (grip assist off), so they are kept.
//   - Sub-steps: a tuned car runs ceil(|v| dt / MAX_SUBSTEP_TRAVEL) sub-steps
//     per tick, so it never moves more than half a metre between ground
//     queries. That keeps the per-step wall test (wallStep), the snap-down and
//     load estimates, landings and the track query's local window working as
//     they do for the standard car. The standard tuning always takes exactly
//     one step with every scale exactly 1: bit-identical to the untuned model.

import { surfaceOf } from './surfaces.js';
import { STANDARD_TUNING, normalizeTuning, gripOf } from './tuning.js';

const G = 9.81;

export const CAR = {
  wheelbase: 2.6, // m, for the kinematic yaw rate
  // steering
  steerMax: 0.6, // rad, front wheel lock at low speed
  steerLockGrip: 1.3, // full lock asks for this multiple of the tarmac grip limit (sets the lock at speed)
  steerRate: 14, // fraction of the current lock per second when turning in (0 to full lock in ~0.07 s)
  steerReturnRate: 18, // fraction of the current lock per second when straightening or reversing
  yawResponse: 22, // 1/s, how fast the yaw rate follows its target
  yawAccelMax: 40, // rad/s^2, yaw acceleration limit above standard grip, times grip^(1/4) (the standard car's quickest flick is about this)
  // engine and brakes
  maxDriveAccel: 7.5, // m/s^2, traction-limited launch on tarmac
  powerPerMass: 180, // W/kg; drive accel = traction * min(maxDriveAccel, this / v)
  brakeAccel: 12.75, // m/s^2, about 1.3 g at full brake on tarmac
  reverseAccel: 4, // m/s^2 when brake is held at a standstill
  reverseMaxSpeed: 12, // m/s
  reverseThreshold: 0.5, // m/s; below this forward speed, brake means reverse
  dragCoef: 0.00103, // 1/m; drag decel = dragCoef * dragMul * v^2 (sets ~55 m/s top speed)
  // grip
  grip: 2.05, // peak lateral grip in g on tarmac at low speed
  gripFadeSpeed: 90, // m/s; grip = grip / (1 + (v / this)^2): about 1.85 g at 30 m/s, 1.5 g at 55
  brakeGripShare: 0.5, // how much full braking eats into lateral grip (friction circle weight)
  driveGripShare: 0.25, // how much full drive force eats into lateral grip, scaled by drive accel / maxDriveAccel
  // rotation and slides. "Rotation" is extra yaw beyond the kinematic rate, as a
  // multiple of the turn the tyres can give the velocity (grip / speed).
  yawCapGrip: 1.12, // yaw rate cap as a multiple of grip / speed; above 1 lets the nose lead the travel
  stability: 3, // restoring yaw rate per rad of slip, in units of grip / speed. Higher = smaller, shorter slides
  liftRotate: 0.25, // extra rotation when off the throttle or braking (weight on the nose)
  powerRotate: 0.1, // extra rotation from full throttle on tarmac (tail steps out under power)
  loosePowerRotate: 0.5, // extra rotation from full throttle, times surface looseness
  looseRotate: 0.15, // extra rotation, times surface looseness
  looseStability: 0.6, // fraction of stability lost at looseness 1 (ice keeps sliding)
  looseSlideGrip: 0.3, // fraction of lateral grip lost when sliding, times looseness
  slideGripAngle: 0.12, // rad of slip at which looseSlideGrip is fully applied
  driftStart: 0.15, // rad of slip where the drift-hold effects below begin (small slides stay stable)
  driftAngle: 0.4, // rad of slip at which the drift-hold effects are fully applied
  driftHoldStability: 0.65, // fraction of stability lost at full throttle in a full drift (power keeps the tail out)
  driftHoldGrip: 0.25, // fraction of lateral grip lost at full throttle in a full drift (wheelspin)
  spinAngle: 0.7, // rad of slip beyond which the spin guard adds stability
  spinRange: 0.4, // rad over which the spin guard ramps to full
  spinStability: 5, // extra stability at full spin guard (off with the handbrake): no spin without the handbrake
  // handbrake
  handbrakeGrip: 0.4, // lateral grip multiplier with the handbrake on (rear wheels locked)
  handbrakeRotate: 0.8, // extra rotation with the handbrake on
  handbrakeStability: 0.25, // stability multiplier with the handbrake on
  handbrakeDecel: 4, // m/s^2 from the locked rear wheels, times surface braking
  // effects
  slipAngleRef: 0.15, // rad of slip angle that reads as slip = 1
  // vertical
  gravity: G, // m/s^2
  // third dimension
  loadMax: 2, // cap on the load factor (g) the tyres can use in a dip or compression
  loadResponse: 25, // 1/s, how fast the tyre load follows the measured load (smooths per-tick noise)
  snapDown: 0.1, // m; ground dropping away by more than this in one tick (a ramp lip) means airborne
  wallStep: 0.35, // m; ground rising more than this in one tick is a wall, not a slope
  wallBounce: 0.1, // fraction of the speed into a wall that comes back out of it
  wallScrub: 0.3, // fraction of the remaining speed lost when hitting a wall
  airDragMul: 1, // drag multiplier in the air (tarmac = 1)
  airYawRate: 0.5, // rad/s, the most yaw the steering can give in the air
  airYawResponse: 4, // 1/s, how fast the air yaw rate follows the steering
  airPitchRate: 2.5, // 1/s, how fast pitch follows the flight path in the air
  airRollRate: 2, // 1/s, how fast roll levels out in the air
  landSettleTime: 0.2, // s, pitch and roll ease onto the ground over this long after a landing
  landSettleRate: 25, // 1/s, easing rate of that settle
  hardLandSpeed: 7, // m/s into the ground above which a landing costs speed
  hardLandLoss: 0.015, // fraction of speed lost per m/s of impact above hardLandSpeed
  hardLandMaxLoss: 0.15, // most speed a single landing can cost
};

/** Longest move, metres, between ground queries for a tuned car (see Tuning above). */
export const MAX_SUBSTEP_TRAVEL = 0.5;

/**
 * Scales derived from a CarTuning (see Tuning above). The standard tuning gives
 * exactly 1 everywhere and a single step per tick.
 */
export function tuningScales(tuning) {
  const p = tuning && Number.isFinite(tuning.power) && tuning.power > 0 ? tuning.power : 1;
  const k = tuning && Number.isFinite(tuning.topSpeed) && tuning.topSpeed > 0 ? tuning.topSpeed : 1;
  const g0 = gripOf(tuning);
  const g = g0 > 0 ? g0 : 1;
  return { power: p, drag: p / (k * k * k), rolling: p / k, grip: g, standard: p === 1 && k === 1 && g === 1 };
}

/**
 * Lateral grip in g on tarmac at a given speed, before surface scaling.
 * grip: the CarTuning grip multiplier (default 1). It multiplies the grip and
 * stretches the fade speed by sqrt(grip), so gripAt(k v, k^2) = k^2 gripAt(v):
 * a car with k^2 grip has, at k times the speed, k^2 times the standard car's
 * grip (see Grip above). With grip 1 the arithmetic is exactly the old one.
 */
export function gripAt(speed, grip = 1) {
  const r = speed / (CAR.gripFadeSpeed * Math.sqrt(grip));
  return (grip * CAR.grip) / (1 + r * r);
}

/** Front wheel lock available at a given speed, radians. grip: CarTuning grip (default 1). */
export function maxSteerAngle(speed, grip = 1) {
  const v = Math.abs(speed);
  if (v < 1) return CAR.steerMax;
  const t = (CAR.steerLockGrip * gripAt(v, grip) * G * CAR.wheelbase) / (v * v);
  return Math.min(CAR.steerMax, Math.atan(t));
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Per-car state that is not part of CarState: the ground normal under the car,
 * the smoothed tyre load, the landing settle timer and the last landing. Kept
 * out of the plain CarState object. px/py/pz detect a car moved by hand.
 */
const internal = new WeakMap();

function freshState(car, track) {
  const q = track.query(car.pos.x, car.pos.z, car.s);
  let st = internal.get(car);
  if (!st) {
    st = { nx: 0, ny: 1, nz: 0, load: 1, settle: 0, landing: null, px: 0, py: 0, pz: 0 };
    internal.set(car, st);
  }
  st.nx = q.normal.x;
  st.ny = q.normal.y;
  st.nz = q.normal.z;
  st.load = 1;
  st.settle = 0;
  if (car.grounded) car.pos.y = q.height;
  st.px = car.pos.x;
  st.py = car.pos.y;
  st.pz = car.pos.z;
  return st;
}

function stateOf(car, track) {
  const st = internal.get(car);
  if (st && st.px === car.pos.x && st.py === car.pos.y && st.pz === car.pos.z) return st;
  return freshState(car, track);
}

/**
 * The landing of the last stepCar call, if it touched down: { impact, airTime }
 * (impact = speed into the ground, m/s). Cleared by reading.
 */
export function takeLanding(car) {
  const st = internal.get(car);
  if (!st || !st.landing) return null;
  const l = st.landing;
  st.landing = null;
  return l;
}

/** Pitch and roll that put the car's up axis on normal n at this yaw. */
export function attitudeOn(n, yaw) {
  const hx = Math.sin(yaw);
  const hz = Math.cos(yaw);
  const nf = n.x * hx + n.z * hz;
  const nr = n.x * -hz + n.z * hx;
  return { pitch: Math.atan2(nf, n.y) + 0, roll: Math.asin(clamp(nr, -1, 1)) + 0 };
}

// Scratch basis: forward f and right r in the tangent plane of normal n at a yaw.
const B = { fx: 0, fy: 0, fz: 0, rx: 0, ry: 0, rz: 0 };
function basis(nx, ny, nz, yaw) {
  const hx = Math.sin(yaw);
  const hz = Math.cos(yaw);
  const nf = nx * hx + nz * hz;
  const fl = Math.sqrt(ny * ny + nf * nf);
  // body forward: the heading tilted into the ground plane (exactly (hx, 0, hz) on flat ground)
  B.fx = (ny * hx) / fl;
  B.fy = -nf / fl;
  B.fz = (ny * hz) / fl;
  // right = forward x normal
  B.rx = B.fy * nz - B.fz * ny;
  B.ry = B.fz * nx - B.fx * nz;
  B.rz = B.fx * ny - B.fy * nx;
  return B;
}

function place(car, track) {
  const st = track.start;
  car.pos.x = st.x;
  car.pos.y = st.y;
  car.pos.z = st.z;
  car.vel.x = 0;
  car.vel.y = 0;
  car.vel.z = 0;
  car.yaw = st.yaw;
  car.pitch = 0;
  car.roll = 0;
  car.yawRate = 0;
  car.steerAngle = 0;
  car.speed = 0;
  car.slip = 0;
  car.throttle = 0;
  car.brake = 0;
  car.airTime = 0;
  const q = track.query(st.x, st.z);
  car.pos.y = Math.max(car.pos.y, q.height);
  car.grounded = true;
  car.onTrack = q.onTrack;
  car.s = q.s;
  car.lateral = q.lateral;
  car.surface = surfaceIdOf(q);
  const att = attitudeOn(q.normal, car.yaw);
  car.pitch = att.pitch;
  car.roll = att.roll;
  const s = freshState(car, track);
  s.landing = null;
}

/** Surface id from a query result; tolerates queries without a surface field. */
function surfaceIdOf(q) {
  return q.surface || (q.onTrack ? 'tarmac' : 'grass');
}

/** A plain CarTuning copy: normalised when given, standard when not. */
function tuningOf(tuning) {
  return tuning ? normalizeTuning(tuning) : { power: STANDARD_TUNING.power, topSpeed: STANDARD_TUNING.topSpeed };
}

/** A car on the grid. tuning: CarTuning (default standard), normalised into car.tuning. */
export function createCar(track, tuning) {
  const car = {
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    roll: 0,
    yawRate: 0,
    steerAngle: 0,
    speed: 0,
    grounded: true,
    onTrack: true,
    s: 0,
    lateral: 0,
    slip: 0,
    surface: 'tarmac',
    throttle: 0,
    brake: 0,
    airTime: 0,
    tuning: tuningOf(tuning),
  };
  place(car, track);
  return car;
}

/** Back on the grid. A given tuning replaces car.tuning; without one the car keeps its own. */
export function resetCar(car, track, tuning) {
  if (tuning || !car.tuning) car.tuning = tuningOf(tuning);
  place(car, track);
}

/**
 * Horizontal unit normal of the wall the car just hit, pointing back toward
 * where it came from: the ramp's back face (along the track), a ramp's side
 * (across it), or simply back along the move.
 */
function wallNormal(track, s0, l0, q, ox, oz, nx, nz) {
  if (track.ramps && track.ramps.length && track.sampleAt) {
    const smp = track.sampleAt(q.s);
    if (Math.abs(l0) > smp.halfWidth && Math.abs(q.lateral) <= smp.halfWidth) {
      const side = l0 > 0 ? 1 : -1;
      return { x: smp.right.x * side, z: smp.right.z * side };
    }
    const L = track.length;
    for (const r of track.ramps) {
      const past = (((s0 - r.sLip) % L) + L) % L;
      if (past < 10) {
        const t = track.sampleAt(r.sLip).tangent;
        return { x: t.x, z: t.z };
      }
    }
  }
  let wx = ox - nx;
  let wz = oz - nz;
  const wl = Math.hypot(wx, wz);
  if (wl < 1e-9) return { x: 0, z: 0 };
  return { x: wx / wl, z: wz / wl };
}

export function stepCar(car, input, track, dt) {
  const throttle = clamp(input.throttle || 0, 0, 1);
  const brake = clamp(input.brake || 0, 0, 1);
  const steerIn = clamp(input.steer || 0, -1, 1);
  const handbrake = !!input.handbrake;
  car.throttle = throttle;
  car.brake = brake;

  const sc = tuningScales(car.tuning);
  if (sc.standard) {
    move(car, throttle, brake, steerIn, handbrake, track, dt, sc);
    return;
  }
  // A tuned car: sub-steps of at most MAX_SUBSTEP_TRAVEL metres each.
  const v = Math.hypot(car.vel.x, car.vel.y, car.vel.z);
  const n = Number.isFinite(v) ? Math.max(1, Math.ceil((v * dt) / MAX_SUBSTEP_TRAVEL)) : 1;
  const h = dt / n;
  const st = stateOf(car, track);
  const before = st.landing;
  let landing = null;
  for (let i = 0; i < n; i++) {
    st.landing = null;
    move(car, throttle, brake, steerIn, handbrake, track, h, sc);
    // more than one touchdown in a tick: report the one that ended the longest flight
    if (st.landing && (!landing || st.landing.airTime > landing.airTime)) landing = st.landing;
  }
  st.landing = landing || before;
}

/** One step of dt: forces, move, ground contact, walls, orientation. */
function move(car, throttle, brake, steerIn, handbrake, track, dt, sc) {
  const st = stateOf(car, track);
  const ox = car.pos.x;
  const oy = car.pos.y;
  const oz = car.pos.z;
  const s0 = car.s;
  const l0 = car.lateral;

  if (car.grounded) groundStep(car, st, throttle, brake, steerIn, handbrake, dt, sc);
  else airStep(car, st, steerIn, dt, sc);

  car.pos.x += car.vel.x * dt;
  car.pos.y += car.vel.y * dt;
  car.pos.z += car.vel.z * dt;

  let q = track.query(car.pos.x, car.pos.z, car.s);
  const h = q.height;

  // Walls: ground that rises too far in one tick is a face, not a slope.
  const rise = h - car.pos.y;
  const wall = car.grounded ? rise > CAR.wallStep : rise > CAR.wallStep && h - oy > CAR.wallStep;
  if (wall) {
    const w = wallNormal(track, s0, l0, q, ox, oz, car.pos.x, car.pos.z);
    car.pos.x = ox;
    car.pos.y = oy;
    car.pos.z = oz;
    const vin = car.vel.x * w.x + car.vel.z * w.z;
    if (vin < 0) {
      car.vel.x -= (1 + CAR.wallBounce) * vin * w.x;
      car.vel.z -= (1 + CAR.wallBounce) * vin * w.z;
    }
    car.vel.x *= 1 - CAR.wallScrub;
    car.vel.z *= 1 - CAR.wallScrub;
    car.yawRate *= 1 - CAR.wallScrub;
    q = track.query(ox, oz, s0);
    if (car.grounded) {
      // keep the velocity in the ground plane
      const vn = car.vel.x * st.nx + car.vel.y * st.ny + car.vel.z * st.nz;
      car.vel.x -= vn * st.nx;
      car.vel.y -= vn * st.ny;
      car.vel.z -= vn * st.nz;
      const b = basis(st.nx, st.ny, st.nz, car.yaw);
      car.speed = car.vel.x * b.fx + car.vel.y * b.fy + car.vel.z * b.fz;
    }
  } else if (car.grounded) {
    const n = q.normal;
    const vn = car.vel.x * n.x + car.vel.y * n.y + car.vel.z * n.z;
    const g = CAR.gravity;
    const rawLoad = (g * n.y - vn / dt) / g;
    if (rawLoad < 0 || car.pos.y - h > CAR.snapDown) {
      // the ground falls away faster than the car can follow: airborne
      car.grounded = false;
      car.airTime = 0;
      if (car.pos.y < h) car.pos.y = h;
    } else {
      car.pos.y = h;
      const v0 = vn < 0 ? Math.hypot(car.vel.x, car.vel.y, car.vel.z) : 0;
      car.vel.x -= vn * n.x;
      car.vel.y -= vn * n.y;
      car.vel.z -= vn * n.z;
      if (vn < 0) {
        // the ground turned up into the car (a dip, the foot of a ramp): it is
        // redirected along the surface, not slowed (the normal force does no work)
        const v1 = Math.hypot(car.vel.x, car.vel.y, car.vel.z);
        if (v1 > 1e-9) {
          car.vel.x *= v0 / v1;
          car.vel.y *= v0 / v1;
          car.vel.z *= v0 / v1;
        }
      }
      st.load += (Math.min(CAR.loadMax, rawLoad) - st.load) * Math.min(1, CAR.loadResponse * dt);
      st.nx = n.x;
      st.ny = n.y;
      st.nz = n.z;
    }
  } else if (car.pos.y <= h) {
    land(car, st, q, sc);
  }

  // Orientation.
  if (car.grounded) {
    const att = attitudeOn({ x: st.nx, y: st.ny, z: st.nz }, car.yaw);
    if (st.settle > 0) {
      const k = Math.min(1, CAR.landSettleRate * dt);
      car.pitch += (att.pitch - car.pitch) * k;
      car.roll += (att.roll - car.roll) * k;
      st.settle -= dt;
    } else {
      car.pitch = att.pitch;
      car.roll = att.roll;
    }
    car.airTime = 0;
  } else {
    const hx = Math.sin(car.yaw);
    const hz = Math.cos(car.yaw);
    const vh = car.vel.x * hx + car.vel.z * hz;
    if (Math.abs(vh) > 1) {
      const target = Math.atan2(-car.vel.y, Math.abs(vh));
      car.pitch += (target - car.pitch) * Math.min(1, CAR.airPitchRate * dt);
    }
    car.roll -= car.roll * Math.min(1, CAR.airRollRate * dt);
  }

  if (!car.grounded) {
    const cp = Math.cos(car.pitch);
    car.speed = car.vel.x * Math.sin(car.yaw) * cp - car.vel.y * Math.sin(car.pitch) + car.vel.z * Math.cos(car.yaw) * cp;
    car.slip = 0;
  }
  car.s = q.s;
  car.lateral = q.lateral;
  car.onTrack = q.onTrack;
  car.surface = surfaceIdOf(q);
  st.px = car.pos.x;
  st.py = car.pos.y;
  st.pz = car.pos.z;
}

/** Touchdown: remove the velocity into the ground, charge a hard landing, start the settle. */
function land(car, st, q, sc) {
  const n = q.normal;
  const vn = car.vel.x * n.x + car.vel.y * n.y + car.vel.z * n.z;
  let impact = Math.max(0, -vn);
  // Tuned cars only (the standard car keeps the model above): a fast car leaves
  // the ground over the slightest crest and may skim it for a few ticks. If it
  // then meets ground that turns up into it (the foot of a ramp, a hill), only
  // the speed it gained into the ground in the air counts as the impact, i.e.
  // the speed into the surface it took off from (st.n is still that normal).
  // The rest is the ground redirecting the car, lossless as on the ground.
  let keep = 0;
  if (!sc.standard && vn < 0) {
    const fall = Math.min(impact, Math.max(0, -(car.vel.x * st.nx + car.vel.y * st.ny + car.vel.z * st.nz)));
    const v0 = Math.hypot(car.vel.x, car.vel.y, car.vel.z);
    keep = Math.sqrt(Math.max(0, v0 * v0 - fall * fall));
    impact = fall;
  }
  if (vn < 0) {
    car.vel.x -= vn * n.x;
    car.vel.y -= vn * n.y;
    car.vel.z -= vn * n.z;
    if (keep > 0) {
      const v1 = Math.hypot(car.vel.x, car.vel.y, car.vel.z);
      if (v1 > 1e-9) {
        car.vel.x *= keep / v1;
        car.vel.y *= keep / v1;
        car.vel.z *= keep / v1;
      }
    }
  }
  if (impact > CAR.hardLandSpeed) {
    const k = Math.max(1 - CAR.hardLandMaxLoss, 1 - CAR.hardLandLoss * (impact - CAR.hardLandSpeed));
    car.vel.x *= k;
    car.vel.y *= k;
    car.vel.z *= k;
  }
  car.pos.y = q.height;
  car.grounded = true;
  st.landing = { impact, airTime: car.airTime }; // the air step of this tick already counted it
  st.load = 1;
  st.settle = CAR.landSettleTime;
  st.nx = n.x;
  st.ny = n.y;
  st.nz = n.z;
  // forward speed along the new surface
  const b = basis(n.x, n.y, n.z, car.yaw);
  car.speed = car.vel.x * b.fx + car.vel.y * b.fy + car.vel.z * b.fz;
}

/** Ballistic flight: gravity, a little drag, a small yaw authority. */
function airStep(car, st, steerIn, dt, sc) {
  car.airTime += dt;
  // the front wheels still turn (for the view), but give no grip
  const lock = maxSteerAngle(car.speed, sc.grip);
  const target = -steerIn * lock;
  const rate = CAR.steerReturnRate * lock * dt;
  car.steerAngle = clamp(car.steerAngle + clamp(target - car.steerAngle, -rate, rate), -lock, lock);

  const yawTarget = -steerIn * CAR.airYawRate;
  car.yawRate += (yawTarget - car.yawRate) * Math.min(1, CAR.airYawResponse * dt);
  car.yaw += car.yawRate * dt;

  car.vel.y -= CAR.gravity * dt;
  const v = Math.hypot(car.vel.x, car.vel.y, car.vel.z);
  const k = Math.max(0, 1 - CAR.dragCoef * sc.drag * CAR.airDragMul * v * dt);
  car.vel.x *= k;
  car.vel.y *= k;
  car.vel.z *= k;
}

/** The milestone-2 arcade model, run in the tangent plane of the ground. */
function groundStep(car, st, throttle, brake, steerIn, handbrake, dt, sc) {
  const surf = surfaceOf(car.surface);
  const loose = surf.looseness;
  const load = st.load;
  const nx = st.nx;
  const ny = st.ny;
  const nz = st.nz;

  let b = basis(nx, ny, nz, car.yaw);
  let fx = b.fx;
  let fy = b.fy;
  let fz = b.fz;
  let rx = b.rx;
  let ry = b.ry;
  let rz = b.rz;
  let vF = car.vel.x * fx + car.vel.y * fy + car.vel.z * fz;
  let vR = car.vel.x * rx + car.vel.y * ry + car.vel.z * rz;
  const gx = -CAR.gravity * fy; // gravity along forward
  const gr = -CAR.gravity * ry; // gravity along right

  // 1. Steering. Positive steerAngle = left; input steer -1 = left.
  const gm = sc.grip; // CarTuning grip: sideways grip and brakes (exactly 1 unless set)
  const lock = maxSteerAngle(vF, gm);
  const target = -steerIn * lock;
  const turningIn = Math.abs(target) > Math.abs(car.steerAngle) && target * car.steerAngle >= 0;
  // Yaw build-up: above standard grip the wheel turns in more slowly, by grip^(1/4)
  // (0.07 s to full lock becomes 0.10 s at grip 4, 0.12 s at 9, 0.16 s at 25), so a
  // grippy car's yaw rate does not snap up in a few ticks. Straightening and
  // countersteering stay quick. Exactly the old rate at grip <= 1.
  const inRate = gm > 1 ? CAR.steerRate / Math.sqrt(Math.sqrt(gm)) : CAR.steerRate;
  const rate = (turningIn ? inRate : CAR.steerReturnRate) * lock * dt;
  car.steerAngle += clamp(target - car.steerAngle, -rate, rate);
  car.steerAngle = clamp(car.steerAngle, -lock, lock);

  // 2. Longitudinal.
  let aLong = 0;
  let brakeUse = 0;
  let driveUse = 0;
  if (throttle > 0 && vF >= -CAR.reverseThreshold) {
    // power scales the traction limit and the engine power together (exactly 1 for the standard car)
    const drive = throttle * surf.traction * Math.min(CAR.maxDriveAccel * sc.power * load, (CAR.powerPerMass * sc.power) / Math.max(vF, 1));
    aLong += drive;
    driveUse = drive / (CAR.maxDriveAccel * sc.power);
  } else if (throttle > 0) {
    // throttle while rolling backwards acts as a brake
    aLong += throttle * CAR.brakeAccel * surf.braking * load * gm;
    brakeUse = throttle;
  }
  if (brake > 0) {
    if (vF > CAR.reverseThreshold) {
      aLong -= brake * CAR.brakeAccel * surf.braking * load * gm;
      brakeUse = Math.max(brakeUse, brake);
    } else if (throttle === 0 && vF > -CAR.reverseMaxSpeed) {
      aLong -= brake * CAR.reverseAccel * surf.traction * load;
    }
  }
  if (handbrake && Math.abs(vF) > 0.1) aLong -= Math.sign(vF) * CAR.handbrakeDecel * surf.braking * load * gm;
  aLong += gx;
  // resistance always opposes motion and never reverses it
  const resist = CAR.dragCoef * sc.drag * surf.dragMul * vF * vF + surf.rollingDecel * sc.rolling;
  const vBefore = vF;
  vF += aLong * dt;
  // braking alone never pushes the car through zero (reverse starts below the threshold)
  if (brake > 0 && throttle === 0 && vBefore > CAR.reverseThreshold && vF < 0) vF = 0;
  vF = Math.sign(vF) * Math.max(0, Math.abs(vF) - resist * dt);

  // 3. Yaw.
  const absV = Math.max(Math.abs(vF), 1);
  // surface grip available sideways (before handbrake and slide losses)
  const baseGrip = gripAt(absV, gm) * G * surf.grip * load;
  const circle = Math.sqrt(Math.max(0, 1 - (CAR.brakeGripShare * brakeUse) ** 2 - (CAR.driveGripShare * driveUse) ** 2));
  const beta = vF > 1 ? Math.atan2(vR, vF) : 0; // > 0: nose left of the travel
  const sliding = clamp(Math.abs(beta) / CAR.slideGripAngle, 0, 1);
  const drift = throttle * clamp((Math.abs(beta) - CAR.driftStart) / (CAR.driftAngle - CAR.driftStart), 0, 1);
  let latGrip = baseGrip * circle * (1 - CAR.looseSlideGrip * loose * sliding) * (1 - CAR.driftHoldGrip * drift);
  if (handbrake) latGrip *= CAR.handbrakeGrip;

  const lift = vF > 3 ? Math.max(1 - throttle, brake) : 0;
  let rotate =
    CAR.liftRotate * lift +
    throttle * (CAR.powerRotate + CAR.loosePowerRotate * loose) +
    CAR.looseRotate * loose;
  let stab = CAR.stability * (1 - CAR.looseStability * loose) * (1 - CAR.driftHoldStability * drift);
  let guard = CAR.spinStability * clamp((Math.abs(beta) - CAR.spinAngle) / CAR.spinRange, 0, 1);
  if (handbrake) {
    rotate += CAR.handbrakeRotate;
    stab *= CAR.handbrakeStability;
    guard = 0;
  }
  const turn = baseGrip / absV; // rad/s the tyres can turn the velocity by
  // a bank adds its gravity component toward the low side: more turn that way, less the other
  const capL = (CAR.yawCapGrip + rotate) * (Math.max(0, baseGrip - gr) / absV);
  const capR = (CAR.yawCapGrip + rotate) * (Math.max(0, baseGrip + gr) / absV);
  const rKin = (vF * Math.tan(car.steerAngle)) / CAR.wheelbase;
  const rTarget = clamp(rKin * (1 + rotate), -capR, capL) - (stab + guard) * turn * beta;
  let dr = (rTarget - car.yawRate) * Math.min(1, CAR.yawResponse * dt);
  if (gm > 1) {
    // Above standard grip every yaw target is larger (by up to grip / standard at a given
    // speed); its build-up is limited to yawAccelMax * grip^(1/4) so the car never snaps
    // or flicks round faster than a player can follow. Never applied at grip <= 1.
    const lim = CAR.yawAccelMax * Math.sqrt(Math.sqrt(gm)) * dt;
    dr = clamp(dr, -lim, lim);
  }
  car.yawRate += dr;
  car.yaw += car.yawRate * dt;

  // Velocity is unchanged in world space by the rotation; re-express it in the new frame.
  const wx = fx * vF + rx * vR;
  const wy = fy * vF + ry * vR;
  const wz = fz * vF + rz * vR;
  b = basis(nx, ny, nz, car.yaw);
  fx = b.fx;
  fy = b.fy;
  fz = b.fz;
  rx = b.rx;
  ry = b.ry;
  rz = b.rz;
  vF = wx * fx + wy * fy + wz * fz;
  vR = wx * rx + wy * ry + wz * rz;

  // 4. Lateral grip removes sideways velocity, limited. Gravity along the bank first.
  vR += gr * dt;
  const maxDv = latGrip * dt;
  vR -= clamp(vR, -maxDv, maxDv);
  const slideAngle = Math.atan2(Math.abs(vR), Math.max(Math.abs(vF), 1));
  car.slip = Math.abs(vF) < 1 && Math.abs(vR) < 0.5 ? 0 : clamp(slideAngle / CAR.slipAngleRef, 0, 1);

  car.vel.x = fx * vF + rx * vR;
  car.vel.y = fy * vF + ry * vR;
  car.vel.z = fz * vF + rz * vR;
  car.speed = vF;
}
