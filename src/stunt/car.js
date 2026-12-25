// Stunt car: a Rapier dynamic rigid body on four ray-cast wheels.
//
// Why our own ray-cast suspension and not Rapier's DynamicRayCastVehicleController:
// the built-in controller (a port of Bullet's raycast vehicle) gives no say over
// the tyre model: its friction-slip / side-friction pair makes the car either
// skate or trip over its own wheels, it creeps at rest on slopes, its brake is a
// raw impulse cap, and it cannot react to a block's `bounce`. Writing the four
// rays ourselves is ~150 lines and gives: a spring-damper per wheel with bump
// stops and anti-roll bars; a stable impulse-based tyre (it removes the sideways
// slip at each contact up to a friction circle, so it is grippy and kinematic
// below the limit and slides beyond it); a parking hold so the car sits still on
// slopes; surface friction and bounce taken from the block under each wheel.
// Everything else (collisions of the chassis box with the world, tumbling, CCD)
// is Rapier's rigid body. No rotation is constrained.
//
// Body frame: origin = the point on the ground under the car's centre when the
// suspension sits at its static ride height. +z forward, +y up, +x = the car's
// LEFT (so the car's right is -x, matching the Pose convention). The chassis
// collider spans y = chassisBottom .. carHeight above that origin.
//
// Per tick (before world.step):
//   1. steering smoothed toward the input, lock reduced with speed
//   2. four rays along the body's down axis -> suspension force (spring, damper,
//      anti-roll bar, bump stop with rebound damping so landings stick); a wheel
//      LANDING on a bouncy block (touching down, closing faster than
//      padLandingSpeed) instead throws the whole car back (one impulse at the
//      centre of mass, bounce x closing speed, at most bounceMaxOut); driving
//      onto, across or parking on a pad is ordinary driving; a wheel meeting a
//      pad's low side is a kerb (no bounce); a wheel ray meeting the top of
//      an armed LAUNCH pad replaces the car's velocity with the pad's launch
//      velocity, clears its spin and ends the tick there (see the "launch
//      pads" tunables); for launchFreeTime after that no wheel touches, and
//      for up to launchAlignTime the body is turned to face the launch
//      instead of air control
//   3. tyre impulses in the contact plane: drive / brake / hold / handbrake along
//      the wheel, side-slip removal across it, clamped to a friction circle
//      (an ellipse for a driven wheel of a car tuned above standard power;
//      scaled by the tuned grip); the drive of a power above
//      wheelDriveMaxPower partly at the CoM
//   4. yaw stability (tuned cars above the standard top speed; with grip also
//      lower), the yaw acceleration limit (grip only), drag; then one of:
//      self-righting (resting on the roof or a side, after a
//      second, on the accelerator), or air control when no wheel touches (steer =
//      yaw, or roll with the handbrake; throttle / brake = pitch; slow leftover
//      spin is damped)
// All forces are accumulated into one linear and one angular impulse and
// applied once. Pure arithmetic in JS plus Rapier: deterministic.
// Milestone 6 changes are marked "(M5: old value)" or "new in M6" below;
// sim version 3 (launchpads, player tuning) "new in sim version 3"; sim
// version 4 (pads as surfaces, grip, power to 25) "new in sim version 4".
//
// Player tuning (CarTuning, src/sim/tuning.js): power p multiplies the launch
// limit, the engine power and reverse; topSpeed T multiplies the engine power
// again (like gearing) and the drag is scaled by p / T^2, so the level-ground
// top speed is exactly T times the standard car's whatever p is, and the time
// to a given speed goes as 1 / p. With the standard tuning every factor is 1
// and the arithmetic is bit-identical to an untuned car.
//
// Grip (sim version 4; CarTuning.grip, read with gripOf: 1 when missing; the
// menu's grip assist gives g = T^2). g multiplies the tyres' friction limit on
// every surface (sideways grip, and so the friction circle), the brakes (and
// the throttle-as-brake rolling backwards), the parking hold and the yaw rate
// the high-speed stability aid allows. With g = k^2 and T = k the car takes a
// given corner at about k times the standard car's speed and stops from its
// top speed in about the standard car's distance. What keeps g times the
// force from rolling, pitching or spinning the car (all off at g <= 1, where
// the arithmetic is exactly sim version 3's):
//   - the tyres' side force and an undriven wheel's brake / rolling force act
//     at 1 / g of their usual height below the CoM, the height measured along
//     the contact normal (not the body's up axis: see apply()), so the roll in
//     a corner and the pitch under braking at the limit are the standard car's;
//   - the steering lock's fade speed is stretched by g^(1/4) (steerLock), and
//     the wheel turns in g^(1/4) times slower;
//   - on the wheels the yaw rate builds by at most yawAccelMax x g^(1/4)
//     rad/s^2, so a flick or a handbrake turn never snaps round;
//   - the stability aid (yawAssist*) also acts below yawAssistFrom, weighted
//     1 - 1 / sqrt(g) (forward, no handbrake), so a lift-off in a corner does
//     not let the tail swing round.

import { STANDARD_TUNING as STANDARD, gripOf } from '../sim/tuning.js';

const G = 9.81;
const WORLD_UP = Object.freeze({ x: 0, y: 1, z: 0 });

/** Every stunt car tunable. Units: SI. Revisited in milestone 6. */
export const STUNT_CAR = {
  // ── body ──
  mass: 1200, // kg
  /** Principal moments of inertia about the body's x (pitch), y (yaw), z (roll) axes through the CoM, kg m^2. */
  inertia: [1900, 2100, 560],
  /** Centre of mass above the body origin (ground at ride height), m. Low = hard to roll, but it still rolls. */
  comHeight: 0.45,
  /** CoM along the body's forward axis, m (0 = between the axles). */
  comForward: 0,
  length: 4.2, // m, chassis collider
  width: 1.9, // m
  carHeight: 1.2, // m, roof above the ground at ride height
  chassisBottom: 0.3, // m, underside above the ground at ride height (ground clearance)
  chassisRound: 0.08, // m, rounded edges of the chassis box so it slides off edges instead of snagging
  bodyFriction: 0.3, // chassis against blocks; it wins over the block's friction (M5: 0.55, averaged with the block's 0.8): glancing a wall scrubs some speed instead of stopping the car
  bodyRestitution: 0.1, // chassis bounciness (blocks combine it with theirs by max)

  // ── wheels and suspension ──
  wheelX: 0.8, // m, half track
  wheelFrontZ: 1.3, // m, front axle ahead of the origin
  wheelRearZ: -1.3, // m, rear axle (wheelbase 2.6 m like the race car)
  hardpointY: 0.55, // m, where each suspension ray starts, above the origin (inside the chassis)
  wheelRadius: 0.34, // m
  springRate: 30000, // N/m per wheel (~1.6 Hz ride)
  dampCompression: 2100, // N s/m while compressing
  dampRebound: 3000, // N s/m while extending
  maxTravelDown: 0.12, // m the wheel can droop below static ride height before it leaves the ground
  bumpStopLength: 0.05, // m of suspension length below which the bump stop acts
  bumpStopRate: 250000, // N/m of the bump stop
  bumpStopDamping: 12000, // N s/m while compressing into the bump stop (eats some of a hard landing)
  bumpStopRebound: 20000, // N s/m while extending out of the bump stop: a hard landing sticks instead of pogoing (new in M6; 0 = M5)
  maxSuspensionForce: 70000, // N per wheel
  // The damper's compression rate (see apply()): exact on level ground
  // (surface normal within ~6 degrees of vertical) and above damperExactTo,
  // blending in from damperExactFrom; else the sim version 2 approximation.
  damperExactLevelCos: 0.995,
  damperExactFrom: 60, // m/s
  damperExactTo: 90, // m/s
  antiRollFront: 16000, // N/m of left-right compression difference, front axle
  antiRollRear: 9000, // N/m, rear axle

  // ── tyres ──
  tyreGrip: 1.35, // friction coefficient of the tyres on an ordinary block (g of grip)
  /** Fraction of a wheel's side slip removed per tick (0..1). The four wheels act together, so ~0.5. */
  lateralStiffness: 0.5,
  /** m/s; above this (only tuned cars get there on the wheels) the side-slip share falls as this / speed. New in sim version 3. */
  lateralSoftFrom: 60,
  /** Fraction of the longitudinal slip removed per tick when braking or holding. */
  longStiffness: 0.5,
  /** A block's friction is divided by this to scale tyre grip (ordinary blocks = 1x). */
  referenceFriction: 0.8,
  /** Lifts the point where tyre forces act toward the CoM, m (0 = at the contact patch). Softens body roll a little. */
  tyreForceLift: 0.1,

  // ── steering ──
  steerMax: 0.6, // rad, front wheel lock at a standstill
  steerFadeSpeed: 7, // m/s; lock = steerMax / (1 + speed / this)  (about 0.07 rad at 55 m/s)
  steerRate: 8, // fraction of the current lock per second when turning in (0 to full in 0.125 s)
  steerReturnRate: 12, // fraction of the current lock per second when straightening

  // ── engine and brakes (straight-line numbers close to the race car) ──
  maxDriveAccel: 7.5, // m/s^2, traction-limited launch
  powerPerMass: 180, // W/kg; drive accel = min(maxDriveAccel, this / v)
  driveRearShare: 0.6, // all-wheel drive, this share to the rear axle
  /**
   * Power (x standard) up to which all the drive goes through the tyres. With
   * more power (POWER_RANGE reaches 25 since sim version 4; it was 5) the
   * share of the drive above this acts at the CoM along the car's heading in
   * the ground plane, times the share of wheels down and the traction of
   * their surface (block friction / referenceFriction, at most 1): 18 g
   * through the steered front wheels and a friction ellipse made a launch
   * with a touch of steering, or one side on ice, spin the car. Tunings up to
   * this power drive exactly as in sim version 3.
   */
  wheelDriveMaxPower: 5,
  brakeAccel: 12, // m/s^2 at full brake
  brakeFrontShare: 0.6,
  reverseAccel: 4, // m/s^2 when brake is held nearly stopped
  reverseMaxSpeed: 12, // m/s
  reverseThreshold: 0.5, // m/s; below this forward speed, brake means reverse
  dragCoef: 0.00103, // 1/m; drag decel = dragCoef * v^2 (~55 m/s top speed)
  rollingDecel: 0.1, // m/s^2 while coasting on the wheels
  holdSpeed: 0.4, // m/s; below this with no pedal and 3+ wheels down the tyres hold the car still (static friction)
  holdYawRate: 0.3, // rad/s; ... and turning slower than this
  holdAnchorRate: 10, // 1/s; while parked, drift from the parking spot is pulled back at this rate
  handbrakeGrip: 0.7, // rear tyre grip multiplier with the handbrake on (the rear wheels are locked)

  // ── high-speed stability (tuned cars; new in sim version 3) ──
  yawAssistFrom: 60, // m/s on the wheels from which yaw beyond the tyres' reach is damped (above the standard car's top speed)
  yawAssistFull: 90, // m/s; in full from here
  yawAssistFactor: 2, // yaw rate allowed: this x grip / speed (rad/s)
  yawAssistBeta: 2, // 1/s of yaw rate per radian between the nose and the direction of travel
  yawAssistRate: 8, // 1/s; how fast the yaw rate is brought to that
  // With grip g > 1 the aid also acts below yawAssistFrom, weighted 1 - 1 / sqrt(g), fading in over these speeds (forward, no handbrake). New in sim version 4.
  gripAssistFrom: 10, // m/s
  gripAssistFull: 20, // m/s
  /** rad/s^2; with grip g > 1, on the wheels, the yaw rate about the ground normal changes by at most this x g^(1/4) (the standard car's quickest flick is about 10 rad/s^2). New in sim version 4. */
  yawAccelMax: 10,

  // ── air control (only while no wheel touches) ──
  // Off the playground's big ramp (about 1.8 s of air) these allow a full flip
  // or barrel roll; a short tap is a small, easily caught nudge.
  airYawAccel: 6, // rad/s^2 about the body's up axis from full steer (M5: 3)
  airPitchAccel: 8, // rad/s^2: throttle lifts the nose, brake drops it (M5: 3.5)
  airRollAccel: 8, // rad/s^2 about the forward axis: steer with the handbrake held (new in M6)
  airMaxRate: 6, // rad/s; air control does not spin the car faster than this about that axis (M5: 3)
  /** 1/s: with no input on an axis, its spin decays at this rate (0 = off; new in M6). */
  airSpinDamping: 2.5,
  airDampMaxAccel: 4, // rad/s^2 cap of that damping
  airDampFullRate: 1.5, // rad/s; the damping acts in full on spins up to this ...
  airDampZeroRate: 3, // ... and not at all from this up: a tumble (a crash, a clipped edge) keeps its spin

  // ── bounce (blocks with bounce > 0) ──
  /** A wheel landing on a bouncy block throws the car back with bounce x the closing speed, at the CoM. false = M5 springs only. */
  wheelBounce: true,
  bounceMinSpeed: 1.5, // m/s of closing speed below which a bouncy WALL (a side face) acts like an ordinary one
  bounceMax: 2, // the largest bounce honoured by that impulse (above 1 a pad adds energy: a launcher)
  // Landings vs driving (new in sim version 4). A pad's TOP bounces the car
  // only on a landing: a wheel that touches it down this tick (it touched
  // nothing the tick before) while the car closes on it faster than
  // padLandingSpeed. Everything else on a pad top is ordinary driving and the
  // pad is an ordinary surface: rolling on from the ground or across from
  // pad to pad, the suspension working, the small hop over a 0.3 m edge at
  // speed (driving over a 0.3 m block closes at 1.7 m/s at most, measured at
  // 2..55 m/s), a wheel dipping into a gap between pads. 4 m/s is a fall of
  // about 0.8 m: above all of that with room to spare, below the 2 m drop
  // (6.3 m/s) that the landing tests bounce from. It also ends a run of
  // bounces: once a rebound comes back slower than this the springs catch
  // the car (sim version 3 used bounceMinSpeed, 1.5 m/s, for tops too: every
  // touch while driving on a pad was a landing, so the car bounced along).
  padLandingSpeed: 4, // m/s
  /** m/s; no rebound (wheel or body, any bounce) leaves faster than this. A pad with bounce above 1 adds energy on each landing, so repeated bounces grow until they reach it and then level off at about this^2 / 2g (~90 m) above the pad. New in sim version 4. */
  bounceMaxOut: 42,
  // Kerbs and walls (new in sim version 3; isKerb in the controller). A
  // contact with a bouncy block's side or edge (a wheel ray, or the chassis'
  // rounded corner, meeting it along a normal that is not the top's) bounces
  // only if that face is a WALL: the block still stands at kerbHeight above
  // the surface the wheels are on, just behind the contact. With no wheel on
  // a surface the height is measured from the ground just outside the face,
  // and a contact on a face that faces up is a landing. Lower faces and edges
  // are kerbs: climbed like an ordinary block, never bounced off. (Sim version
  // 2 bounced off every face: a wheel ray of a car pitched up while climbing
  // a pad hit the pad's low side, or the chassis' nose its top edge, and the
  // car was thrown back; at speed nothing fired at all.)
  kerbHeight: 0.7, // m; a bouncy face reaching this high above the wheels' surface is a wall
  kerbProbeInset: 0.05, // m behind the contacted face where that height is tested
  padTopCos: 0.85, // a wheel ray hit whose normal is within ~32 degrees of the car's up axis is on a top face (a surface the wheels stand on)
  landingCos: 0.99, // in the air, a contact whose normal is within ~8 degrees of vertical is a landing on a top (or bottom) face; slanted normals are edges
  kerbProbeOut: 0.3, // m; in the air, the face's height is measured from the surface this far outside it, below the contact
  // Drive-on launch (sim version 3 only; off since sim version 4, where a pad
  // is driven onto like any surface): rolling from ordinary ground onto
  // the top of a bouncy block kicks the car straight up off the pad (one
  // impulse at the CoM along the pad's normal), to a hop of about
  // padKickHeight x bounce^2 metres whatever the speed. One kick per arrival:
  // it needs the last surface the wheels touched before the pad to be
  // ordinary ground, so it does not repeat while the car stays on the pad, on
  // landing back on it, or for a car that starts on it. A landing that
  // already bounces higher (bounce x closing speed) keeps that bounce.
  padKick: false, // true = sim version 3's kick on arrival
  /** s on ordinary ground only (no pad under any wheel, no flight) before the next pad counts as a new arrival; so a hop that lands half on the ground does not kick twice. */
  padKickRearm: 0.3,
  padKickHeight: 1.5, // m of rise of the CoM per bounce^2 (measured hop above the pad top, any speed: bounce 0.9 ~0.95 m, 1.65 ~3.8 m)
  /** After a kick, the accelerator does not pitch the car in the air until it has been released once (else a crawl onto a pad with the pedal held down would flip the car backwards); a fresh press pitches as usual. */
  padKickHoldsPitch: true,
  /** The body hitting a bouncy block gets the same impulse (session.js); false = Rapier's restitution (M5). */
  bodyBounce: true,
  /** M5 made the springs stiffer by (1 + b * this) on a block with bounce b (2.5). Now 0: the impulse does the bouncing. */
  bounceStiffening: 0,
  /** ... and the damping weaker by (1 - b * this) (M5: 1). */
  bounceDampingCut: 0,

  // ── launch pads (blocks with `launch`; BlockDef.launch in src/contracts.d.ts) ──
  // A wheel ray meeting a launch block's TOP face (driving on from anywhere,
  // or landing) fires it once per arrival: the car's linear velocity becomes
  // the pad's launch velocity (world axes) and its spin is cleared, so the
  // flight is the same whatever speed, heading or tuning the car came with.
  // Sides and underside do nothing special. Worlds without launch blocks never
  // reach any of this (no arithmetic changes: sim version unchanged).
  /** A ray hit counts as the pad's top when its normal is within ~25 degrees of the pad's up axis. */
  launchTopCos: 0.9,
  /** s a pad's top must have been free of every wheel before it fires again; a pad under the car on its first tick is spent until then. */
  launchRearm: 0.5,
  /** s after a launch during which the wheels are not in contact with anything (the springs and tyres do not act on the launch velocity while they still touch the pad). */
  launchFreeTime: 0.15,
  /**
   * Heading: after a launch the body is turned, over at most launchAlignTime,
   * to face the launch's horizontal direction, upright and level (a car that
   * arrived crooked or on a bank would otherwise fly sideways or rolled and
   * land on its side). Air control takes over when it is done. false = keep
   * the orientation the car had (spin still cleared).
   */
  launchAlign: true,
  launchAlignTime: 0.5, // s, at most
  launchAlignGain: 10, // 1/s: turn rate = angle left x this ...
  launchAlignMaxRate: 8, // rad/s ... at most this
  launchAlignDone: 0.01, // rad; aligned
  /** As padKickHoldsPitch: the accelerator held through a launch does not pitch the car in the air until released once. */
  launchHoldsPitch: true,

  // ── self-righting (new in M6) ──
  selfRighting: true, // false = off: a car on its roof stays there until respawn
  recoverDelay: 1.0, // s the car must have been reported flipped (resting on its roof or side) before the accelerator rights it
  recoverHop: 4.5, // m/s straight up at the start (a ~1 m hop)
  recoverMaxRate: 6, // rad/s, the roll rate it aims for when far from upright
  recoverGain: 5, // 1/s; aimed roll rate = angle from upright x this (eases in, no overshoot)
  recoverMaxAccel: 40, // rad/s^2 cap on how hard it spins the car
  recoverTime: 2.5, // s; the manoeuvre ends after this at the latest
  recoverDoneAngle: 0.35, // rad; ... or once on 3+ wheels within this of upright

  // ── state, camera, events ──
  cameraTravelSpeed: 4, // m/s horizontal; above this the camera follows the direction of travel
  cameraRate: 5, // 1/s, smoothing of cameraYaw
  cameraMaxRate: 4, // rad/s, cameraYaw never turns faster than this
  // cameraBoom (fixed by the contract: from 1 m above the car to 8.5 m behind and 3.3 m above it)
  cameraBoomPivot: 1, // m above the car's position where the boom starts
  cameraBoomBack: 8.5, // m behind the car, opposite cameraYaw
  cameraBoomUp: 3.3, // m above the car's position
  cameraBoomMargin: 0.4, // m the camera stops short of a block
  cameraBoomMin: 0.15, // the boom never reports less than this
  flippedUpY: 0.5, // the body's up axis below this height = on its roof or side
  flippedSpeed: 1.5, // m/s, at rest below this
  flippedTime: 0.5, // s it must stay like that
  impactSpeed: 3, // m/s of contact-driven velocity change that counts as an impact
  impactCooldown: 0.3, // s; one crash, one event
  landMinAir: 0.15, // s of air before touching down counts as a landing
  spawnLift: 0.02, // m above the spawn point the car is placed
};

const C = STUNT_CAR;

/** Wheel layout: front-left, front-right, rear-left, rear-right. Left = +x. */
export function wheelLayout() {
  return [
    { x: C.wheelX, z: C.wheelFrontZ, front: true, left: true },
    { x: -C.wheelX, z: C.wheelFrontZ, front: true, left: false },
    { x: C.wheelX, z: C.wheelRearZ, front: false, left: true },
    { x: -C.wheelX, z: C.wheelRearZ, front: false, left: false },
  ];
}

/** Static load per wheel on each axle, N. */
export function staticWheelLoad(front) {
  const wb = C.wheelFrontZ - C.wheelRearZ;
  const frontShare = (C.comForward - C.wheelRearZ) / wb;
  return (C.mass * G * (front ? frontShare : 1 - frontShare)) / 2;
}

/** Unloaded spring length per axle so the body origin sits exactly on the ground at rest. */
export function restLength(front) {
  return C.hardpointY - C.wheelRadius + staticWheelLoad(front) / C.springRate;
}

/**
 * Front wheel lock available at a given speed, rad. grip: CarTuning grip
 * (default 1); the fade speed is stretched by grip^(1/4). (By sqrt(grip) a car
 * with k^2 grip would have the standard car's lock at k times the speed; full
 * lock then asks it for far more than its grip at 100 m/s and more, where a
 * tick is half a wheelbase of travel and the rigid-body tyres let the tail
 * step out. With grip^(1/4) a 60 m corner still has ample lock at k times
 * the standard car's speed.) With grip 1 the arithmetic is exactly the old one.
 */
export function steerLock(speed, grip = 1) {
  return C.steerMax / (1 + Math.abs(speed) / (C.steerFadeSpeed * Math.sqrt(Math.sqrt(grip))));
}

// ── small vector helpers on {x, y, z} and quaternions {x, y, z, w} ──
export function qRotate(q, x, y, z) {
  const tx = 2 * (q.y * z - q.z * y);
  const ty = 2 * (q.z * x - q.x * z);
  const tz = 2 * (q.x * y - q.y * x);
  return {
    x: x + q.w * tx + (q.y * tz - q.z * ty),
    y: y + q.w * ty + (q.z * tx - q.x * tz),
    z: z + q.w * tz + (q.x * ty - q.y * tx),
  };
}
/** Rotate by the inverse (conjugate) of a unit quaternion. */
function qRotateInv(q, v) {
  return qRotate({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, v.x, v.y, v.z);
}
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Body orientation -> Pose angles (R = Ry(yaw) Rx(pitch) Rz(roll)).
 * pitch > 0 is nose down, roll > 0 lowers the right side.
 */
export function poseAngles(q) {
  const f = qRotate(q, 0, 0, 1); // column 3 of R: (m13, m23, m33)
  const u = qRotate(q, 0, 1, 0); // column 2: (m12, m22, m32)
  const l = qRotate(q, 1, 0, 0); // column 1: (m11, m21, m31)
  const pitch = Math.asin(clamp(-f.y, -1, 1));
  let yaw, roll;
  if (Math.abs(f.y) < 0.9999999) {
    yaw = Math.atan2(f.x, f.z);
    roll = Math.atan2(l.y, u.y);
  } else {
    yaw = Math.atan2(-l.z, l.x);
    roll = 0;
  }
  return { yaw, pitch, roll };
}

/**
 * Create the per-car controller state. `R` is the initialised Rapier module.
 * `surfaceOf(collider)` returns { friction, bounce } of the block under a wheel.
 */
export function createCarController(R, world, body, surfaceOf, tuning = STANDARD) {
  const layout = wheelLayout();
  const ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  const sideRay = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }); // isKerb: straight down beside a face
  const invI = [1 / C.inertia[0], 1 / C.inertia[1], 1 / C.inertia[2]];
  const restLen = [restLength(true), restLength(true), restLength(false), restLength(false)];
  const maxLen = restLen.map((l, i) => l - staticWheelLoad(layout[i].front) / C.springRate + C.maxTravelDown);
  // Player tuning (CarTuning, already normalised). With the standard car every
  // factor below is exactly 1, and multiplying by 1 changes no bits.
  const TP = tuning.power;
  const TS = tuning.topSpeed;
  const dragScale = TP / (TS * TS); // top speed where p * powerPerMass * T / v = drag * v^2 is T x standard
  const driveGrip = Math.max(1, TP); // longitudinal grip of a driven wheel, x (friction ellipse)
  const bodyDriveShare = TP > C.wheelDriveMaxPower ? 1 - C.wheelDriveMaxPower / TP : 0; // see wheelDriveMaxPower
  // Grip (CarTuning.grip, gripOf: 1 when missing). See "Grip" in the header.
  const GR = gripOf(tuning);
  const gripLever = Math.max(1, GR); // tyre side and brake forces act this much nearer the CoM's height
  const steerInRate = C.steerRate / Math.pow(Math.max(1, GR), 0.25); // turn-in slowed by grip^(1/4)
  const gripAssistW = GR > 1 ? 1 - 1 / Math.sqrt(GR) : 0; // weight of the stability aid below yawAssistFrom, with grip
  const yawAccelLim = GR > 1 ? C.yawAccelMax * Math.pow(GR, 0.25) : 0; // 0 = off

  const ctl = {
    steerAngle: 0,
    anchor: null, // where the car parked (CoM), while parked
    wheels: layout.map(() => ({ contact: false, compression: 0, normal: { x: 0, y: 1, z: 0 }, point: { x: 0, y: 0, z: 0 } })),
    wheelsOnGround: 0,
    throttle: 0,
    brake: 0,
    slip: 0,
    speed: 0,
    /** Seconds left of a self-righting manoeuvre; 0 when none is running. */
    recovering: 0,
    /** Bounce impulses given this tick (for tests). */
    bounced: false,
    /** A drive-on launch was given this tick (for tests). */
    kicked: false,
    /** Kicks given since the controller was created (for tests). */
    kicks: 0,
    /** What the wheels last touched: 'ground' (an ordinary surface), 'pad' (the top of a bouncy block) or null (nothing yet). */
    lastSurface: null,
    /** Seconds the wheels have been on ordinary ground (and on no pad) without a break in contact. */
    groundFor: 0,
    /** A kick happened and the accelerator has not been released since (see padKickHoldsPitch). */
    kickLatch: false,
    // ── launch pads ──
    /** A launch pad fired this tick (for tests). */
    launched: false,
    /** Launches since the controller was created (for tests). */
    launches: 0,
    /** Seconds since the controller was created (launch pad bookkeeping only). */
    clock: 0,
    /** Launch pads by collider handle: the clock of the last tick a wheel was on its top. */
    padLastOn: new Map(),
    /** Seconds left in which the wheels are kept out of contact after a launch (launchFreeTime). */
    launchFree: 0,
    /** Seconds left of the heading alignment after a launch; 0 when none. */
    aligning: 0,
    /** Target orientation of that alignment {x, y, z, w}. */
    alignTo: null,
    /** A launch happened and the accelerator has not been released since (launchHoldsPitch). */
    launchLatch: false,
    /** The car's up axis and the height along it of the surface under the wheels (null: no wheel on a top surface), from the last apply(). */
    up: { x: 0, y: 1, z: 0 },
    groundLevel: null,
    /**
     * Is this contact with a bouncy block a kerb (an edge or a low side face,
     * to be climbed like an ordinary block) rather than a wall or a top?
     * `point` and `normal` (unit, from the block toward the car) are in world
     * space. Uses the up axis and ground level of the last apply().
     */
    isKerb(collider, point, normal) {
      let u = this.up;
      let level = this.groundLevel;
      if (level === null) {
        // No wheel on a surface (in the air, or tumbling): heights are
        // measured straight up. A contact with a face that faces up or down is
        // a landing. Otherwise (a side, or an edge: the chassis' rounded
        // corners meet an edge along a slanted normal) the face's height is
        // measured from whatever lies just outside it, below the contact.
        u = WORLD_UP;
        if (Math.abs(normal.y) >= C.landingCos) return false;
        const hl = Math.hypot(normal.x, normal.z);
        if (hl < 1e-6) return false;
        sideRay.origin = { x: point.x + (normal.x / hl) * C.kerbProbeOut, y: point.y + 0.01, z: point.z + (normal.z / hl) * C.kerbProbeOut };
        const hit = world.castRay(sideRay, C.kerbHeight + 0.01, true, undefined, undefined, undefined, body);
        if (!hit) return false; // nothing within a kerb's height below: a wall
        level = sideRay.origin.y - hit.timeOfImpact;
      }
      const rise = level + C.kerbHeight - dot(point, u);
      if (rise <= 0) return false; // the contact itself is higher than a kerb
      const probe = {
        x: point.x - normal.x * C.kerbProbeInset + u.x * rise,
        y: point.y - normal.y * C.kerbProbeInset + u.y * rise,
        z: point.z - normal.z * C.kerbProbeInset + u.z * rise,
      };
      return !collider.containsPoint(probe);
    },
    /**
     * Apply this tick's forces to the body (call before world.step). dt = fixed
     * tick. flippedFor = seconds the car has been resting on its roof or side
     * (0 when not), from the session.
     */
    apply(input, dt, flippedFor = 0) {
      const q = body.rotation();
      const t = body.translation();
      const v = body.linvel();
      const w = body.angvel();
      const com = body.worldCom();
      const f = qRotate(q, 0, 0, 1);
      const u = qRotate(q, 0, 1, 0);
      const l = qRotate(q, 1, 0, 0);
      const m = C.mass;

      const vF = dot(v, f);
      this.speed = vF;
      const hSpeed = Math.hypot(v.x, v.z);
      const spNow = Math.hypot(v.x, v.y, v.z);

      // 1. Steering: input -1 = left = positive angle.
      const lock = steerLock(hSpeed, GR);
      const steerIn = clamp(-(input.steer || 0), -1, 1);
      const target = steerIn * lock;
      const turningIn = Math.abs(target) > Math.abs(this.steerAngle) && target * this.steerAngle >= 0;
      const rate = (turningIn ? steerInRate : C.steerReturnRate) * lock * dt;
      this.steerAngle = clamp(this.steerAngle + clamp(target - this.steerAngle, -rate, rate), -lock, lock);

      // Pedals -> drive force (signed, along the car) and brake request.
      const throttle = clamp(input.throttle || 0, 0, 1);
      const brakeIn = clamp(input.brake || 0, 0, 1);
      let drive = 0; // N total, + forward
      let brake = 0; // 0..1
      let reportThrottle = 0;
      if (brakeIn > 0 && vF > C.reverseThreshold) {
        brake = brakeIn;
      } else if (brakeIn > 0 && throttle === 0) {
        // reverse
        if (vF > -C.reverseMaxSpeed) drive = -brakeIn * m * (C.reverseAccel * TP);
        reportThrottle = brakeIn;
      }
      if (throttle > 0) {
        if (vF < -C.reverseThreshold) {
          brake = Math.max(brake, throttle); // throttle while rolling backwards brakes first
        } else {
          // power scales the launch limit and the engine power; topSpeed the
          // power as well (like gearing), with the drag below
          drive += throttle * m * Math.min(C.maxDriveAccel * TP, (C.powerPerMass * TP * TS) / Math.max(Math.abs(vF), 1));
          reportThrottle = throttle;
        }
      }
      // power above wheelDriveMaxPower: that share of the drive at the CoM (below)
      let bodyDrive = 0;
      if (bodyDriveShare > 0 && drive !== 0) {
        bodyDrive = drive * bodyDriveShare;
        drive -= bodyDrive;
      }
      const coasting = throttle === 0 && brakeIn === 0;
      const handbrake = !!input.handbrake;
      // Resting on the roof or a side (the session's `flipped` timer): no air
      // control there, only the self-righting below.
      const resting = flippedFor > 0;

      // Launch pads: just after a launch no wheel is in contact (launchFreeTime).
      const free = this.launchFree > 0;
      if (free) this.launchFree = Math.max(0, this.launchFree - dt);
      let padTops = null; // launch pads whose top a wheel ray meets this tick: { handle, surface }

      // 2. Suspension rays.
      let contacts = 0;
      const susp = [0, 0, 0, 0];
      const comp = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) {
        const wl = layout[i];
        const wh = this.wheels[i];
        const hp = qRotate(q, wl.x, C.hardpointY, wl.z);
        hp.x += t.x; hp.y += t.y; hp.z += t.z;
        ray.origin = hp;
        ray.dir = { x: -u.x, y: -u.y, z: -u.z };
        const hit = world.castRayAndGetNormal(ray, maxLen[i] + C.wheelRadius, true, undefined, undefined, undefined, body);
        wh.was = wh.contact; // touched something last tick (a pad landing needs a touchdown)
        wh.contact = false;
        if (!hit) { wh.compression = 0; continue; }
        const d = hit.timeOfImpact;
        const sf = surfaceOf(hit.collider);
        if (sf.launch) {
          // a launch pad's top (not its sides or underside: the ray's hit normal against the pad's up axis)
          if (d > 1e-6 && dot(hit.normal, sf.up) >= C.launchTopCos) {
            const h = hit.collider.handle;
            if (!padTops) padTops = [];
            if (!padTops.some((p) => p.handle === h)) padTops.push({ handle: h, surface: sf });
          }
        }
        if (free) { wh.compression = 0; continue; }
        const len = d - C.wheelRadius;
        contacts++;
        wh.contact = true;
        wh.hp = hp;
        wh.point = { x: hp.x - u.x * d, y: hp.y - u.y * d, z: hp.z - u.z * d };
        let n = hit.normal;
        if (dot(n, u) < 0) n = { x: -n.x, y: -n.y, z: -n.z };
        // A ray starting inside a block (toi 0) has no useful normal: use the body's up.
        if (d <= 1e-6) n = { x: u.x, y: u.y, z: u.z };
        wh.normal = n;
        wh.surface = sf;
        wh.collider = hit.collider;
        const x = restLen[i] - len;
        wh.compression = x;
        comp[i] = x;
      }
      // Launch pads: fire an armed pad whose top a wheel meets (see launchTopCos ..
      // launchHoldsPitch). Armed: no wheel on its top for launchRearm, and never
      // on the controller's first tick (a car placed on a pad is not thrown).
      this.launched = false;
      if (padTops) {
        let fire = null;
        for (const p of padTops) {
          const last = this.padLastOn.get(p.handle);
          const armed = last === undefined ? this.clock > 0 : this.clock - last > C.launchRearm;
          if (armed && !fire && !free) fire = p;
          this.padLastOn.set(p.handle, this.clock);
        }
        if (fire) {
          this.clock += dt;
          this.launch(fire.surface, f, throttle);
          for (const wh of this.wheels) { wh.contact = false; wh.compression = 0; }
          this.bounced = false;
          this.kicked = false;
          this.wheelsOnGround = 0;
          this.throttle = reportThrottle;
          this.brake = brake;
          this.slip = 0;
          return;
        }
      }
      this.clock += dt;
      if (this.aligning > 0 && contacts > 0) this.aligning = 0; // touched down: the wheels take over
      if (this.launchLatch && (throttle === 0 || contacts > 0)) this.launchLatch = false;

      // The surface the wheels are on (for telling kerbs from walls): the
      // mean height along the car's up axis of the wheel contacts on top faces.
      let levelSum = 0, levelN = 0;
      for (let i = 0; i < 4; i++) {
        const wh = this.wheels[i];
        wh.top = wh.contact && dot(wh.normal, u) >= C.padTopCos;
        if (wh.top) { levelSum += dot(wh.point, u); levelN++; }
      }
      this.up = u;
      this.groundLevel = levelN ? levelSum / levelN : null;
      // Spring + damper + anti-roll + bump stop.
      for (let i = 0; i < 4; i++) {
        const wh = this.wheels[i];
        if (!wh.contact) continue;
        const wl = layout[i];
        const bounce = Math.min(1, wh.surface.bounce);
        const r = { x: wh.hp.x - com.x, y: wh.hp.y - com.y, z: wh.hp.z - com.z };
        const vp = { x: v.x + w.y * r.z - w.z * r.y, y: v.y + w.z * r.x - w.x * r.z, z: v.z + w.x * r.y - w.y * r.x };
        // Compression rate. Exact: how fast the hardpoint closes on the
        // surface along the ray (its speed toward a top face over the cosine
        // between ray and normal). Sim version 2 used the hardpoint's speed
        // along the body's up axis, which also counts travel along the
        // surface as suspension travel when the body is tilted against it:
        // on level ground a car at speed could settle nose down and low on
        // the dampers, and at the tuned car's speeds it unloads the wheels.
        // That approximation is kept on slopes and curves at ordinary speeds,
        // because the quarter-pipes' feel was tuned with the energy it takes.
        const xApprox = -dot(vp, u);
        let xdot = xApprox;
        if (wh.top) {
          const exact = wh.normal.y >= C.damperExactLevelCos ? 1 : clamp((spNow - C.damperExactFrom) / (C.damperExactTo - C.damperExactFrom), 0, 1);
          if (exact > 0) xdot = xApprox + (-dot(vp, wh.normal) / dot(u, wh.normal) - xApprox) * exact;
        }
        const k = C.springRate * (1 + bounce * C.bounceStiffening);
        const c = (xdot > 0 ? C.dampCompression : C.dampRebound) * (1 - bounce * C.bounceDampingCut);
        let F = k * comp[i] + c * xdot;
        const other = i ^ 1; // the other wheel on this axle
        const arb = wl.front ? C.antiRollFront : C.antiRollRear;
        F += arb * (comp[i] - comp[other]);
        const len = restLen[i] - comp[i];
        if (len < C.bumpStopLength) {
          F += C.bumpStopRate * (C.bumpStopLength - len) * (1 + bounce * C.bounceStiffening);
          F += (xdot > 0 ? C.bumpStopDamping * (1 - bounce * C.bounceDampingCut) : C.bumpStopRebound) * xdot;
        }
        susp[i] = clamp(F, 0, C.maxSuspensionForce);
      }

      // Bouncy blocks: a wheel landing on one throws the whole car back along
      // the surface normal with `bounce` times the speed it came in at, as one
      // impulse at the centre of mass. The height then scales smoothly with
      // bounce^2 and the drop, and a tilted landing does not add spin (a spring
      // per wheel made it depend on which wheel hit first). On a pad's top
      // only a landing counts: a wheel touching down closing faster than
      // padLandingSpeed. Otherwise the pad is an ordinary surface to drive,
      // brake and park on. A wheel ray meeting a bouncy block's low side or
      // edge (a kerb, see isKerb) is left out: that is climbing onto the pad,
      // not landing on it; a higher side is a wall (bounceMinSpeed). No
      // rebound leaves faster than bounceMaxOut. (padKick, off: sim version
      // 3's kick on rolling onto a pad from the ground.)
      this.bounced = false;
      this.kicked = false;
      let bounceE = 0, landing = false;
      const bN = { x: 0, y: 0, z: 0 };
      let padE = 0, groundOn = false;
      const pN = { x: 0, y: 0, z: 0 };
      for (let i = 0; i < 4; i++) {
        const wh = this.wheels[i];
        if (!wh.contact) continue;
        if (!(wh.surface.bounce > 0)) { if (wh.top) groundOn = true; continue; }
        if (wh.top) {
          padE = Math.max(padE, wh.surface.bounce);
          pN.x += wh.normal.x; pN.y += wh.normal.y; pN.z += wh.normal.z;
          if (wh.was) continue; // rolling on the pad: not a landing
          landing = true;
        } else if (this.isKerb(wh.collider, wh.point, wh.normal)) {
          continue;
        }
        bounceE = Math.max(bounceE, wh.surface.bounce);
        bN.x += wh.normal.x; bN.y += wh.normal.y; bN.z += wh.normal.z;
      }
      let bounceJ = null;
      let bounceDv = 0;
      if (bounceE > 0 && C.wheelBounce) {
        const bl = Math.hypot(bN.x, bN.y, bN.z) || 1;
        bN.x /= bl; bN.y /= bl; bN.z /= bl;
        const vn = dot(v, bN) - G * dt * bN.y; // closing speed this tick, gravity included
        if (vn < -(landing ? C.padLandingSpeed : C.bounceMinSpeed)) {
          // out = min(bounce x in, bounceMaxOut) along the normal
          bounceDv = Math.min(-Math.min(bounceE, C.bounceMax) * vn, C.bounceMaxOut) - vn;
          bounceJ = { x: bN.x * bounceDv * m, y: bN.y * bounceDv * m, z: bN.z * bounceDv * m };
          this.bounced = true;
        }
      }
      if (padE > 0 && C.padKick && this.lastSurface === 'ground') {
        // arrived on a pad from ordinary ground: up along the pad's normal to
        // the kick speed, unless a landing bounce already throws it faster
        const pl = Math.hypot(pN.x, pN.y, pN.z) || 1;
        pN.x /= pl; pN.y /= pl; pN.z /= pl;
        const e = Math.min(padE, C.bounceMax);
        const vKick = Math.sqrt(2 * G * C.padKickHeight * e * e);
        const vn = dot(v, pN) - G * dt * pN.y;
        const dvKick = vKick - vn;
        const vAfterBounce = bounceJ ? vn + bounceDv * dot(bN, pN) : vn;
        if (dvKick > 0 && vAfterBounce < vKick) {
          bounceJ = { x: pN.x * dvKick * m, y: pN.y * dvKick * m, z: pN.z * dvKick * m };
          this.kicked = true;
          this.kicks++;
          this.bounced = true;
          if (C.padKickHoldsPitch) this.kickLatch = true;
        }
      }
      if (this.bounced) susp.fill(0); // the bounce replaces the springs (and so the tyres) on this tick
      if (padE > 0) { this.lastSurface = 'pad'; this.groundFor = 0; }
      else if (groundOn) {
        this.groundFor += dt;
        if (this.lastSurface === null || this.groundFor >= C.padKickRearm) this.lastSurface = 'ground';
      } else {
        this.groundFor = 0;
      }
      if ((throttle === 0 && !this.kicked) || this.lastSurface === 'ground') this.kickLatch = false;

      // 3. Tyres. Impulses are computed from the same snapshot (Jacobi) and summed.
      const L = { x: 0, y: 0, z: 0 }; // linear impulse
      const A = { x: 0, y: 0, z: 0 }; // angular impulse about the CoM
      const addImpulse = (J, p) => {
        L.x += J.x; L.y += J.y; L.z += J.z;
        const r = { x: p.x - com.x, y: p.y - com.y, z: p.z - com.z };
        const tq = cross(r, J);
        A.x += tq.x; A.y += tq.y; A.z += tq.z;
      };
      // Effective mass of the body at point r (from the CoM) along unit direction d.
      const effMass = (r, d) => {
        const rc = qRotateInv(q, cross(r, d));
        return 1 / (1 / m + rc.x * rc.x * invI[0] + rc.y * rc.y * invI[1] + rc.z * rc.z * invI[2]);
      };
      // Drive shares among the wheels that touch.
      let frontOn = 0, rearOn = 0;
      for (let i = 0; i < 4; i++) if (this.wheels[i].contact) (layout[i].front ? frontOn++ : rearOn++);
      let rearShare = C.driveRearShare;
      if (handbrake) rearShare = 0;
      if (rearOn === 0) rearShare = 0;
      if (frontOn === 0) rearShare = rearOn ? 1 : 0;

      // Parked: no pedal, (nearly) still, 3+ wheels down. The tyres act as static
      // friction on the whole body (applied after the suspension, below): they
      // cancel the in-plane velocity the body would have after this tick
      // (including gravity and the springs) and the spin about the ground normal,
      // within the total grip. Per-wheel impulses remove only part of the slip per
      // tick, which would leave a slow creep on slopes.
      const nAvg = { x: 0, y: 0, z: 0 };
      let Nsum = 0;
      for (let i = 0; i < 4; i++) {
        if (!this.wheels[i].contact) continue;
        const n = this.wheels[i].normal;
        nAvg.x += n.x; nAvg.y += n.y; nAvg.z += n.z;
        Nsum += susp[i];
      }
      const nl = Math.hypot(nAvg.x, nAvg.y, nAvg.z) || 1;
      nAvg.x /= nl; nAvg.y /= nl; nAvg.z /= nl;
      const yawRate = dot(w, nAvg);
      const parked = coasting && !handbrake && contacts >= 3 && Math.abs(vF) < C.holdSpeed &&
        Math.hypot(v.x, v.y, v.z) < C.holdSpeed * 2 && Math.abs(yawRate) < C.holdYawRate;
      let slipSum = 0;
      for (let i = 0; i < 4; i++) {
        const wh = this.wheels[i];
        if (!wh.contact) continue;
        const wl = layout[i];
        const n = wh.normal;
        const Fs = susp[i];
        // suspension acts along the body's up axis at the hardpoint
        addImpulse({ x: u.x * Fs * dt, y: u.y * Fs * dt, z: u.z * Fs * dt }, wh.hp);
        if (parked) continue;

        // wheel heading (steered at the front), in the contact plane
        const da = wl.front ? this.steerAngle : 0;
        const cs = Math.cos(da), sn = Math.sin(da);
        let fw = { x: f.x * cs + l.x * sn, y: f.y * cs + l.y * sn, z: f.z * cs + l.z * sn };
        const fn = dot(fw, n);
        fw = { x: fw.x - n.x * fn, y: fw.y - n.y * fn, z: fw.z - n.z * fn };
        const fl = Math.hypot(fw.x, fw.y, fw.z);
        if (fl < 1e-6) continue;
        fw.x /= fl; fw.y /= fl; fw.z /= fl;
        const sw = cross(n, fw); // points to the wheel's left
        const p = {
          x: wh.point.x + u.x * C.tyreForceLift,
          y: wh.point.y + u.y * C.tyreForceLift,
          z: wh.point.z + u.z * C.tyreForceLift,
        };
        const r = { x: p.x - com.x, y: p.y - com.y, z: p.z - com.z };
        const vp = { x: v.x + w.y * r.z - w.z * r.y, y: v.y + w.z * r.x - w.x * r.z, z: v.z + w.x * r.y - w.y * r.x };
        const vf = dot(vp, fw);
        const vs = dot(vp, sw);

        let mu = C.tyreGrip * GR * Math.min(2, wh.surface.friction / C.referenceFriction);
        const locked = handbrake && !wl.front;
        if (locked) mu *= C.handbrakeGrip;
        const limit = mu * Fs * dt;

        // longitudinal
        let Jf = 0;
        let driven = false;
        const mF = effMass(r, fw);
        if (locked) {
          Jf = -vf * mF * C.longStiffness; // locked wheel: try to stop it, the friction circle decides
        } else {
          const axleOn = wl.front ? frontOn : rearOn;
          const share = wl.front ? 1 - rearShare : rearShare;
          if (axleOn > 0 && share > 0) { Jf += (drive * share) / axleOn * dt; driven = drive !== 0; }
          if (brake > 0) {
            driven = false;
            const share = wl.front ? C.brakeFrontShare : 1 - C.brakeFrontShare;
            const maxJ = ((brake * m * (C.brakeAccel * GR) * share) / 2) * dt;
            Jf += clamp(-vf * mF * C.longStiffness, -maxJ, maxJ);
          } else if (coasting) {
            if (Math.abs(vF) < C.holdSpeed) Jf += -vf * mF * C.longStiffness; // coming to a stop
            else Jf += -Math.sign(vf) * Math.min(Math.abs(vf) * mF, (m * C.rollingDecel / 4) * dt);
          }
        }
        // lateral: remove side slip
        const mS = effMass(r, sw);
        // Above lateralSoftFrom the tyre takes out a share of the side slip
        // that falls with speed, so its linear range is a slip ANGLE (as a
        // real tyre's) instead of a slip speed, which at 200 m/s would be a
        // fraction of a milliradian and leave the car with no yaw stability.
        const latSoft = hSpeed > C.lateralSoftFrom ? C.lateralSoftFrom / hSpeed : 1;
        let Js = -vs * mS * C.lateralStiffness * latSoft;
        // Friction circle; with a power above 1 a driven wheel has driveGrip
        // times the grip along the wheel (an ellipse), so traction does not
        // cap the stronger engine.
        const kx = driven ? driveGrip : 1;
        const mag = kx === 1 ? Math.hypot(Jf, Js) : Math.hypot(Jf / kx, Js);
        if (mag > limit) {
          const s = limit / mag;
          slipSum += 1 - s;
          Jf *= s; Js *= s;
        }
        if (kx === 1 && latSoft === 1 && gripLever === 1) {
          addImpulse({ x: fw.x * Jf + sw.x * Js, y: fw.y * Jf + sw.y * Js, z: fw.z * Jf + sw.z * Js }, p);
        } else {
          // Tuned cars only. A driven wheel's force acts as if the suspension
          // had anti-squat: its lever below the CoM is cut by the power, so
          // the pitch it causes is the standard car's and a strong launch does
          // not lift the nose off. Likewise the side force above the standard
          // top speed is raised toward the CoM by the same share as the side
          // slip (a high roll centre), so a slide or a sideways touchdown at
          // 200 m/s, with the tyres at their limit, does not roll the car over.
          // With grip g > 1 the side force's lever is cut by g as well, and an
          // undriven (braking, coasting) wheel's force by g: g times the
          // force on 1 / g of the lever, so the roll in a corner and the pitch
          // under braking stay the standard car's at its own limit.
          // The lift is along the contact normal n (with grip) so the lever
          // does not depend on how the body is tilted: measured along the
          // body's up axis, a front wheel's point drops below the CoM and a
          // rear one rises above it as the nose dips (likewise across the car
          // as it rolls), a moment that grows with the tilt and, with g times
          // the force, beats the springs (the car pitched over under 30 g of
          // braking). Without grip the body axis, as in sim version 3.
          const ax = gripLever === 1 ? u : n;
          const ru = dot(r, ax);
          const rf = ru * (1 - 1 / (driven ? Math.max(kx, gripLever) : gripLever)), rs = ru * (1 - latSoft / gripLever);
          addImpulse({ x: sw.x * Js, y: sw.y * Js, z: sw.z * Js }, { x: p.x - ax.x * rs, y: p.y - ax.y * rs, z: p.z - ax.z * rs });
          addImpulse({ x: fw.x * Jf, y: fw.y * Jf, z: fw.z * Jf }, { x: p.x - ax.x * rf, y: p.y - ax.y * rf, z: p.z - ax.z * rf });
        }
      }

      if (parked) {
        // Velocity the body would have after this tick without the hold: v + L / m + g dt,
        // minus a pull back to where it parked. (Rapier's substeps integrate the
        // position with part of the tick's gravity only, so cancelling the final
        // velocity alone still leaves a creep of a few mm/s on a slope.)
        if (!this.anchor) this.anchor = { x: com.x, y: com.y, z: com.z };
        const k = C.holdAnchorRate;
        const px = v.x + L.x / m + k * (com.x - this.anchor.x);
        const py = v.y + L.y / m - G * dt + k * (com.y - this.anchor.y);
        const pz = v.z + L.z / m + k * (com.z - this.anchor.z);
        const pn = px * nAvg.x + py * nAvg.y + pz * nAvg.z;
        const jx = -(px - nAvg.x * pn), jy = -(py - nAvg.y * pn), jz = -(pz - nAvg.z * pn);
        const mag = Math.hypot(jx, jy, jz) * m;
        const lim = C.tyreGrip * GR * Nsum * dt;
        const sc = mag > lim ? lim / mag : 1;
        L.x += jx * m * sc; L.y += jy * m * sc; L.z += jz * m * sc;
        const ty = -yawRate * C.inertia[1];
        A.x += nAvg.x * ty; A.y += nAvg.y * ty; A.z += nAvg.z * ty;
      }

      if (!parked) this.anchor = null;

      // High-speed stability (only above the standard car's top speed, so
      // only tuned cars use it). The tyres cannot turn the car's path faster
      // than about grip / speed, and once a car at 200 m/s is sliding, the
      // load moving forward as it scrubs speed makes it spin. So on the
      // wheels the yaw rate about the ground normal is steered toward one
      // within yawAssistFactor x grip / speed that also turns the nose back
      // toward the direction of travel (yawAssistBeta per radian of slide).
      let vAssist = clamp((hSpeed - C.yawAssistFrom) / (C.yawAssistFull - C.yawAssistFrom), 0, 1);
      if (gripAssistW > 0 && !handbrake && vF > 0) vAssist = Math.max(vAssist, gripAssistW * clamp((hSpeed - C.gripAssistFrom) / (C.gripAssistFull - C.gripAssistFrom), 0, 1));
      if (vAssist > 0 && contacts >= 3) {
        const maxRate = (C.yawAssistFactor * C.tyreGrip * GR * G) / hSpeed;
        const beta = wrapAngle(Math.atan2(f.x, f.z) - Math.atan2(v.x, v.z)); // nose left of the travel: > 0
        const target = clamp(yawRate, -maxRate, maxRate) - C.yawAssistBeta * beta;
        const ty = (target - yawRate) * Math.min(1, C.yawAssistRate * dt) * vAssist * C.inertia[1];
        A.x += nAvg.x * ty; A.y += nAvg.y * ty; A.z += nAvg.z * ty;
      }

      // The drive above wheelDriveMaxPower: along the heading in the ground
      // plane at the CoM, for the wheels that touch and the traction they have.
      if (bodyDrive !== 0 && contacts > 0) {
        let trac = 0;
        for (let i = 0; i < 4; i++) {
          const wh = this.wheels[i];
          if (wh.contact) trac += Math.min(1, wh.surface.friction / C.referenceFriction) / 4;
        }
        const fn = dot(f, nAvg);
        const hx = f.x - nAvg.x * fn, hy = f.y - nAvg.y * fn, hz = f.z - nAvg.z * fn;
        const hl = Math.hypot(hx, hy, hz);
        if (hl > 1e-6) {
          const J = (bodyDrive * trac * dt) / hl;
          L.x += hx * J; L.y += hy * J; L.z += hz * J;
        }
      }

      // Grip above standard: the tyres could swing the nose round g times
      // harder than the standard car's; the yaw rate about the ground normal
      // builds by at most yawAccelMax x g^(1/4) per second, so a flick or a
      // handbrake turn never snaps round. Steady cornering is untouched.
      if (yawAccelLim > 0 && contacts > 0) {
        const dw = dot(A, nAvg) / C.inertia[1];
        const lim = yawAccelLim * dt;
        if (dw > lim || dw < -lim) {
          const ex = (dw - (dw > 0 ? lim : -lim)) * C.inertia[1];
          A.x -= nAvg.x * ex; A.y -= nAvg.y * ex; A.z -= nAvg.z * ex;
        }
      }

      // 4. Drag (all directions), at the CoM.
      const sp = Math.hypot(v.x, v.y, v.z);
      const dragJ = C.dragCoef * dragScale * m * sp * dt;
      L.x -= v.x * dragJ; L.y -= v.y * dragJ; L.z -= v.z * dragJ;

      if (bounceJ) { L.x += bounceJ.x; L.y += bounceJ.y; L.z += bounceJ.z; }

      // Self-righting: resting on the roof or a side for long enough, the
      // accelerator starts a hop plus a roll back onto the wheels (see recover()).
      if (this.recovering > 0) {
        this.recover(dt, A, contacts);
      } else if (C.selfRighting && flippedFor >= C.flippedTime + C.recoverDelay && throttle > 0.5 &&
        Math.hypot(v.x, v.y, v.z) < C.flippedSpeed && Math.hypot(w.x, w.y, w.z) < 1) { // still at rest now, too
        this.recovering = C.recoverTime;
        L.y += m * C.recoverHop;
        this.recover(dt, A, 0);
      } else if (contacts === 0 && !resting && this.aligning <= 0) {
        // Air control about the body's own axes, only with no wheel down:
        // steer = yaw (with the handbrake held: roll), throttle / brake = pitch.
        // With no input on an axis its spin is damped gently, so the car is
        // easy to hold level; the damping is capped so it barely touches a
        // hard tumble.
        const steer = clamp(input.steer || 0, -1, 1);
        const rollMode = handbrake;
        // yaw: about the up axis, + = left; steer left (-1) yaws left
        airAxis(A, u, dot(w, u), rollMode ? 0 : -steer, C.airYawAccel, C.inertia[1], dt);
        // pitch: + = nose up = about the car's right axis (-l); throttle lifts the nose
        airAxis(A, { x: -l.x, y: -l.y, z: -l.z }, -dot(w, l), (this.kickLatch || this.launchLatch ? 0 : throttle) - brakeIn, C.airPitchAccel, C.inertia[0], dt);
        // roll: + = about the forward axis = right side down; steer right (+1) rolls right
        airAxis(A, f, dot(w, f), rollMode ? steer : 0, C.airRollAccel, C.inertia[2], dt);
      }

      body.applyImpulse(L, true);
      body.applyTorqueImpulse(A, true);
      if (this.aligning > 0) this.align(dt); // after a launch, in the air: sets the spin directly

      this.wheelsOnGround = contacts;
      this.throttle = reportThrottle;
      this.brake = brake;
      this.slip = contacts ? clamp(slipSum / contacts, 0, 1) : 0;
    },

    /**
     * Fire a launch pad: the linear velocity becomes the pad's launch velocity
     * (world axes), the spin is cleared, the wheels are out of contact for
     * launchFreeTime, and (launchAlign) the body starts turning to face the
     * launch's horizontal direction, upright and level. f = the body's
     * forward axis now; throttle = the accelerator now (launchHoldsPitch).
     */
    launch(surface, f, throttle) {
      const lv = surface.launch;
      body.setLinvel({ x: lv.x, y: lv.y, z: lv.z }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      this.launched = true;
      this.launches++;
      this.launchFree = C.launchFreeTime;
      this.launchLatch = C.launchHoldsPitch && throttle > 0;
      this.anchor = null;
      this.recovering = 0;
      if (C.launchAlign) {
        // heading: the launch's horizontal direction; straight up: keep the car's own heading
        const yaw = Math.hypot(lv.x, lv.z) > 0.5 ? Math.atan2(lv.x, lv.z) : Math.atan2(f.x, f.z);
        this.alignTo = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
        this.aligning = C.launchAlignTime;
      }
    },

    /**
     * One tick of the post-launch alignment: set the spin to turn the body
     * toward alignTo by the shortest way, at launchAlignGain x the angle left
     * (at most launchAlignMaxRate). Ends, with the spin cleared, when within
     * launchAlignDone or after launchAlignTime.
     */
    align(dt) {
      const q = body.rotation();
      const a = this.alignTo;
      // e = a * conj(q): the rotation still to make, in world axes
      let ex = -a.w * q.x + a.x * q.w - a.y * q.z + a.z * q.y;
      let ey = -a.w * q.y + a.y * q.w - a.z * q.x + a.x * q.z;
      let ez = -a.w * q.z + a.z * q.w - a.x * q.y + a.y * q.x;
      let ew = a.w * q.w + a.x * q.x + a.y * q.y + a.z * q.z;
      if (ew < 0) { ex = -ex; ey = -ey; ez = -ez; ew = -ew; }
      const s = Math.hypot(ex, ey, ez);
      const angle = 2 * Math.atan2(s, ew);
      this.aligning = Math.max(0, this.aligning - dt);
      if (angle < C.launchAlignDone || this.aligning === 0 || s < 1e-12) {
        this.aligning = 0;
        body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        return;
      }
      const rate = Math.min(C.launchAlignMaxRate, angle * C.launchAlignGain) / s;
      body.setAngvel({ x: ex * rate, y: ey * rate, z: ez * rate }, true);
    },

    /**
     * One tick of self-righting: steer the body's horizontal spin toward a
     * rate that turns its up axis back to world up by the shortest way (about
     * the horizontal axis up x Y; straight onto the roof: a barrel roll about
     * the forward axis). The rate eases off as the car comes level, so it does
     * not overshoot. Spin about world up is left alone. Ends once the car is on
     * three or more wheels and nearly level, or after recoverTime.
     * Adds the angular impulse to A.
     */
    recover(dt, A, contacts) {
      const q = body.rotation();
      const w = body.angvel();
      const u = qRotate(q, 0, 1, 0);
      // u x Y = (-u.z, 0, u.x): rotating about it by the angle between them takes u to Y
      let ax = -u.z, az = u.x;
      let s = Math.hypot(ax, az);
      const angle = Math.atan2(s, u.y);
      if (s < 0.05) {
        const f = qRotate(q, 0, 0, 1);
        ax = f.x; az = f.z;
        s = Math.hypot(ax, az) || 1;
      }
      ax /= s; az /= s;
      const rate = Math.min(C.recoverMaxRate, angle * C.recoverGain);
      let dx = ax * rate - w.x, dz = az * rate - w.z;
      const dl = Math.hypot(dx, dz);
      const cap = C.recoverMaxAccel * dt;
      if (dl > cap) { dx *= cap / dl; dz *= cap / dl; }
      // angular impulse = I_world * dw, with the principal inertia in the body frame
      const db = qRotateInv(q, { x: dx, y: 0, z: dz });
      const J = qRotate(q, db.x * C.inertia[0], db.y * C.inertia[1], db.z * C.inertia[2]);
      A.x += J.x; A.y += J.y; A.z += J.z;
      this.recovering = Math.max(0, this.recovering - dt);
      if (contacts >= 3 && angle < C.recoverDoneAngle) this.recovering = 0;
    },
  };
  return ctl;
}

/**
 * Air control about one body axis (unit vector `axis`, current spin `rate`
 * about it): a command in -1..1 accelerates the spin up to airMaxRate; with no
 * command, the spin is damped by airSpinDamping (capped at airDampMaxAccel).
 * Adds the angular impulse to A.
 */
function airAxis(A, axis, rate, cmd, accel, inertia, dt) {
  let dw;
  if (cmd !== 0) {
    if (Math.sign(rate) === Math.sign(cmd) && Math.abs(rate) >= C.airMaxRate) return;
    dw = cmd * accel * dt;
  } else {
    // damping only for slow spins: full up to airDampFullRate, fading out by airDampZeroRate
    const r = Math.abs(rate);
    if (r >= C.airDampZeroRate) return;
    const fade = r <= C.airDampFullRate ? 1 : (C.airDampZeroRate - r) / (C.airDampZeroRate - C.airDampFullRate);
    const cap = C.airDampMaxAccel * dt;
    dw = clamp(-rate * Math.min(1, C.airSpinDamping * dt), -cap, cap) * fade;
  }
  const tq = dw * inertia;
  A.x += axis.x * tq; A.y += axis.y * tq; A.z += axis.z * tq;
}
