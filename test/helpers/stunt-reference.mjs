// Scripted driving for stunt mode: turns a readable list of segments into
// per-tick inputs by driving a real session, so segments can react to the car.
// Produces the playground's reference run (test/fixtures/stunt-playground-reference.json).
//
// Regenerate the fixture (after an intended physics change and a bump of
// STUNT_SIM_VERSION in src/stunt/constants.js, or after the playground route changes):
//   node test/helpers/stunt-reference.mjs --write
// Print the reference and the fast script's times without writing:
//   node test/helpers/stunt-reference.mjs
//
// Segments (one is active at a time, in order):
//   { wait: 'go' }                         no input until the timed run's GO
//   { hold: seconds, input }               a constant input for a duration
//   { toward: [x, z], within, speed }      steer toward a point on the ground and hold
//                                          about `speed` m/s (full throttle below it,
//                                          coast above it, brake well above it) until
//                                          the car is within `within` m of it (plan view)
//   ... toward + { until: (car) => bool }  ... or until the predicate holds instead
//   { turn: steer, speed, toYaw }          fixed steer (-1 = full left) at about `speed`
//                                          until the heading is within 0.05 rad of toYaw
//   `speed` may be a function (car) => m/s; `toward` may be a function
//   (car) => [x, z], e.g. a point ahead on a line to follow it.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createStuntWorld } from '../../src/stunt/world.js';
import { loadPhysics, createStuntSession } from '../../src/stunt/session.js';
import { WORLDS } from '../../src/stunt/worlds/index.js';
import { TICK_HZ } from '../../src/sim/constants.js';

export const FIXTURE_URL = new URL('../fixtures/stunt-playground-reference.json', import.meta.url);

const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Steering gain: steer = -gain * heading error (rad); steer -1 turns left = toward +yaw. */
const STEER_GAIN = 2.5;

/** The input for a `toward` segment this tick. */
const targetOf = (seg, car) => (typeof seg.toward === 'function' ? seg.toward(car) : seg.toward);

/**
 * `follow` segments: a polyline of [x, z, speed] points, followed by steering
 * toward a point `lookahead` metres ahead of the car's projection on it. The
 * projection only moves forward along the line (it may cross itself in plan
 * view, as a spiral ramp does). The target speed is the lowest point speed
 * within `brakeLook` metres ahead. Per-segment progress lives in this map.
 */
const followProgress = new WeakMap();

function followStep(seg, car) {
  const pts = seg.follow;
  let st = followProgress.get(seg);
  if (!st) { st = { i: 0, t: 0, done: false }; followProgress.set(seg, st); }
  const proj = (i) => {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az;
    const l2 = dx * dx + dz * dz || 1;
    return ((car.pos.x - ax) * dx + (car.pos.z - az) * dz) / l2;
  };
  let t = proj(st.i);
  while (t > 1 && st.i < pts.length - 2) { st.i++; t = proj(st.i); }
  st.t = t;
  if (st.i === pts.length - 2 && t >= 1) st.done = true;
  // walk `lookahead` metres along the line from the projection
  const segLen = (i) => Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  let i = st.i, along = Math.max(0, Math.min(1, t)) * segLen(i), left = seg.lookahead ?? 6;
  while (i < pts.length - 2 && along + left > segLen(i)) { left -= segLen(i) - along; along = 0; i++; }
  const L = segLen(i) || 1;
  const f = Math.min(1, (along + left) / L);
  let target = [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
  if (st.i === pts.length - 2 && t >= 1) {
    // past the end: carry on along the last direction
    const [ax, az] = pts[pts.length - 2], [bx, bz] = pts[pts.length - 1];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    target = [car.pos.x + ((bx - ax) / l) * 10, car.pos.z + ((bz - az) / l) * 10];
  }
  // speed: the lowest within brakeLook metres ahead (the next point always counts)
  let v = pts[st.i + 1][2] ?? 60;
  let dist = (1 - Math.max(0, Math.min(1, t))) * segLen(st.i);
  for (let j = st.i + 2; j < pts.length && dist < (seg.brakeLook ?? 20); j++) {
    v = Math.min(v, pts[j][2] ?? 60);
    dist += segLen(j - 1);
  }
  return { target, speed: v, done: st.done };
}

function driveInput(seg, car) {
  let steer;
  if (seg.follow) {
    const { target, speed } = followStep(seg, car);
    seg = { ...seg, toward: target, speed };
  }
  if (seg.turn !== undefined) {
    steer = seg.turn;
  } else {
    const [tx, tz] = targetOf(seg, car);
    const want = Math.atan2(tx - car.pos.x, tz - car.pos.z);
    const err = wrap(want - car.yaw);
    steer = clamp(-err * (seg.gain ?? STEER_GAIN), -1, 1);
  }
  const v = typeof seg.speed === 'function' ? seg.speed(car) : seg.speed ?? 60;
  const s = car.speed;
  const airborne = car.wheelsOnGround === 0;
  return {
    throttle: !airborne && s < v ? 1 : 0,
    brake: !airborne && s > v + (seg.slack ?? 3) ? 1 : 0,
    steer: airborne ? 0 : steer,
    handbrake: false,
  };
}

function segmentDone(seg, s, ticksIn) {
  if (seg.wait === 'go') return s.phase !== 'countdown';
  if (seg.hold !== undefined) return ticksIn >= Math.round(seg.hold * TICK_HZ);
  if (seg.until) return seg.until(s.car);
  if (seg.follow) return followStep(seg, s.car).done;
  if (seg.turn !== undefined) return Math.abs(wrap(s.car.yaw - seg.toYaw)) < 0.05;
  if (seg.toward) {
    const [tx, tz] = targetOf(seg, s.car);
    return Math.hypot(tx - s.car.pos.x, tz - s.car.pos.z) <= (seg.within ?? 5);
  }
  throw new Error(`unknown segment ${JSON.stringify(seg)}`);
}

/**
 * Drive `script` in session `s` until the script runs out, the timed run
 * finishes (plus `afterFinish` seconds of idle input), or `maxSeconds`.
 * Returns { run, ticks, trace } where run = s.exportRun().
 */
export function driveScript(s, script, { maxSeconds = 120, afterFinish = 1, trace = false } = {}) {
  for (const seg of script) followProgress.delete(seg); // a script may be driven again
  let idx = 0;
  let ticksIn = 0;
  let finishedAt = -1;
  const path = [];
  const maxTicks = Math.round(maxSeconds * TICK_HZ);
  let tick = 0;
  for (; tick < maxTicks; tick++) {
    if (s.phase === 'finished') {
      if (finishedAt < 0) finishedAt = tick;
      if (tick - finishedAt >= Math.round(afterFinish * TICK_HZ)) break;
      s.step(NONE);
      continue;
    }
    while (idx < script.length && segmentDone(script[idx], s, ticksIn)) { idx++; ticksIn = 0; }
    if (idx >= script.length) break;
    const seg = script[idx];
    const inp = seg.wait ? NONE : seg.hold !== undefined ? { ...NONE, ...seg.input } : driveInput(seg, s.car);
    s.step(inp);
    ticksIn++;
    if (trace && tick % 60 === 0 && s.phase !== 'countdown') {
      const c = s.car;
      path.push(`t=${s.time.toFixed(2)} seg=${idx} pos=(${c.pos.x.toFixed(1)}, ${c.pos.y.toFixed(1)}, ${c.pos.z.toFixed(1)}) yaw=${c.yaw.toFixed(2)} v=${c.speed.toFixed(1)} w=${c.wheelsOnGround}`);
    }
    if (trace) for (const e of s.drainEvents()) if (e.type === 'impact') path.push(`  impact ${e.speed.toFixed(1)} at t=${s.time.toFixed(2)}`);
  }
  return { run: s.exportRun(), ticks: tick, trace: path };
}

// ── the playground route ──
// spawn (0, 0) facing +z -> over the kicker (z = 30) -> tight left U-turn ->
// straight back south at x = 15.5, between the pillar row / pink pads (east)
// and the small quarter-pipe (west) -> right at the far end (z ~ -112) ->
// east along the foot of the staircase -> left onto it and up the three ramps
// to the finish on the 15 m platform.

/** Line following: a point `ahead` metres along the line x = lineX (negative `ahead` = toward -z). */
const alongX = (lineX, ahead) => (car) => [lineX, car.pos.z + ahead];
/** ... along the line z = lineZ (positive `ahead` = toward +x). */
const alongZ = (lineZ, ahead) => (car) => [car.pos.x + ahead, lineZ];

/**
 * The route, with target speeds (m/s) per part: `kicker` over the kicker,
 * `turn` in the U-turn behind it, `straight` on the long run south, `corner`
 * round the two corners at the far end, `climb` up the first two ramps and
 * `top` up the last one. `slack`: how far over the target speed before braking.
 */
export function playgroundScript({ kicker, turn, straight, corner, climb, top, slack = 3 }) {
  // braking distance from the straight to the corner speed, at about 11 m/s^2
  const brakeDist = Math.max(0, straight ** 2 - corner ** 2) / 22;
  return [
    { wait: 'go' },
    // over the kicker
    { toward: [0, 40], within: 4, speed: kicker },
    // land and slow down for the turn
    { toward: [0, 200], speed: turn, slack: 0, until: (c) => c.pos.z > 44 && c.wheelsOnGround > 0 && c.speed < turn + 1 },
    // tight left U-turn behind it
    { turn: -1, speed: turn, toYaw: 2.8, slack },
    // the long run south, braking in time for the corner
    { toward: alongX(15.5, -15), speed: straight, until: (c) => c.pos.z < -100 + brakeDist },
    { toward: alongX(15.5, -15), speed: corner, slack: 0, until: (c) => c.pos.z < -100 },
    // right, then east along the foot of the staircase
    { toward: alongZ(-112, 15), speed: corner, until: (c) => c.pos.x > 40 },
    // left onto the staircase and up the three ramps, slower on the last so the car stays on the platform
    { toward: alongX(55, 15), speed: (c) => (c.pos.y > 10 ? top : climb), until: () => false },
  ];
}

/** Careful reference: moderate speeds everywhere. */
export const REFERENCE_SCRIPT = playgroundScript({ kicker: 16, turn: 9, straight: 20, corner: 10, climb: 14, top: 9 });

/** A quicker line on the same route. */
export const FAST_SCRIPT = playgroundScript({ kicker: 22, turn: 10, straight: 40, corner: 16, climb: 24, top: 20, slack: 1 });

export const playgroundDef = () => WORLDS.find((d) => d.id === 'playground');

/** Drive a script on the playground's timed run in a fresh session. */
export async function drivePlayground(script, opts) {
  await loadPhysics();
  const s = createStuntSession(createStuntWorld(playgroundDef()), { timed: true });
  try {
    return driveScript(s, script, opts);
  } finally {
    s.dispose();
  }
}

/** The playground reference run, as a StuntRun. */
export async function referenceRun() {
  return (await drivePlayground(REFERENCE_SCRIPT)).run;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const trace = process.argv.includes('--trace');
  for (const [name, script] of [['reference', REFERENCE_SCRIPT], ['fast', FAST_SCRIPT]]) {
    const r = await drivePlayground(script, { trace });
    if (trace) console.log(r.trace.join('\n'));
    console.log(`${name}: ${r.run.time === null ? 'did not finish' : `${r.run.time} s`} (${r.ticks} ticks, ${r.run.inputs.length / 5} input entries)`);
    if (name === 'reference' && process.argv.includes('--write')) {
      if (r.run.time === null) throw new Error('the reference script did not finish; not writing the fixture');
      mkdirSync(new URL('.', FIXTURE_URL), { recursive: true });
      writeFileSync(FIXTURE_URL, JSON.stringify(r.run) + '\n');
      console.log(`wrote ${fileURLToPath(FIXTURE_URL)}`);
    }
  }
}
