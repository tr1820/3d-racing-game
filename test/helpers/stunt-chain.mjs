// Chain reaction (src/stunt/worlds/chain-reaction.js, an imported layout, plus
// our three launch pads, src/stunt/worlds/chain-reaction-pads.js): the route
// from the start to the finish, stage by stage, scripted attempts at each stage
// with our car (driven with the path follower of ./stunt-reference.mjs), the
// checks of each launch pad over every kind of arrival, and the reference run
// (test/fixtures/stunt-chain-reference.json).
//
// Print every stage's result with the standard car, the layout's stages without
// the pads, the pads' flights and the reference and fast runs' times:
//   node test/helpers/stunt-chain.mjs
// Regenerate the reference run fixture (after an intended physics change and a
// bump of STUNT_SIM_VERSION, or after the world changes and its version is bumped;
// then set the medals in src/stunt/worlds/chain-reaction-world.js from its time):
//   node test/helpers/stunt-chain.mjs --write
// Also run the randomised launch searches on the layout without the pads (slow):
//   node test/helpers/stunt-chain.mjs --search
//
// THE ROUTE (world axes; the start faces -z, so +x is on the driver's right):
//   1. Start road and twist. From the start (0, 200.21, 398.65) straight down a
//      13 m road with low barriers, 360 m to z = 30, then a 60 m transition
//      that rolls the road 26 degrees (left edge high: a right-hand bank) and
//      a 20 m banked straight to z = -50. A 5 m wide plank (x 0..5, top
//      200.98 m, z -70..-50) continues past the end on the low side; its end
//      face stands 0.8 to 3 m proud of the bank. Nothing else continues.
//   2. Bank exit to the first deck: a 60 x 60 m deck at 220.2 m (x 80..140,
//      z -80..-20), 80 m east of the bank end and 20 m higher. No ramp leads
//      there: the original relies on the plank throwing the car up and right.
//      OUR PAD 1 lies across the bank at z -44..-34 and throws the car there.
//   3. East along the decks: from that deck a 20 m wide strip of thin planes
//      at 220.2 m runs east to x = 330 (z -60..-40); a 2 m beam 5 m tall
//      stands on its centre line from x = 310 to 350 (a wall, or a kicker).
//   4. Strip end to the east deck: a 100 x 60 m deck at 220.2 m (x 360..460,
//      z -30..30) lies 30 m beyond the strip's end and 10 m to its left (north),
//      level with it: a flat gap with no lip. OUR PAD 2 lies across the strip
//      at x 280..288 and throws the car over the beam's line and the gap.
//   5. North road: from that deck a 13 m road at 220.2 m runs north
//      (x 383..397) from z = 30 to 190, onto a 20 m deck (x 380..400, z
//      190..250). A 5 m tall beam stands on the road's centre line just past its
//      end (x 389..391, z 210..230); a 25 m wall of beams (x 399..401, z
//      210..230) rises at the deck's east edge.
//   6. Up to the finish platform: the finish decks are at 230.2 m (x 400..480,
//      z 200..240), 10 m above the end of the road. Nothing climbs there.
//      OUR PAD 3 lies across the road at z 170..176 and throws the car onto it.
//   7. Through the gate: east across the 230 m platform; the finish box spans
//      it at x = 430.
// Scaffolding rather than driving surface: the 3,537 pillar segments (dashed
// columns under the decks and in the towers), the stacks of full blocks and
// beams forming eleven towers around the route (x -70..520), the beam arches
// over both roads (y 240 and 260), the lettering built from short capped
// pillars above them (z 345, x 245 and z 115) and the 60 m lattice of crossed
// beams beside the finish (x 370..375).
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createStuntWorld, rotateByQuat, quatFromEulerYXZ } from '../../src/stunt/world.js';
import { loadPhysics, createStuntSession } from '../../src/stunt/session.js';
import { WORLDS } from '../../src/stunt/worlds/index.js';
import layout from '../../src/stunt/worlds/chain-reaction.js';
import PADS from '../../src/stunt/worlds/chain-reaction-pads.js';
import { TICK_HZ } from '../../src/sim/constants.js';
import { driveScript } from './stunt-reference.mjs';

export const CHAIN_FIXTURE_URL = new URL('../fixtures/stunt-chain-reference.json', import.meta.url);

/** The world as listed in WORLDS: the generated layout plus our three pads. */
export const chainDef = () => WORLDS.find((d) => d.id === 'chain-reaction');
/** The generated layout alone (src/stunt/worlds/chain-reaction.js), without our pads. */
export const layoutDef = () => layout;
export { PADS };

/** Key surfaces of the layout (from the source data), metres. */
export const LAYOUT = {
  startDeckTop: 200.21,
  bankEndZ: -50,
  plank: { x0: 0, x1: 5, top: 200.98, z0: -70, z1: -50 },
  deckA: { x0: 80, x1: 140, z0: -80, z1: -20, top: 220.21 },
  /** The 20 m plane joining the first deck to the strip. */
  link: { x0: 140, x1: 160, z0: -65, z1: -45, top: 220.21 },
  strip: { x0: 160, x1: 330, z0: -60, z1: -40, top: 220.21 },
  stripBeam: { x0: 310, x1: 350, z0: -50.98, z1: -49.02, top: 225 },
  field: { x0: 360, x1: 460, z0: -30, z1: 30, top: 220.21 },
  northRoad: { x0: 383.43, x1: 396.57, z0: 30, z1: 190, top: 220.21 },
  endDeck: { x0: 380, x1: 400, z0: 190, z1: 250, top: 220.21 },
  finishDecks: { x0: 400, x1: 480, z0: 200, z1: 240, top: 230.21 },
};

/** The three pads' launch velocities in WORLD axes, m/s (as documented in chain-reaction-pads.js). */
export const PAD_LAUNCH = [[25.5, 26, -4], [27, 19.5, 10.5], [9.18, 21, 13.11]];

const E = Math.PI / 2;
const S = Math.PI;
/** On a deck: within its plan area, at its height, on three or more wheels. */
const on = (d, slack = 0.6) => (c) => c.pos.x > d.x0 && c.pos.x < d.x1 && c.pos.z > d.z0 && c.pos.z < d.z1
  && Math.abs(c.pos.y - d.top) < slack && c.wheelsOnGround >= 3;
const fell = (y) => (c) => c.pos.y < y;

/** The 20 degree line from the strip's south edge to its north-east corner, toward the east deck: the only line that clears both the beam and the gap (no pads). */
export const GAP_LINE = { from: [279, -58.8], to: [330, -40.3] };
const gapYaw = Math.atan2(GAP_LINE.to[0] - GAP_LINE.from[0], GAP_LINE.to[1] - GAP_LINE.from[1]);

/**
 * The stages of the world with the pads. Each: { name, spawn (null = the
 * world's), script, reached(car), expect: 'completes' | 'fails' with the
 * standard car, launches (pads fired on the way), why }. A stage that starts
 * mid-route starts at rest on the surface where it begins.
 */
export function stages() {
  const L = LAYOUT;
  return [
    {
      name: '1. start road and twist onto the bank',
      spawn: null,
      // the left (high) half of the road; ends where the bank begins, before pad 1
      script: [{ follow: [[0, 398, 60], [-2.5, 300, 60], [-2.5, -44, 60]], lookahead: 20, slack: 2, until: (c) => c.pos.z < -31 }],
      reached: (c) => c.pos.z < -31 && c.pos.z > -34 && c.pos.y > 200 && c.wheelsOnGround >= 3 && !c.flipped,
      expect: 'completes',
      launches: 0,
    },
    {
      name: '2a. bank exit to the first 220 m deck: straight at the plank, over pad 1',
      spawn: null,
      script: [{ follow: [[0, 398, 60], [0.5, -80, 60]], lookahead: 20, slack: 2, until: (c) => on(L.deckA)(c) || fell(190)(c) || (c.pos.z < -40 && Math.abs(c.speed) < 0.2) }],
      reached: on(L.deckA),
      settle: 3,
      expect: 'completes',
      launches: 1,
      why: 'pad 1 fires 16 m before the plank\'s end face and throws the car east onto the deck',
    },
    {
      name: '2b. bank exit to the first 220 m deck: high side, over pad 1',
      spawn: null,
      script: [{ follow: [[0, 398, 60], [-2.5, 300, 60], [-2.5, -80, 60]], lookahead: 20, slack: 2, until: (c) => on(L.deckA)(c) || fell(190)(c) }],
      reached: on(L.deckA),
      settle: 3,
      expect: 'completes',
      launches: 1,
    },
    {
      name: '3. across the 220 m decks and along the strip to pad 2',
      spawn: { x: 100, y: L.deckA.top, z: -50, yaw: E },
      script: [{ follow: [[100, -50, 45], [150, -53, 45], [270, -50, 45]], lookahead: 12, slack: 2, until: (c) => c.pos.x > 274 }],
      reached: on({ ...L.strip, x0: 270, x1: 279 }),
      expect: 'completes',
      launches: 0,
    },
    {
      name: '4. strip to the east deck over pad 2 (the 30 m level gap and the beam)',
      spawn: { x: 250, y: L.strip.top, z: -50, yaw: E },
      script: [{ follow: [[250, -50, 40], [300, -50, 40]], lookahead: 15, slack: 2, until: (c) => on(L.field)(c) || fell(215)(c) }],
      reached: on(L.field),
      settle: 3, // then brake: a landing only counts if the car stays on the deck
      expect: 'completes',
      launches: 1,
      why: 'pad 2 throws the car high over the beam\'s line and the gap; it lands 18 m inside the deck at 25 m/s',
    },
    {
      name: '5. north road to pad 3',
      spawn: { x: 390, y: L.field.top, z: -20, yaw: 0 },
      script: [{ follow: [[390, -20, 40], [390, 160, 40]], lookahead: 12, slack: 2, until: (c) => c.pos.z > 166 }],
      reached: on({ ...L.northRoad, z0: 160, z1: 169 }),
      expect: 'completes',
      launches: 0,
    },
    {
      name: '6. up to the 230 m finish platform over pad 3',
      spawn: { x: 390, y: L.field.top, z: -20, yaw: 0 },
      // full speed up the road's centre line, at the beam
      script: [{ follow: [[390, -20, 60], [390, 260, 60]], lookahead: 15, slack: 2, until: (c) => on(L.finishDecks)(c) || fell(215)(c) || (c.pos.z > 190 && Math.abs(c.speed) < 0.5) }],
      reached: on(L.finishDecks),
      settle: 3,
      expect: 'completes',
      launches: 1,
      why: 'pad 3 fires 34 m before the beam and throws the car north-east past the platform\'s corner posts onto its west half',
    },
    {
      name: '7. across the finish platform through the gate',
      spawn: { x: 405, y: L.finishDecks.top, z: 220, yaw: E },
      timed: true,
      script: [{ wait: 'go' }, { follow: [[405, 215, 30], [470, 215, 30]], lookahead: 10, slack: 2 }],
      reached: (c, s) => s.phase === 'finished',
      expect: 'completes',
      launches: 0,
    },
  ];
}

/**
 * The layout WITHOUT our pads (the generated file alone): the stages that
 * crossed the three links, as found by the import. Each fails.
 */
export function layoutStages() {
  const L = LAYOUT;
  return [
    {
      name: '2a. bank exit to the first deck: straight at the plank',
      spawn: null,
      script: [{ follow: [[0, 398, 60], [0.5, -80, 60]], lookahead: 20, slack: 2, until: (c) => on(L.deckA)(c) || fell(190)(c) || (c.pos.z < -40 && Math.abs(c.speed) < 0.2) }],
      reached: on(L.deckA),
      expect: 'fails',
      why: 'the car hits the plank\'s end face at about 50 m/s and stops dead; no part of the layout throws it 20 m up',
    },
    {
      name: '2b. bank exit to the first deck: past the plank, off the end',
      spawn: null,
      script: [{ follow: [[0, 398, 60], [-2.5, 300, 60], [-2.5, -80, 60]], lookahead: 20, slack: 2, until: (c) => on(L.deckA)(c) || fell(190)(c) }],
      reached: on(L.deckA),
      expect: 'fails',
      why: 'nothing continues past the bank: the car flies off level at about 50 m/s and falls to the plain',
    },
    {
      name: '4. strip end to the east deck (30 m level gap)',
      spawn: { x: GAP_LINE.from[0], y: L.strip.top, z: GAP_LINE.from[1], yaw: gapYaw },
      script: [{ follow: [[...GAP_LINE.from, 300], [...GAP_LINE.to, 300], [400, -14.9, 300]], lookahead: 15, slack: 2, until: (c) => on(L.field)(c) || fell(215)(c) }],
      reached: on(L.field),
      settle: 3,
      expect: 'fails',
      why: 'the far deck is level with the strip and has no lip; at 27 m/s (standing start, 52 m run-up on the only line that clears the beam) or even 55 m/s the car drops 2 to 5 m over 32 m and passes under its edge; clearing it needs about 130 m/s',
    },
    {
      name: '6. up to the 230 m finish platform',
      spawn: { x: 390, y: L.field.top, z: -20, yaw: 0 },
      script: [{ follow: [[390, -20, 60], [390, 260, 60]], lookahead: 15, slack: 2, until: (c) => on(L.finishDecks)(c) || fell(215)(c) || (c.pos.z > 190 && Math.abs(c.speed) < 0.5) }],
      reached: on(L.finishDecks),
      expect: 'fails',
      why: 'the platform is 10 m above the road\'s end with no ramp; the 5 m beam on the centre line is a wall with no lip, so the car hits it square and stops',
    },
  ];
}

/**
 * Drive one stage in a fresh session (opts.tuning for a tuned car; opts.def
 * for another world def, default chainDef()). Returns { reached, arrived,
 * car, time, phase, run, ticks, launches }: arrived = the stage's goal held
 * when the script ended; reached = it still holds after the stage's settle
 * time of braking (the same when there is none).
 */
export async function driveStage(stage, { tuning, maxSeconds = 60, def: base = chainDef() } = {}) {
  await loadPhysics();
  const def = stage.spawn ? { ...base, spawn: stage.spawn } : base;
  const s = createStuntSession(createStuntWorld(def), { timed: !!stage.timed, tuning });
  try {
    const r = driveScript(s, stage.script, { maxSeconds });
    const arrived = !!stage.reached({ ...s.car }, s);
    // stage.settle: brake for that long first, so an arrival only counts if the car stays there
    for (let i = 0; i < Math.round((stage.settle ?? 0) * TICK_HZ); i++) s.step({ throttle: 0, brake: 1, steer: 0, handbrake: false });
    const car = { ...s.car };
    return { reached: !!stage.reached(car, s), arrived, car, time: s.time, phase: s.phase, run: r.run, ticks: r.ticks, launches: s._physics.controller.launches };
  } finally {
    s.dispose();
  }
}

/**
 * Stage 4 of the layout without pads with a car tuned to power 25, top speed 5:
 * from a standing start on GAP_LINE it reaches about 136 m/s at the strip's
 * end and clears the gap, but it lands at that speed and leaves the 100 m deck
 * before it can brake or turn onto the north road. (Power 20 / top speed 5
 * and power 25 / top speed 4, at 124 and 130 m/s, also get across but bounce
 * off the far side.)
 */
export const GAP_TUNING = Object.freeze({ power: 25, topSpeed: 5 });

// ── the launch pads over every kind of arrival ──

const NONE = Object.freeze({ throttle: 0, brake: 0, steer: 0, handbrake: false });
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];

/** Where the car may end up after a link: the next stage's surface (for link 1 also the plane and strip that continue east from the first deck). */
const anyOf = (...decks) => (c) => decks.some((d) => on(d)(c));

/** A point on a pad's top (lift metres above it, along its up axis): local (x, z) offsets from its centre, in world axes. */
function padPoint(pad, lx, lz, lift = 0) {
  const o = rotateByQuat(pad.quat ?? [0, 0, 0, 1], [lx, pad.size[1] / 2 + lift, lz]);
  return [pad.pos[0] + o[0], pad.pos[1] + o[1], pad.pos[2] + o[2]];
}

/** Centre of a car whose front wheels are 2 m short of the pad's near edge. */
const BEFORE = 1.3 + 2;

/**
 * The three links, for launchCase. Each: { name, pad (its BlockDef), yaw (the
 * route's heading across it), tilt (the surface's rotation, a quaternion),
 * lanes (the car's centre across the route, m from the pad's middle; 1 m
 * clear of the barriers where there are some), place(lane): the car's
 * position on the surface 2 m before the pad, point(a, b): a point on the
 * pad's top, a = -1..1 across the route, b = -1 (near edge) .. 1 (far edge),
 * target(car): on the next stage's surface }.
 */
export function links() {
  const L = LAYOUT;
  const [p1, p2, p3] = PADS;
  const across = 4.5; // drops: the car's centre at most this far from the middle of a road pad (1 m clear of the barriers)
  return [
    {
      name: 'link 1: bank to the first deck', pad: p1, yaw: S, tilt: p1.quat, lanes: [-5, -2.5, 0, 2.5, 5],
      // the route runs toward local -z; the car stands on the bank, a pad's thickness below the pad's top
      place: (lane) => padPoint(p1, lane, p1.size[2] / 2 + BEFORE, -p1.size[1]),
      point: (a, b) => padPoint(p1, a * across, -b * (p1.size[2] / 2 - 0.5), 1),
      target: anyOf(L.deckA, L.link, L.strip),
    },
    {
      name: 'link 2: strip to the east deck', pad: p2, yaw: E, tilt: [0, 0, 0, 1], lanes: [-8.5, -4, 0, 4, 8.5],
      place: (lane) => [p2.pos[0] - p2.size[0] / 2 - BEFORE, L.strip.top + 0.02, p2.pos[2] + lane],
      point: (a, b) => padPoint(p2, b * (p2.size[0] / 2 - 0.5), a * (p2.size[2] / 2 - 0.5), 1),
      target: on(L.field),
    },
    {
      name: 'link 3: north road to the finish platform', pad: p3, yaw: 0, tilt: [0, 0, 0, 1], lanes: [-5, -2.5, 0, 2.5, 5],
      place: (lane) => padPoint(p3, lane, -p3.size[2] / 2 - BEFORE, -p3.size[1]),
      point: (a, b) => padPoint(p3, a * across, b * (p3.size[2] / 2 - 0.5), 1),
      target: on(L.finishDecks),
    },
  ];
}

/** Clumsy air control: the accelerator held from the approach through the flight, a 0.15 s tap of full steer (right: +1, left: -1) 0.6 s into it and a 0.15 s tap of the brake at 1.5 s. */
export const clumsy = (dir) => (t) => ({ throttle: 1, brake: t > 1.5 && t < 1.65 ? 1 : 0, steer: t > 0.6 && t < 0.75 ? dir : 0, handbrake: false });
export const CLUMSY = { right: clumsy(1), left: clumsy(-1) };

/** After touching down: keep the nose along the travel (steer), brake while it is, stop. */
export function settleInput(c) {
  if (c.wheelsOnGround === 0) return NONE;
  if (Math.hypot(c.vel.x, c.vel.z) < 0.5) return NONE;
  if (c.speed < 0) return { ...NONE, throttle: 1 };
  let err = Math.atan2(c.vel.x, c.vel.z) - c.yaw;
  err = Math.atan2(Math.sin(err), Math.cos(err));
  return { throttle: 0, brake: Math.abs(err) < 0.25 ? 1 : 0, steer: Math.max(-1, Math.min(1, -err * 2.5)), handbrake: false };
}

/**
 * One arrival at a link's pad, in session `s` on chainDef() (respawned, then
 * the car placed): driving on at `speed` in lane `lane` (heading off the
 * route by `yawOff`), or `drop`ped from 1 m onto pad point [a, b] (see
 * links()). In the air: no input, or `air` (a function of the seconds since
 * the launch, e.g. CLUMSY.left; then the accelerator is also held on the
 * approach). After touching down the car is brought to a stop (settleInput).
 * Returns { ok, launch, landing, apex, launches, car }: ok = fired once,
 * landed, and on its wheels on the link's target surface 4 s after touching down.
 */
export function launchCase(s, link, { lane = 0, speed = 30, yawOff = 0, drop = null, air = null } = {}) {
  s.respawn();
  const { body, controller: ctl } = s._physics;
  const q = qmul(link.tilt, quatFromEulerYXZ(0, link.yaw + yawOff, 0));
  const fwd = rotateByQuat(q, [0, 0, 1]);
  let p;
  if (drop) p = link.point(drop[0], drop[1]);
  else {
    p = link.place(lane);
    if (yawOff) p = [p[0] - fwd[0] * 2, p[1] - fwd[1] * 2, p[2] - fwd[2] * 2]; // a little further back on the crooked line
  }
  const v0 = drop ? 0 : speed;
  body.setTranslation({ x: p[0], y: p[1] + 0.02, z: p[2] }, true);
  body.setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }, true);
  body.setLinvel({ x: fwd[0] * v0, y: fwd[1] * v0, z: fwd[2] * v0 }, true);
  body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  let launch = null, landing = null, apex = -Infinity, pre = null;
  for (let i = 0; i < TICK_HZ * 16; i++) {
    const c = s.car;
    let inp;
    if (!launch) {
      if (air) inp = { ...NONE, throttle: 1 };
      else if (drop) inp = NONE;
      else inp = { ...NONE, throttle: c.speed < speed ? 1 : 0, brake: c.speed > speed + 1 ? 1 : 0 };
    } else if (!landing) {
      inp = air ? air(s.time - launch.t) : NONE;
    } else {
      inp = settleInput(c);
    }
    s.step(inp);
    const c2 = s.car;
    if (ctl.launched && !launch) launch = { x: c2.pos.x, y: c2.pos.y, z: c2.pos.z, t: s.time, vel: { ...c2.vel } };
    if (launch && !landing) {
      apex = Math.max(apex, c2.pos.y);
      if (s.time - launch.t > 0.3 && c2.wheelsOnGround > 0) {
        landing = { x: c2.pos.x, y: c2.pos.y, z: c2.pos.z, time: s.time - launch.t, hspeed: Math.hypot(pre.x, pre.z), vspeed: -pre.y, at: s.time };
      }
      pre = { ...c2.vel };
    }
    if (landing && s.time - landing.at > 4) break;
    if (c2.pos.y < 150) break;
  }
  const car = { ...s.car };
  const ok = !!launch && !!landing && link.target(car) && !car.flipped && ctl.launches === 1;
  return { ok, launch, landing, apex, launches: ctl.launches, car };
}

/** The arrivals checked at each link: every lane at a crawl to top speed, crooked arrivals, drops on the pad's corners and middle. */
export function arrivals(link) {
  const out = [];
  for (const lane of link.lanes) for (const speed of [2, 10, 30, 55]) out.push({ lane, speed });
  for (const yawOff of [-0.35, 0.35]) for (const speed of [10, 45]) out.push({ lane: link.lanes[2], speed, yawOff });
  for (const drop of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) out.push({ drop });
  return out;
}

/** Run every arrival at a link with no air control and with both clumsy inputs, in one session. Returns the cases with their results. */
export async function checkLink(link) {
  await loadPhysics();
  const s = createStuntSession(createStuntWorld(chainDef()));
  try {
    const out = [];
    for (const [airName, air] of [['none', null], ['clumsy right', CLUMSY.right], ['clumsy left', CLUMSY.left]]) {
      for (const a of arrivals(link)) out.push({ ...a, air: airName, result: launchCase(s, link, { ...a, air }) });
    }
    return out;
  } finally {
    s.dispose();
  }
}

// ── the reference run ──

/**
 * The reference route: down the start road at full speed onto the bank and
 * pad 1, across the first deck and the strip at 40 m/s onto pad 2, round onto
 * the north road and up it at 45 m/s onto pad 3, through the finish gate.
 * The follower gives no input in the air.
 */
export function chainScript(V = {}) {
  const v = { road: 60, deck: 40, field: 12, north: 45, plat: 20, look: 10, ...V };
  return [
    { wait: 'go' },
    { follow: [[0, 398, v.road], [-1, 300, v.road], [-1, -60, v.road]], lookahead: 20, slack: 2, until: (c) => c.pos.x > 10 },
    { follow: [[60, -49, v.deck], [150, -53, v.deck], [250, -50, v.deck], [300, -50, v.deck]], lookahead: 15, slack: 2, brakeLook: 40, until: (c) => c.pos.x > 292 },
    { follow: [[340, -30, v.field], [372, -14, v.field], [386, -2, v.field], [390, 20, v.field], [390, 45, v.north], [390, 200, v.north]], lookahead: v.look, slack: 2, brakeLook: 40, until: (c) => c.pos.z > 178 },
    { follow: [[420, 215, v.plat], [480, 222, v.plat]], lookahead: 10, slack: 2 },
  ];
}
export const CHAIN_SCRIPT = chainScript();
/** A slightly quicker line: a longer look-ahead through the turn onto the north road. */
export const CHAIN_FAST_SCRIPT = chainScript({ look: 14 });

/** Drive a script on Chain reaction's timed run in a fresh session. */
export async function driveChain(script, opts = {}) {
  await loadPhysics();
  const s = createStuntSession(createStuntWorld(chainDef()), { timed: true });
  try {
    return { ...driveScript(s, script, { maxSeconds: 120, ...opts }), car: { ...s.car }, phase: s.phase, launches: s._physics.controller.launches };
  } finally {
    s.dispose();
  }
}

/** Medals from a reference time: bronze +15 %, silver -5 %, gold -15 %, to 0.1 s. */
export const medalsFrom = (t) => ({ gold: Math.round(t * 0.85 * 10) / 10, silver: Math.round(t * 0.95 * 10) / 10, bronze: Math.round(t * 1.15 * 10) / 10 });

// ── randomised launch searches (CLI --search) on the layout WITHOUT the pads: can any tuning make stages 2 or 6? ──

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** A pseudo-random generator (LCG) so the searches repeat exactly. */
function lcg(seed) {
  let x = seed >>> 0;
  return () => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x / 4294967296; };
}

/**
 * Stage 2: drive from the start down the road at a random lane (-1.4..0, so
 * the car clips the plank's end face) and speed cap with a random tuning
 * (top speed x2..5, power about top speed squared), and see whether it ever
 * passes over or lands on the first 220 m deck.
 */
export async function searchPlank(n, seed) {
  await loadPhysics();
  const w = createStuntWorld(layoutDef());
  const rnd = lcg(seed);
  const d = LAYOUT.deckA;
  let over = 0, landed = 0, closest = Infinity, apex = -Infinity;
  for (let k = 0; k < n; k++) {
    const T = 2 + Math.floor(rnd() * 4), P = Math.min(25, Math.max(1, Math.round(T * T * (0.5 + rnd()))));
    const cap = 60 + rnd() * 220, lane = -1.4 + rnd() * 1.4;
    const s = createStuntSession(w, { tuning: { power: P, topSpeed: T } });
    let passed = false;
    for (let t = 0; t < TICK_HZ * 50; t++) {
      const c = s.car;
      const look = Math.max(12, 0.6 * Math.abs(c.speed));
      const err = wrap(Math.atan2(lane - c.pos.x, -look) - c.yaw);
      const onRoad = c.pos.z > -30 && c.wheelsOnGround > 0;
      s.step({ throttle: onRoad && c.speed < cap ? 1 : 0, brake: 0, steer: onRoad ? Math.max(-1, Math.min(1, -err * 2.5)) : 0, handbrake: false });
      if (c.pos.z < -46) {
        apex = Math.max(apex, c.pos.y);
        if (c.pos.y > d.top - 1) closest = Math.min(closest, Math.hypot(Math.max(0, d.x0 - c.pos.x, c.pos.x - d.x1), Math.max(0, d.z0 - c.pos.z, c.pos.z - d.z1)));
      }
      const inPlan = c.pos.x > d.x0 && c.pos.x < d.x1 && c.pos.z > d.z0 && c.pos.z < d.z1;
      if (inPlan && c.pos.y > d.top) passed = true;
      if (inPlan && Math.abs(c.pos.y - d.top) < 1 && c.wheelsOnGround >= 2) { landed++; break; }
      if (c.pos.y < 150) break;
      if (t > TICK_HZ * 12 && t % TICK_HZ === 0 && Math.hypot(c.vel.x, c.vel.y, c.vel.z) < 0.3) break;
    }
    if (passed) over++;
    s.dispose();
  }
  return { runs: n, over, landed, closest, apex };
}

/** Stage 6: from the east deck up the north road into the beam at random lanes (388..392), speeds and tunings (the first 10 runs standard). */
export async function searchBeam(n, seed) {
  await loadPhysics();
  const w = createStuntWorld({ ...layoutDef(), spawn: { x: 390, y: LAYOUT.field.top, z: -20, yaw: 0 } });
  const rnd = lcg(seed);
  const d = LAYOUT.finishDecks;
  let over = 0, landed = 0, apex = -Infinity;
  for (let k = 0; k < n; k++) {
    const std = k < 10;
    const T = std ? 1 : 2 + Math.floor(rnd() * 4), P = std ? 1 : Math.min(25, Math.max(1, Math.round(T * T * (0.5 + rnd()))));
    const cap = std ? 60 : 40 + rnd() * 200, lane = 388 + rnd() * 4;
    const s = createStuntSession(w, { tuning: { power: P, topSpeed: T } });
    let passed = false;
    for (let t = 0; t < TICK_HZ * 40; t++) {
      const c = s.car;
      const look = Math.max(12, 0.6 * Math.abs(c.speed));
      const err = wrap(Math.atan2(lane - c.pos.x, look) - c.yaw);
      const onRoad = c.pos.z < 205 && c.wheelsOnGround > 0;
      s.step({ throttle: onRoad && c.speed < cap ? 1 : 0, brake: 0, steer: onRoad ? Math.max(-1, Math.min(1, -err * 2.5)) : 0, handbrake: false });
      if (c.pos.z > 200) apex = Math.max(apex, c.pos.y);
      if (c.pos.x > d.x0 + 1 && c.pos.x < d.x1 && c.pos.z > d.z0 && c.pos.z < d.z1 && c.pos.y > d.top) passed = true;
      if (on(d, 1)(c)) { landed++; break; }
      if (c.pos.y < 200) break;
      if (t > TICK_HZ * 5 && t % TICK_HZ === 0 && Math.hypot(c.vel.x, c.vel.y, c.vel.z) < 0.3) break;
    }
    if (passed) over++;
    s.dispose();
  }
  return { runs: n, over, landed, apex };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const f = (v) => v.toFixed(1);
  for (const st of stages()) {
    const r = await driveStage(st);
    const c = r.car;
    console.log(`${st.name}: ${r.reached ? 'COMPLETES' : 'fails'} (expected: ${st.expect}) in ${f(r.time)} s, ${r.launches} launch(es), ended at (${f(c.pos.x)}, ${f(c.pos.y)}, ${f(c.pos.z)}) at ${f(c.speed)} m/s`);
  }
  for (const st of layoutStages()) {
    const r = await driveStage(st, { def: layoutDef() });
    console.log(`without the pads, ${st.name}: ${r.reached ? 'COMPLETES' : 'fails'} (expected: ${st.expect})`);
  }
  for (const link of links()) {
    const cases = await checkLink(link);
    const ok = cases.filter((x) => x.result.ok).length;
    const flights = cases.filter((x) => x.air === 'none' && x.result.landing);
    const span = (k) => `${f(Math.min(...flights.map(k)))}..${f(Math.max(...flights.map(k)))}`;
    console.log(`${link.name}: ${ok} of ${cases.length} arrivals end on the target; flight ${span((x) => x.result.landing.time)} s, apex ${span((x) => x.result.apex - x.result.launch.y)} m above the launch, landing ${span((x) => x.result.landing.hspeed)} m/s across and ${span((x) => x.result.landing.vspeed)} m/s down`);
    for (const x of cases) if (!x.result.ok) console.log(`    FAILS: ${JSON.stringify({ ...x, result: undefined })}`);
  }
  for (const [name, script] of [['reference', CHAIN_SCRIPT], ['fast', CHAIN_FAST_SCRIPT]]) {
    const r = await driveChain(script);
    console.log(`${name}: ${r.run.time === null ? `did not finish (ended at ${f(r.car.pos.x)}, ${f(r.car.pos.y)}, ${f(r.car.pos.z)})` : `${r.run.time} s`} (${r.launches} launches, ${r.ticks} ticks); medals from it ${JSON.stringify(r.run.time && medalsFrom(r.run.time))}`);
    if (name === 'reference' && process.argv.includes('--write')) {
      if (r.run.time === null) throw new Error('the reference script did not finish; not writing the fixture');
      mkdirSync(new URL('.', CHAIN_FIXTURE_URL), { recursive: true });
      writeFileSync(CHAIN_FIXTURE_URL, JSON.stringify(r.run) + '\n');
      console.log(`wrote ${fileURLToPath(CHAIN_FIXTURE_URL)}`);
    }
  }
  const gap = await driveStage(layoutStages()[2], { tuning: GAP_TUNING, def: layoutDef() });
  console.log(`without the pads, 4 with power ${GAP_TUNING.power}, top speed ${GAP_TUNING.topSpeed}: ${gap.arrived ? 'lands on the east deck' : 'does not reach the east deck'}, ${gap.reached ? 'and stays on it' : `but does not stay on it (braking, it ended at (${f(gap.car.pos.x)}, ${f(gap.car.pos.y)}, ${f(gap.car.pos.z)}))`}`);
  if (process.argv.includes('--search')) {
    for (const seed of [11, 22, 33]) {
      const r = await searchPlank(120, seed);
      console.log(`plank search (seed ${seed}): ${r.runs} tuned runs, ${r.over} passed over the first deck, ${r.landed} landed; closest above 219 m ${f(r.closest)} m from it; highest ${f(r.apex)} m`);
    }
    for (const seed of [5, 6]) {
      const r = await searchBeam(100, seed);
      console.log(`beam search (seed ${seed}): ${r.runs} runs, ${r.over} over the finish platform, ${r.landed} landed; highest ${f(r.apex)} m`);
    }
  }
}
