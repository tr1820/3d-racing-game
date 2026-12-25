// Stunt session: a Rapier world built from a StuntWorld, with one car.
//
// The only file tree that imports Rapier (with ./car.js). main.js reaches it
// through a dynamic import(), so Rapier is never loaded at startup.
//
// Static geometry: every Block is one collider with no parent body (Rapier's
// cheapest static object): cuboid, wedge (convex hull of its six corners) or
// cylinder. The grass plain is a huge static cuboid whose top face is y = 0.
//
// Determinism: fixed timestep DT, no wall clock, no randomness. Respawn
// restores a snapshot of the world taken right after it was built, so contact
// caches, islands and the broad phase are exactly as in a fresh session.
//
// Timed runs (opts.timed in a world with a finish): a countdown of
// COUNTDOWN_SECONDS during which the physics does not step at all (the car sits
// exactly as in a fresh session, so the motion from GO is bit-identical to free
// roam with the same inputs), then the run clock counts ticks from GO. The
// finish box is not a collider: it is tested in JS after each tick against the
// segment the car's centre of mass travelled, and the entry time is
// interpolated within the tick.
//
// Tuning (opts.tuning, a CarTuning, normalised; default the standard car) is
// handed to the car controller and recorded in exportRun(). Standard tuning
// is bit-identical to a session created without it.
//
// Recording: every input given to step() is quantised (./inputs.js); the
// quantised value drives the car and is appended, run-length encoded, to the
// run since the last (re)spawn.

import RAPIER from '@dimforge/rapier3d-compat';
import { DT, TICK_HZ, COUNTDOWN_SECONDS } from '../sim/constants.js';
import { localCorners, quatFromEulerYXZ } from './world.js';
import { STUNT_CAR, createCarController, poseAngles, qRotate } from './car.js';
import { STUNT_SIM_VERSION } from './constants.js';
import { quantiseInput, toCarInput, appendInput } from './inputs.js';
import { normalizeTuning } from '../sim/tuning.js';

export { STUNT_CAR } from './car.js';

const G = 9.81;

/** Session-wide physics settings. */
export const STUNT_PHYSICS = {
  gravity: G, // m/s^2
  blockFriction: 0.8, // default friction of a block and of the plain
  blockBounce: 0, // default restitution of a block and of the plain
  groundMargin: 50000, // m the plain extends beyond the world's bounds (sim version 2: 5000; a tuned car at 275 m/s crossed that in 18 s)
  groundThickness: 100, // m, so nothing can fall through it
  groundRayLength: 2000, // m, the downward ray for groundY
};

let initPromise = null;
let ready = false;

/** Initialise Rapier's WebAssembly once. Safe to call again. */
export function loadPhysics() {
  if (!initPromise) initPromise = RAPIER.init().then(() => { ready = true; });
  return initPromise;
}

/** Collider description for one block (static, no parent body). */
function blockCollider(b) {
  let desc;
  if (b.shape === 'box') {
    desc = RAPIER.ColliderDesc.cuboid(b.size.x / 2, b.size.y / 2, b.size.z / 2);
  } else if (b.shape === 'cylinder') {
    desc = RAPIER.ColliderDesc.cylinder(b.size.y / 2, b.size.x / 2);
  } else {
    const pts = new Float32Array(localCorners('ramp', b.size.x, b.size.y, b.size.z).flat());
    desc = RAPIER.ColliderDesc.convexHull(pts);
    if (!desc) throw new Error(`Stunt block ${b.index}: could not build the ramp hull`);
  }
  const [x, y, z, w] = b.quat;
  return desc
    .setTranslation(b.pos.x, b.pos.y, b.pos.z)
    .setRotation({ x, y, z, w })
    .setFriction(b.friction ?? STUNT_PHYSICS.blockFriction)
    // A bouncy block's bounce is an impulse at the car's centre of mass (wheels:
    // car.js; chassis: chassisBounce below), so Rapier's own restitution is
    // off for it. With STUNT_CAR.bodyBounce off: Rapier's, at most 1 (M5).
    .setRestitution(STUNT_CAR.bodyBounce ? 0 : Math.min(1, b.bounce ?? STUNT_PHYSICS.blockBounce))
    .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max);
}

/**
 * One physics step. World.step() in rapier3d-compat 0.21 also re-scans every
 * collider handle on the JS side after each step (mapNewSoftBodies), which
 * costs ~1 ms per tick with 5,000 blocks. We create no soft bodies and add no
 * colliders while running, so we call the pipeline directly.
 */
function physicsStep(w) {
  w.physicsPipeline.step(
    w.gravity, w.integrationParameters, w.islands, w.broadPhase, w.narrowPhase,
    w.bodies, w.colliders, w.softBodies, w.impulseJoints, w.multibodyJoints, w.ccdSolver,
  );
}

const COUNTDOWN_TICKS = Math.round(COUNTDOWN_SECONDS * TICK_HZ);
const IDLE = Object.freeze({ throttle: 0, brake: 0, steer: 0, handbrake: false });

/**
 * Where along the segment p0 -> p1 (world points) it first is inside the
 * oriented box { pos, quat, size }: a fraction in [0, 1], or null if the
 * segment misses the box. 0 when p0 is already inside. Box faces count as inside.
 */
export function segmentEntersBox(p0, p1, box) {
  const [qx, qy, qz, qw] = box.quat;
  const inv = { x: -qx, y: -qy, z: -qz, w: qw };
  const a = qRotate(inv, p0.x - box.pos.x, p0.y - box.pos.y, p0.z - box.pos.z);
  const b = qRotate(inv, p1.x - box.pos.x, p1.y - box.pos.y, p1.z - box.pos.z);
  let t0 = 0, t1 = 1;
  for (const k of ['x', 'y', 'z']) {
    const h = box.size[k] / 2;
    const d = b[k] - a[k];
    if (Math.abs(d) < 1e-12) {
      if (a[k] < -h || a[k] > h) return null;
      continue;
    }
    let ta = (-h - a[k]) / d, tb = (h - a[k]) / d;
    if (ta > tb) { const t = ta; ta = tb; tb = t; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return null;
  }
  return t0;
}

/** Save states (session._saveState): the car controller's data fields, deep-copied; a wheel's Rapier collider is kept as its handle. */
function saveController(ctl) {
  const out = {};
  for (const [k, v] of Object.entries(ctl)) {
    if (typeof v === 'function') continue;
    if (k === 'wheels') {
      out.wheels = v.map((w) => {
        const { collider, surface, ...rest } = w;
        return { ...structuredClone(rest), colliderHandle: collider ? collider.handle : null, hasSurface: surface !== undefined };
      });
    } else out[k] = structuredClone(v);
  }
  return out;
}
/** ... and back, into a fresh controller on the restored world. */
function restoreController(ctl, saved, rw, surfaceOf) {
  for (const [k, v] of Object.entries(saved)) {
    if (k === 'wheels') {
      ctl.wheels = v.map((w) => {
        const { colliderHandle, hasSurface, ...rest } = structuredClone(w);
        const wh = rest;
        if (colliderHandle !== null) {
          wh.collider = rw.getCollider(colliderHandle);
          if (hasSurface) wh.surface = surfaceOf(wh.collider);
        }
        return wh;
      });
    } else ctl[k] = structuredClone(v);
  }
}

function wrapAngle(a) {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
}

function freshCarState(spawn) {
  return {
    pos: { x: spawn.x, y: spawn.y, z: spawn.z },
    yaw: spawn.yaw,
    pitch: 0,
    roll: 0,
    vel: { x: 0, y: 0, z: 0 },
    speed: 0,
    steerAngle: 0,
    throttle: 0,
    brake: 0,
    slip: 0,
    wheelsOnGround: 4,
    grounded: true,
    airTime: 0,
    groundY: spawn.y,
    groundNormal: { x: 0, y: 1, z: 0 },
    cameraBoom: 1,
    cameraYaw: spawn.yaw,
    flipped: false,
  };
}

/**
 * Build the Rapier world for a StuntWorld. Needs loadPhysics() resolved.
 * opts.timed: a timed run (countdown, clock, finish box) when the world has a finish.
 * opts.tuning: the car strength (CarTuning), normalised with normalizeTuning; default standard.
 */
export function createStuntSession(world, opts = {}) {
  if (!ready) throw new Error('createStuntSession: await loadPhysics() first');
  const timed = !!(opts && opts.timed) && !!world.finish;
  const tuning = normalizeTuning(opts && opts.tuning);
  const C = STUNT_CAR;
  const P = STUNT_PHYSICS;

  // ── build ──
  let rw = new RAPIER.World({ x: 0, y: -P.gravity, z: 0 });
  rw.timestep = DT;

  /** Surface under a wheel, by collider handle: { friction, bounce }. */
  const surfaces = new Map();
  const defaultSurface = { friction: P.blockFriction, bounce: P.blockBounce };

  const b = world.bounds;
  const reach = Math.max(Math.abs(b.min.x), Math.abs(b.max.x), Math.abs(b.min.z), Math.abs(b.max.z), 0) + P.groundMargin;
  const ground = rw.createCollider(
    RAPIER.ColliderDesc.cuboid(reach, P.groundThickness / 2, reach)
      .setTranslation(0, -P.groundThickness / 2, 0)
      .setFriction(P.blockFriction)
      .setRestitution(P.blockBounce)
      .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max),
  );
  surfaces.set(ground.handle, defaultSurface);
  for (const block of world.blocks) {
    const col = rw.createCollider(blockCollider(block));
    if (block.launch) {
      // a launch pad (car.js): its launch velocity and top-face normal, world axes
      const [x, y, z, w] = block.quat;
      surfaces.set(col.handle, {
        friction: block.friction ?? P.blockFriction,
        bounce: 0,
        launch: { ...block.launch },
        up: qRotate({ x, y, z, w }, 0, 1, 0),
      });
    } else if (block.friction !== undefined || block.bounce !== undefined) {
      surfaces.set(col.handle, {
        friction: block.friction ?? P.blockFriction,
        bounce: block.bounce ?? P.blockBounce,
      });
    }
  }
  // One empty step so the scene queries (ray casts) see the static colliders.
  rw.step();

  // The car, at rest on the spawn point.
  const sp = world.spawn;
  const q0 = quatFromEulerYXZ(0, sp.yaw, 0);
  const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(sp.x, sp.y + C.spawnLift, sp.z)
    .setRotation({ x: q0[0], y: q0[1], z: q0[2], w: q0[3] })
    .setCcdEnabled(true)
    .setCanSleep(false);
  let body = rw.createRigidBody(bodyDesc);
  const hx = C.width / 2, hy = (C.carHeight - C.chassisBottom) / 2, hz = C.length / 2;
  const cy = C.chassisBottom + hy;
  const chassisDesc = RAPIER.ColliderDesc.roundCuboid(hx - C.chassisRound, hy - C.chassisRound, hz - C.chassisRound, C.chassisRound)
    .setTranslation(0, cy, 0)
    .setFriction(C.bodyFriction)
    // the chassis' friction wins over the block's (Min outranks Average), so a
    // body scraping a wall or landing on its belly slides instead of snagging
    .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
    .setRestitution(C.bodyRestitution)
    .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max)
    .setMassProperties(
      C.mass,
      { x: 0, y: C.comHeight - cy, z: C.comForward },
      { x: C.inertia[0], y: C.inertia[1], z: C.inertia[2] },
      { x: 0, y: 0, z: 0, w: 1 },
    );
  let chassis = rw.createCollider(chassisDesc, body);
  const chassisHandle = chassis.handle;
  const bodyHandle = body.handle;
  /** Bouncy blocks by collider handle: their bounce. */
  const bouncy = new Map();
  for (const [h, s] of surfaces) if (s.bounce > 0) bouncy.set(h, s.bounce);

  const snapshot = rw.takeSnapshot();

  const surfaceOf = (collider) => surfaces.get(collider.handle) ?? defaultSurface;
  let ctl = createCarController(RAPIER, rw, body, surfaceOf, tuning);
  const downRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  const boomRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  const groundHandle = ground.handle;
  let groundCol = ground;
  const UP = Object.freeze({ x: 0, y: 1, z: 0 });

  /** Unit normal of the surface the downward ray hit; straight up for the plain, a miss, or a ray that starts inside a block. */
  function groundNormalOf(hit) {
    if (!hit || hit.collider.handle === groundHandle || hit.timeOfImpact <= 1e-6) return { ...UP };
    let { x, y, z } = hit.normal;
    const l = Math.hypot(x, y, z);
    if (!(l > 1e-9)) return { ...UP };
    if (y < 0) { x = -x; y = -y; z = -z; }
    return { x: x / l, y: y / l, z: z / l };
  }

  /**
   * StuntCarState.cameraBoom: one ray from 1 m above the car's position to the
   * camera's rest position (cameraBoomBack behind, opposite cameraYaw, and
   * cameraBoomUp above), against the blocks only. The clear fraction, less a
   * margin so the camera stops short of the surface, never below cameraBoomMin.
   */
  function cameraBoomOf(t, yaw) {
    const dx = -Math.sin(yaw) * C.cameraBoomBack;
    const dy = C.cameraBoomUp - C.cameraBoomPivot;
    const dz = -Math.cos(yaw) * C.cameraBoomBack;
    const len = Math.hypot(dx, dy, dz);
    boomRay.origin = { x: t.x, y: t.y + C.cameraBoomPivot, z: t.z };
    boomRay.dir = { x: dx / len, y: dy / len, z: dz / len };
    const hit = rw.castRay(boomRay, len, true, undefined, undefined, groundCol, body);
    if (!hit) return 1;
    return Math.min(1, Math.max(C.cameraBoomMin, (hit.timeOfImpact - C.cameraBoomMargin) / len));
  }

  /** The car state at rest on the spawn, with the ground and camera rays cast. */
  function initialCarState() {
    const car = freshCarState(sp);
    const com = body.worldCom();
    downRay.origin = { x: com.x, y: com.y, z: com.z };
    const hit = rw.castRayAndGetNormal(downRay, P.groundRayLength, true, undefined, undefined, undefined, body);
    car.groundY = hit ? com.y - hit.timeOfImpact : 0;
    car.groundNormal = groundNormalOf(hit);
    car.cameraBoom = cameraBoomOf(body.translation(), car.cameraYaw);
    return car;
  }

  // ── per-run state ──
  let events = [];
  let ticks = 0;
  let airTime = 0;
  const fallHistory = new Float64Array(12); // downward speed over the last 0.1 s of flight
  let fallIdx = 0;
  let impactCooldown = 0;
  let flippedFor = 0;
  let cameraTarget = sp.yaw;
  let countdownTicks = 0;
  let recorded = []; // run-length encoded inputs since the last (re)spawn

  const session = {
    world,
    car: initialCarState(),
    timed,
    phase: timed ? 'countdown' : 'free',
    countdown: timed ? COUNTDOWN_SECONDS : 0,
    time: 0,
    result: null,
    step,
    respawn,
    exportRun() {
      return {
        worldId: world.id,
        worldVersion: world.version,
        simVersion: STUNT_SIM_VERSION,
        timed,
        tuning: { ...tuning },
        inputs: recorded.slice(),
        time: session.result ? session.result.time : null,
      };
    },
    drainEvents() {
      const out = events;
      events = [];
      return out;
    },
    dispose() {
      if (rw) rw.free();
      rw = null;
      body = null;
      ctl = null;
    },
    /** Internal handles for tests and tools. Not part of the contract. */
    get _physics() { return { RAPIER, world: rw, body, controller: ctl }; },
    /**
     * TOOL / TEST API, not part of the contract (save states for tool-assisted
     * search: test/helpers/stunt-chain-search.mjs). The complete simulation
     * state at this tick: the Rapier world (a snapshot), every field of the
     * car controller, the session's own per-run state (clock, phase,
     * countdown, timers, fall history, recorded inputs, queued events) and
     * the reported car state. Stepping is not affected in any way.
     */
    _saveState() {
      if (!rw) throw new Error('StuntSession: used after dispose()');
      return {
        snapshot: rw.takeSnapshot(),
        controller: saveController(ctl),
        events: structuredClone(events),
        ticks, airTime, fallHistory: Float64Array.from(fallHistory), fallIdx, impactCooldown, flippedFor, cameraTarget, countdownTicks,
        recorded: recorded.slice(),
        session: structuredClone({ car: session.car, phase: session.phase, countdown: session.countdown, time: session.time, result: session.result }),
      };
    },
    /** TOOL / TEST API: go back to a state from _saveState() (of this session); the same inputs then give bit-identical ticks. The state can be restored any number of times. */
    _restoreState(st) {
      if (!rw) throw new Error('StuntSession: used after dispose()');
      rw.free();
      rw = RAPIER.World.restoreSnapshot(st.snapshot);
      rw.timestep = DT;
      body = rw.getRigidBody(bodyHandle);
      groundCol = rw.getCollider(groundHandle);
      chassis = rw.getCollider(chassisHandle);
      ctl = createCarController(RAPIER, rw, body, surfaceOf, tuning);
      restoreController(ctl, st.controller, rw, surfaceOf);
      events = structuredClone(st.events);
      ticks = st.ticks; airTime = st.airTime; fallHistory.set(st.fallHistory); fallIdx = st.fallIdx;
      impactCooldown = st.impactCooldown; flippedFor = st.flippedFor; cameraTarget = st.cameraTarget; countdownTicks = st.countdownTicks;
      recorded = st.recorded.slice();
      const v = structuredClone(st.session);
      session.car = v.car; session.phase = v.phase; session.countdown = v.countdown; session.time = v.time; session.result = v.result;
    },
  };

  if (timed) events.push({ type: 'countdown', n: COUNTDOWN_SECONDS });

  function step(input) {
    if (!rw) throw new Error('StuntSession: used after dispose()');
    const qi = quantiseInput(input);
    appendInput(recorded, qi);
    const phase = session.phase;
    if (phase === 'countdown') {
      stepCountdown();
    } else if (phase === 'finished') {
      physicsTick(autoBrake());
      // the automatic stop is not the player's input: report nothing applied
      session.car.throttle = 0;
      session.car.brake = 0;
    } else {
      const c0 = body.worldCom();
      physicsTick(toCarInput(qi));
      ticks++;
      session.time = ticks * DT;
      if (phase === 'running') checkFinish(c0, body.worldCom());
    }
  }

  /** One physics tick with the given (quantised) car input. */
  function physicsTick(carInput) {
    ctl.apply(carInput, DT, flippedFor);
    const v0 = body.linvel(); // after our impulses
    physicsStep(rw);
    if (C.bodyBounce && bouncy.size && !ctl.bounced) chassisBounce(v0);
    updateState(v0);
  }

  /**
   * The body (not a wheel) hit a bouncy block this tick: throw the car back
   * along the contact normal with bounce x the closing speed it had before the
   * step (at most bounceMaxOut), as one impulse at the centre of mass, like a
   * wheel landing (car.js). Rapier's restitution is off for bouncy blocks; the
   * chassis' own small restitution has already acted, so only the rest is
   * added. A low side or edge of a pad (a kerb, car.js isKerb) gives no
   * bounce: it is climbed. A pad's top needs a landing's closing speed
   * (padLandingSpeed), a wall's side less (bounceMinSpeed).
   */
  function chassisBounce(v0) {
    let best = null;
    rw.contactPairsWith(chassis, (other) => {
      const e = bouncy.get(other.handle);
      if (!e) return;
      rw.contactPair(chassis, other, (man, flipped) => {
        if (man.numContacts() === 0 || man.numSolverContacts() === 0) return;
        const n = man.normal();
        const s = flipped ? 1 : -1; // the manifold normal points from the first collider to the second
        const nx = n.x * s, ny = n.y * s, nz = n.z * s; // from the block toward the car
        const closing = -(v0.x * nx + v0.y * ny + v0.z * nz);
        // a top face (a pad) needs a landing's closing speed, a side (a wall) less
        const min = ny >= C.padTopCos ? C.padLandingSpeed : C.bounceMinSpeed;
        if (!(closing > min) || (best && closing * e <= best.closing * best.e)) return;
        // a low side or edge of a pad is a kerb: climbed, not bounced off
        if (ctl.isKerb(other, man.solverContactPoint(0), { x: nx, y: ny, z: nz })) return;
        best = { nx, ny, nz, closing, e };
      });
    });
    if (!best) return;
    // out = min(bounce x closing, bounceMaxOut) along the normal; Rapier's
    // contact (the chassis' small restitution) has already given part of it.
    // Sim version 3 took that part to be bodyRestitution x closing: right for
    // a square hit (a wall), short for a corner (a car coming down tail first
    // onto a pad, where the contact took less and spun the body), so the
    // larger of that and what is still missing after the step.
    const vNow = body.linvel();
    const out = Math.min(Math.min(best.e, C.bounceMax) * best.closing, C.bounceMaxOut);
    const dv = Math.max(0, out - C.bodyRestitution * best.closing, out - (vNow.x * best.nx + vNow.y * best.ny + vNow.z * best.nz));
    body.applyImpulse({ x: best.nx * dv * C.mass, y: best.ny * dv * C.mass, z: best.nz * dv * C.mass }, true);
  }

  function stepCountdown() {
    // The physics does not step: the car stays exactly as placed on the spawn.
    countdownTicks++;
    const remaining = COUNTDOWN_TICKS - countdownTicks;
    if (remaining > 0) {
      session.countdown = remaining / TICK_HZ;
      if (remaining % TICK_HZ === 0) events.push({ type: 'countdown', n: remaining / TICK_HZ });
      return;
    }
    session.countdown = 0;
    session.phase = 'running';
    events.push({ type: 'go' });
  }

  function checkFinish(c0, c1) {
    const f = segmentEntersBox(c0, c1, world.finish);
    if (f === null) return;
    const time = (ticks - 1 + f) * DT;
    session.time = time;
    session.result = { time };
    session.phase = 'finished';
    events.push({ type: 'finish', time });
  }

  /** After the finish: brake to a stop (throttle brakes while rolling backwards); no air control. */
  function autoBrake() {
    const c = session.car;
    if (c.wheelsOnGround === 0) return IDLE;
    const vF = c.speed;
    if (vF > C.reverseThreshold) return { ...IDLE, brake: 1 };
    if (vF < -C.reverseThreshold) return { ...IDLE, throttle: 1 };
    return IDLE;
  }

  function updateState(v0) {
    const car = session.car;
    const t = body.translation();
    const q = body.rotation();
    const v = body.linvel();
    const w = body.angvel();

    // Contact-driven velocity change (everything but our impulses and gravity).
    const dvx = v.x - v0.x, dvy = v.y - (v0.y - P.gravity * DT), dvz = v.z - v0.z;
    const dv = Math.hypot(dvx, dvy, dvz);
    if (impactCooldown > 0) impactCooldown = Math.max(0, impactCooldown - DT);
    if (dv >= C.impactSpeed && impactCooldown === 0) {
      events.push({ type: 'impact', speed: dv });
      impactCooldown = C.impactCooldown;
    }

    const { yaw, pitch, roll } = poseAngles(q);
    car.pos = { x: t.x, y: t.y, z: t.z };
    car.yaw = yaw;
    car.pitch = pitch;
    car.roll = roll;
    car.vel = { x: v.x, y: v.y, z: v.z };
    const f = qRotate(q, 0, 0, 1);
    const u = qRotate(q, 0, 1, 0);
    car.speed = v.x * f.x + v.y * f.y + v.z * f.z;
    car.steerAngle = ctl.steerAngle;
    car.throttle = ctl.throttle;
    car.brake = ctl.brake;
    car.slip = ctl.slip;

    // Air time and landings.
    const n = ctl.wheelsOnGround;
    if (n > 0) {
      if (airTime >= C.landMinAir) {
        // the fastest fall over the last moments in the air (a nose or the body
        // may have touched a tick or two before the wheels)
        let impact = 0;
        for (const f of fallHistory) impact = Math.max(impact, f);
        events.push({ type: 'land', impact, airTime });
      }
      airTime = 0;
      fallHistory.fill(0);
    } else {
      airTime += DT;
      fallHistory[fallIdx] = Math.max(0, -v0.y);
      fallIdx = (fallIdx + 1) % fallHistory.length;
    }
    car.wheelsOnGround = n;
    car.grounded = n > 0;
    car.airTime = airTime;

    // Ground under the car (for the shadow): height and surface normal.
    const com = body.worldCom();
    downRay.origin = { x: com.x, y: com.y, z: com.z };
    const hit = rw.castRayAndGetNormal(downRay, P.groundRayLength, true, undefined, undefined, undefined, body);
    car.groundY = hit ? com.y - hit.timeOfImpact : 0;
    car.groundNormal = groundNormalOf(hit);

    // Camera yaw: travel direction when moving forward-ish, else the heading.
    const hs = Math.hypot(v.x, v.z);
    if (hs > C.cameraTravelSpeed && car.speed > -C.reverseThreshold * 4) {
      cameraTarget = Math.atan2(v.x, v.z);
    } else {
      // heading from the forward axis, falling back on the up axis when the
      // nose points up or down (does not change when the car rolls)
      const hx = f.x - u.x * f.y, hz = f.z - u.z * f.y;
      if (hx * hx + hz * hz > 1e-4) cameraTarget = Math.atan2(hx, hz);
    }
    const diff = wrapAngle(cameraTarget - car.cameraYaw);
    const maxTurn = C.cameraMaxRate * DT;
    car.cameraYaw = wrapAngle(car.cameraYaw + Math.max(-maxTurn, Math.min(maxTurn, diff * Math.min(1, C.cameraRate * DT))));
    car.cameraBoom = cameraBoomOf(t, car.cameraYaw);

    // Resting on the roof or a side.
    const still = Math.hypot(v.x, v.y, v.z) < C.flippedSpeed && Math.hypot(w.x, w.y, w.z) < 1;
    if (u.y < C.flippedUpY && still) flippedFor += DT;
    else flippedFor = 0;
    car.flipped = flippedFor >= C.flippedTime;
  }

  function respawn() {
    if (!rw) throw new Error('StuntSession: used after dispose()');
    rw.free();
    rw = RAPIER.World.restoreSnapshot(snapshot);
    rw.timestep = DT;
    body = rw.getRigidBody(bodyHandle);
    groundCol = rw.getCollider(groundHandle);
    chassis = rw.getCollider(chassisHandle);
    ctl = createCarController(RAPIER, rw, body, surfaceOf, tuning);
    events = [];
    ticks = 0;
    airTime = 0;
    fallHistory.fill(0);
    fallIdx = 0;
    impactCooldown = 0;
    flippedFor = 0;
    cameraTarget = sp.yaw;
    countdownTicks = 0;
    recorded = [];
    session.time = 0;
    session.result = null;
    session.phase = timed ? 'countdown' : 'free';
    session.countdown = timed ? COUNTDOWN_SECONDS : 0;
    session.car = initialCarState();
    if (timed) events.push({ type: 'countdown', n: COUNTDOWN_SECONDS });
  }

  return session;
}
