// Chain reaction WITHOUT our launch pads (the generated layout alone,
// src/stunt/worlds/chain-reaction.js; listed in WORLDS as
// "chain-reaction-original"): can our car get from the start to the finish?
//
// Each of the three links the standard route cannot drive is treated as an
// optimisation problem: a parameter vector (tuning, line, speeds, inputs at
// the moment of contact, air control) drives a real session, and a
// continuous score says how close the car came. A cross-entropy search
// (CEM: sample a Gaussian in the unit cube, keep the best, refit) with
// random restarts minimises the score. Seeded (mulberry32), so a run with
// the same arguments repeats exactly; the attempts are spread over worker
// threads, which changes nothing but the wall-clock time.
//
//   node test/helpers/stunt-chain-search.mjs --link 1|2|3 [--seed N] [--restarts R]
//        [--gens G] [--pop N] [--workers K]
//
// No physics is changed and no assist is added: every attempt is a session on
// the generated layout with a tuning the menu allows (power 0.5..25 and top
// speed 0.5..5 in steps of 0.25, grip 1 or the grip assist's
// assistGrip(topSpeed)), driven only through StuntSession.step with ordinary
// inputs. Links 2 and 3 start at rest on the surface where they begin (the
// world's spawn moved there: a state a run reaches by stopping there).
//
// Results are recorded in test/stunt-chain-original.test.mjs (as plain
// numbers in a comment) and in the world file's comment.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';
import { createStuntWorld } from '../../src/stunt/world.js';
import { loadPhysics, createStuntSession } from '../../src/stunt/session.js';
import { normalizeTuning, assistGrip } from '../../src/sim/tuning.js';
import { TICK_HZ } from '../../src/sim/constants.js';
import layout from '../../src/stunt/worlds/chain-reaction.js';

const SELF = fileURLToPath(import.meta.url);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, u) => a + (b - a) * u;
const NONE = Object.freeze({ throttle: 0, brake: 0, steer: 0, handbrake: false });

/** Key surfaces of the layout (from the source data), metres. */
export const L = {
  deckA: { x0: 80, x1: 140, z0: -80, z1: -20, top: 220.21 },
  link: { x0: 140, x1: 160, z0: -65, z1: -45, top: 220.21 },
  strip: { x0: 160, x1: 330, z0: -60, z1: -40, top: 220.21 },
  field: { x0: 360, x1: 460, z0: -30, z1: 30, top: 220.21 },
  northRoad: { x0: 383.43, x1: 396.57, z0: 30, z1: 190, top: 220.21 },
  endDeck: { x0: 380, x1: 400, z0: 190, z1: 250, top: 220.21 },
  finishDecks: { x0: 400, x1: 480, z0: 200, z1: 240, top: 230.21 },
  /** The finish trigger (x 429..431, y 230.3..234.1, z 200.9..239.1). */
  gate: { x0: 429, x1: 431, y0: 230.3, y1: 234.1, z0: 200.875, z1: 239.125 },
};

/** mulberry32: a small seeded generator, uniform in [0, 1). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(r) {
  const u = Math.max(1e-12, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

const inPlan = (d, c, m = 0) => c.pos.x > d.x0 - m && c.pos.x < d.x1 + m && c.pos.z > d.z0 - m && c.pos.z < d.z1 + m;
/** On a deck: within its plan area, at its height, on three or more wheels. */
const onDeck = (d) => (c) => inPlan(d, c) && Math.abs(c.pos.y - d.top) < 0.6 && c.wheelsOnGround >= 3;
const planDist = (d, x, z) => Math.hypot(Math.max(0, d.x0 - x, x - d.x1), Math.max(0, d.z0 - z, z - d.z1));
const boxDist = (b, x, y, z) => Math.hypot(Math.max(0, b.x0 - x, x - b.x1), Math.max(0, b.y0 - y, y - b.y1), Math.max(0, b.z0 - z, z - b.z1));

/** The tuning from three unit values: top speed 0.5..5, power 0.5..25 (log scale), grip assist off / on. */
function tuningOf(uT, uP, uG) {
  const topSpeed = lerp(0.5, 5, uT);
  const power = Math.exp(lerp(Math.log(0.5), Math.log(25), uP));
  const t = normalizeTuning({ power, topSpeed });
  return uG > 0.5 ? normalizeTuning({ ...t, grip: assistGrip(t.topSpeed) }) : t;
}

/** Steering toward a ground point (x, z): steer -1 turns left (toward +yaw). */
const steerTo = (c, x, z, gain = 2.5) => clamp(-wrap(Math.atan2(x - c.pos.x, z - c.pos.z) - c.yaw) * gain, -1, 1);
/** Hold about `v` m/s on the wheels: full throttle below, brake well above. */
const pedal = (c, v, slack = 3) => ({ throttle: c.speed < v ? 1 : 0, brake: c.speed > v + slack ? 1 : 0 });
/** Drive toward (x, z) at about v m/s; while the nose is far off, slowly (a strong car spins its wheels or runs wide otherwise). */
function driveTo(c, x, z, v, gain = 2.5) {
  const err = Math.abs(wrap(Math.atan2(x - c.pos.x, z - c.pos.z) - c.yaw));
  // far off line: slow to a crawl and turn on the spot (a strong car otherwise runs wide off the deck)
  const p = err > 0.6 ? pedal(c, 6, 2) : err > 0.35 ? pedal(c, Math.min(v, 20), 2) : pedal(c, v);
  return { throttle: err > 0.35 ? Math.min(p.throttle, 0.3) : p.throttle, brake: p.brake, steer: steerTo(c, x, z, gain), handbrake: false };
}
/** Air input from unit values: pitch (-1 brake .. +1 throttle), steer, roll mode. */
const airInput = (pitch, steer, roll) => ({ throttle: pitch > 0.1 ? pitch : 0, brake: pitch < -0.1 ? -pitch : 0, steer, handbrake: roll });

/** Follow the line through (px, pz) along heading `h` (yaw convention: 0 = +z), lookahead `look` m. */
function alongLine(c, px, pz, h, look) {
  const dx = Math.sin(h), dz = Math.cos(h);
  const t = (c.pos.x - px) * dx + (c.pos.z - pz) * dz;
  return [px + dx * (t + look), pz + dz * (t + look)];
}

// ── the three links: parameter names, a controller per parameter vector, a score ──

/**
 * Link 1: from the start, down the road, to be thrown onto the first deck
 * (x 80..140, z -80..-20, 220.21 m, 20 m up and 80 m east of the bank) or the
 * plane and strip east of it. The car leaves its lane on a straight line
 * through (aimX, aimZ) at `angle` east of south, `approach` metres before that
 * point, and gives the contact input from `contactDist` before it. Variants
 * (the ranges of the aim point and angle):
 *   1p  the plank's end face (x 0..5, z = -50, 0.8 to 3.4 m proud of the bank)
 *   1k  the east barrier (0.73 m) of the start road, the twist or the bank,
 *       crossed at a steep angle: a wheel or the body meeting its top edge at
 *       speed throws the car up (found at link 3's road barriers)
 *   1   anywhere on the road (both of the above and everything between)
 */
function makeLink1(variant, ranges) {
  return {
    name: `link ${variant}: start road to the first deck (${ranges.what})`,
    dims: ['topSpeed', 'power', 'grip', 'lane', 'vRoad', 'aimX', 'aimZ', 'angle', 'approach', 'vApproach', 'brakeDist', 'contactDist',
      'cSteer', 'cHand', 'cPedal', 'a1Pitch', 'a1Steer', 'a1Roll', 'a1Dur', 'a2Pitch', 'a2Steer', 'a2Roll', 'g2'],
    spawn: null,
    maxSeconds: 30,
    decode(u) {
      let i = 0;
      const n = () => u[i++];
      return {
        tuning: tuningOf(n(), n(), n()),
        lane: lerp(-5.5, 5.5, n()),
        vRoad: lerp(15, 280, n()),
        aimX: lerp(...ranges.aimX, n()),
        aimZ: lerp(...ranges.aimZ, n()),
        angle: lerp(...ranges.angle, n()), // rad east of due south
        approach: lerp(5, 120, n()),
        vApproach: lerp(5, 280, n()),
        brakeDist: lerp(0, 40, n()),
        contactDist: lerp(0, 15, n()),
        cSteer: lerp(-1, 1, n()),
        cHand: n() > 0.5,
        cPedal: lerp(-1, 1, n()),
        a1: { pitch: lerp(-1, 1, n()), steer: lerp(-1, 1, n()), roll: n() > 0.5, dur: lerp(0, 3, n()) },
        a2: { pitch: lerp(-1, 1, n()), steer: lerp(-1, 1, n()), roll: n() > 0.5 },
        g2: lerp(-1, 1, n()),
      };
    },
    controller(p) {
      const h = Math.PI - p.angle; // heading of the approach line (pi = due south, less = toward +x)
      const dx = Math.sin(h), dz = Math.cos(h);
      let phase = 'road', airAt = -1, landed = false;
      return (c, t) => {
        const ahead = (p.aimX - c.pos.x) * dx + (p.aimZ - c.pos.z) * dz; // m to go along the line
        if (phase === 'road' && ahead < p.approach) phase = 'approach';
        if (phase === 'approach' && ahead < p.contactDist) phase = 'contact';
        if ((phase === 'contact' || phase === 'air') && c.wheelsOnGround === 0) {
          if (airAt < 0) airAt = t;
          phase = 'air';
        }
        if (phase === 'air' && c.wheelsOnGround > 0 && t - airAt > 0.3) { phase = 'ground2'; landed = true; }
        if (phase === 'road') {
          const look = Math.max(15, 0.5 * Math.abs(c.speed));
          return { ...pedal(c, p.vRoad), steer: steerTo(c, p.lane, c.pos.z - look), handbrake: false };
        }
        if (phase === 'approach') {
          const [tx, tz] = alongLine(c, p.aimX, p.aimZ, h, Math.max(6, 0.25 * Math.abs(c.speed)));
          const ped = ahead < p.brakeDist ? { throttle: 0, brake: 1 } : pedal(c, p.vApproach);
          return { ...ped, steer: steerTo(c, tx, tz), handbrake: false };
        }
        if (phase === 'contact') return { throttle: Math.max(0, p.cPedal), brake: Math.max(0, -p.cPedal), steer: p.cSteer, handbrake: p.cHand };
        if (phase === 'air') {
          const a = t - airAt < p.a1.dur ? p.a1 : p.a2;
          return airInput(a.pitch, a.steer, a.roll);
        }
        // down again somewhere: head for the deck
        return landed ? { throttle: Math.max(0, p.g2), brake: Math.max(0, -p.g2), steer: steerTo(c, 110, -50), handbrake: false } : NONE;
      };
    },
    /** Lower is better. -1: on the first deck (or the plane or strip east of it), on its wheels, for 1.5 s. */
    scorer() {
      const tgt = [L.deckA, L.link, L.strip];
      let best = Infinity, apex = -Infinity, apexPlan = Infinity, onFor = 0, maxVy = -Infinity, bestAt = null, still = 0;
      return {
        tick(c, t) {
          maxVy = Math.max(maxVy, c.vel.y);
          const pd = Math.min(...tgt.map((d) => planDist(d, c.pos.x, c.pos.z)));
          if (c.pos.y > apex) { apex = c.pos.y; apexPlan = pd; }
          if (c.pos.y >= 220.4 && pd < best) { best = pd; bestAt = { x: c.pos.x, y: c.pos.y, z: c.pos.z }; }
          if (tgt.some((d) => onDeck(d)(c))) onFor++; else onFor = 0;
          if (onFor > 1.5 * TICK_HZ) return true;
          still = Math.hypot(c.vel.x, c.vel.y, c.vel.z) < 0.5 ? still + 1 : 0;
          if (t > 3 && still > 2 * TICK_HZ) return true; // stopped
          return c.pos.y < 190;
        },
        result() {
          const ok = onFor > 1.5 * TICK_HZ;
          const score = ok ? -1 : Number.isFinite(best) ? best : 300 + 5 * (220.4 - apex) + 0.5 * apexPlan;
          return { score, ok, closest: best, bestAt, apex, maxVy };
        },
      };
    },
  };
}
const LINK1 = makeLink1('1', { what: 'anywhere', aimX: [-6, 8], aimZ: [-52, 150], angle: [-0.5, 1.5] });
const LINK1P = makeLink1('1p', { what: 'the plank\'s end face', aimX: [-4, 8], aimZ: [-51, -49], angle: [-0.3, 1.2] });
const LINK1K = makeLink1('1k', { what: 'the east barrier', aimX: [5.5, 7], aimZ: [-48, 150], angle: [0.15, 1.5] });

/**
 * Link 2: from rest on the first deck (where link 1 lands, (100, -50)), east
 * along the plane and the strip and across the 30 m level gap to the east
 * deck (x 360..460, z -30..30), then stop or turn onto the north road
 * (x 383..397 from z = 30). The take-off line goes through (330, edgeZ) at
 * `angle` north of east, which must pass the beam (x 310..350, z -51..-49,
 * 5 m tall) on the strip's centre line.
 */
const LINK2 = {
  name: 'link 2: strip to the east deck (30 m level gap) and onto the north road',
  dims: ['topSpeed', 'power', 'grip', 'edgeZ', 'angle', 'vTake', 'a1Pitch', 'a1Dur', 'a2Pitch', 'landBrake', 'turnLook', 'vTurn'],
  spawn: { x: 100, y: 220.21, z: -50, yaw: Math.PI / 2 },
  maxSeconds: 30,
  decode(u) {
    let i = 0;
    const n = () => u[i++];
    return {
      tuning: tuningOf(n(), n(), n()),
      edgeZ: lerp(-59.5, -40.5, n()),
      angle: lerp(-0.2, 0.6, n()),
      vTake: lerp(20, 280, n()),
      a1: { pitch: lerp(-1, 1, n()), dur: lerp(0, 1, n()) },
      a2: { pitch: lerp(-1, 1, n()) },
      landBrake: lerp(0, 1, n()),
      turnLook: lerp(5, 40, n()),
      vTurn: lerp(10, 80, n()),
    };
  },
  controller(p) {
    const h = Math.PI / 2 - p.angle; // heading: east, turned north by angle
    const ex = 330, ez = p.edgeZ;
    let phase = 'run', airAt = -1;
    return (c, t) => {
      if (phase === 'run' && c.pos.x > 300 && c.wheelsOnGround === 0) { phase = 'air'; airAt = t; }
      if (phase === 'air' && c.wheelsOnGround > 0 && t - airAt > 0.1) phase = 'land';
      if (phase === 'run') {
        // across the first deck to the middle of the plane joining it to the strip, then along the
        // line z(x) through (330, edgeZ), held inside the strip (so: along its edge, then the diagonal)
        const look = Math.max(10, 0.25 * c.speed);
        const lineZ = (x) => clamp(ez - Math.tan(p.angle) * (ex - x), -58.5, -41.5);
        const [tx, tz] = c.pos.x < 140 ? [150, -55] : c.pos.x > ex ? alongLine(c, ex, ez, h, look) : [c.pos.x + look, lineZ(c.pos.x + look)];
        return driveTo(c, tx, tz, c.pos.x < 140 ? Math.min(p.vTake, 60) : p.vTake, c.speed > 80 ? 1.2 : 2.5);
      }
      if (phase === 'air') {
        const a = t - airAt < p.a1.dur ? p.a1 : p.a2;
        return airInput(a.pitch, 0, false);
      }
      // down: while fast, brake (landBrake) keeping the nose along the travel; then for the north road's mouth and up it
      const fast = c.speed > p.vTurn;
      if (fast) return { throttle: 0, brake: p.landBrake, steer: steerTo(c, c.pos.x + c.vel.x, c.pos.z + c.vel.z), handbrake: false };
      const target = c.pos.z < 25 ? [390, 30] : [390, c.pos.z + p.turnLook];
      return driveTo(c, target[0], target[1], p.vTurn);
    };
  },
  scorer() {
    let crossY = null, maxX = -Infinity, onField = false, bestRoad = Infinity, done = 0, near = Infinity, apex = -Infinity;
    const mouth = { x0: 385, x1: 395, z0: 45, z1: 70 };
    return {
      tick(c) {
        maxX = Math.max(maxX, c.pos.x);
        if (crossY === null && c.pos.x >= 360) crossY = c.pos.y;
        if (c.pos.x > 300) apex = Math.max(apex, c.pos.y);
        if (c.pos.x > 330) near = Math.min(near, planDist(L.field, c.pos.x, c.pos.z) + 2 * Math.abs(220.21 - c.pos.y));
        if (onDeck(L.field)(c)) onField = true;
        if (onField && Math.abs(c.pos.y - 220.21) < 1) bestRoad = Math.min(bestRoad, planDist(mouth, c.pos.x, c.pos.z));
        if (onDeck(L.northRoad)(c) && c.pos.z > 45) done++;
        if (done > TICK_HZ) return true;
        return c.pos.y < 200;
      },
      result() {
        const ok = done > TICK_HZ;
        let score;
        if (ok) score = -1;
        else if (onField) score = 10 + bestRoad;
        else if (crossY !== null && crossY > 220.5) score = 100 + near;
        else if (crossY !== null) score = 200 + 50 * (220.5 - crossY);
        else score = 1000 + Math.max(0, 360 - maxX);
        return { score, ok, crossY, onField, bestRoad, near, apex };
      },
    };
  },
};

/**
 * Link 3: from rest at the foot of the north road (390, 40), up it (or across
 * the east deck) to the finish platform (230.21 m, x 400..480, z 200..240,
 * 10 m above the road) or straight through the finish trigger (x = 430,
 * 230.3..234.1 m). The run-up line goes through the point (aimX, aimZ) at
 * `angle` east of north; the things it can hit there: the 5 m beam on the end
 * deck (x 389..391, z 210..230), the 25 m beam wall (x 399..401, z 210..230),
 * the 5 m pillar at (400, 190), the corner posts (to 230 m), the road's
 * barriers (0.73 m) and the platform's edge.
 */
const LINK3 = {
  name: 'link 3: north road to the finish platform (10 m up)',
  dims: ['topSpeed', 'power', 'grip', 'startX', 'aimX', 'aimZ', 'angle', 'vApproach', 'contactDist', 'cSteer', 'cHand', 'cPedal',
    'a1Pitch', 'a1Steer', 'a1Roll', 'a1Dur', 'a2Pitch', 'a2Steer', 'a2Roll'],
  spawn: { x: 390, y: 220.21, z: -20, yaw: 0 },
  maxSeconds: 25,
  decode(u) {
    let i = 0;
    const n = () => u[i++];
    return {
      tuning: tuningOf(n(), n(), n()),
      startX: lerp(365, 455, n()),
      aimX: lerp(380, 402, n()),
      aimZ: lerp(150, 232, n()),
      angle: lerp(-1.2, 1.2, n()), // rad east of due north
      vApproach: lerp(5, 280, n()),
      contactDist: lerp(0, 15, n()),
      cSteer: lerp(-1, 1, n()),
      cHand: n() > 0.5,
      cPedal: lerp(-1, 1, n()),
      a1: { pitch: lerp(-1, 1, n()), steer: lerp(-1, 1, n()), roll: n() > 0.5, dur: lerp(0, 3, n()) },
      a2: { pitch: lerp(-1, 1, n()), steer: lerp(-1, 1, n()), roll: n() > 0.5 },
    };
  },
  controller(p) {
    const h = p.angle;
    let phase = 'run', airAt = -1, ground = 0;
    return (c, t) => {
      // distance to the aim point along the line
      const along = (p.aimX - c.pos.x) * Math.sin(h) + (p.aimZ - c.pos.z) * Math.cos(h);
      if (phase === 'run' && c.pos.z > 25 && along < p.contactDist) phase = 'contact';
      if (phase === 'contact' && c.wheelsOnGround === 0) { phase = 'air'; airAt = t; }
      if (phase === 'air') {
        if (c.wheelsOnGround > 0) ground++; else ground = 0;
        if (ground > 0.25 * TICK_HZ) phase = 'drive';
      }
      if (phase === 'run') {
        // across the field to the line, then along it (the road's barriers are in the way of steep lines: that is allowed)
        let target;
        if (c.pos.z < 0) target = [p.startX, 10];
        else target = alongLine(c, p.aimX, p.aimZ, h, Math.max(8, 0.25 * Math.abs(c.speed)));
        return driveTo(c, target[0], target[1], c.pos.z < 0 ? Math.min(30, p.vApproach) : p.vApproach);
      }
      if (phase === 'contact') return { throttle: Math.max(0, p.cPedal), brake: Math.max(0, -p.cPedal), steer: p.cSteer, handbrake: p.cHand };
      if (phase === 'air') {
        const a = t - airAt < p.a1.dur ? p.a1 : p.a2;
        return airInput(a.pitch, a.steer, a.roll);
      }
      // on the wheels again: if up on the platform, drive through the gate
      if (c.pos.y > 229) return { throttle: 1, brake: 0, steer: steerTo(c, 470, clamp(c.pos.z, 205, 235)), handbrake: false };
      return NONE;
    };
  },
  scorer() {
    // distance to the space just above the platform (where a car on it or flying through the gate is)
    const above = { x0: 401, x1: 480, y0: 230.3, y1: 236, z0: 201, z1: 239 };
    let best = Infinity, apex = -Infinity, bestAt = null, done = false;
    return {
      tick(c) {
        apex = Math.max(apex, c.pos.y);
        const d = boxDist(above, c.pos.x, c.pos.y, c.pos.z);
        if (d < best) { best = d; bestAt = { x: c.pos.x, y: c.pos.y, z: c.pos.z }; }
        const inGate = c.pos.x > L.gate.x0 && c.pos.x < L.gate.x1 && c.pos.y > L.gate.y0 && c.pos.y < L.gate.y1 && c.pos.z > L.gate.z0 && c.pos.z < L.gate.z1;
        if (inGate || onDeck(L.finishDecks)(c)) { done = true; return true; }
        return c.pos.y < 200;
      },
      result() {
        return { score: done ? -1 : best, ok: done, best, bestAt, apex };
      },
    };
  },
};

export const LINKS = { 1: LINK1, '1p': LINK1P, '1k': LINK1K, 2: LINK2, 3: LINK3 };

// ── evaluating one parameter vector ──

// ── evaluating one parameter vector ──
//
// Save states (StuntSession._saveState / _restoreState, a tool API): a stage
// of the chained search starts from the exact state in which the previous
// stage's best attempt succeeded, so no attempt replays what came before.
// The inputs recorded in a restored state are kept, so the session that
// finishes holds the whole run from the spawn (verified by replaying it).

const sessions = new Map(); // `${link | 'start'}|${tuning}` -> session (a small cache per thread)
async function sessionFor(linkId, tuning, fromStart) {
  await loadPhysics();
  const key = `${fromStart ? 'start' : linkId}|${JSON.stringify(tuning)}`;
  let s = sessions.get(key);
  if (s) { sessions.delete(key); sessions.set(key, s); s.respawn(); return s; }
  if (sessions.size >= 8) {
    const [k0, s0] = sessions.entries().next().value;
    s0.dispose();
    sessions.delete(k0);
  }
  const link = LINKS[linkId];
  const def = link.spawn && !fromStart ? { ...layout, spawn: link.spawn } : layout;
  s = createStuntSession(createStuntWorld(def), { tuning });
  sessions.set(key, s);
  return s;
}

/**
 * Drive one link with the vector `u` (unit cube) in session `s` from its
 * current state. `tuning` (if given) replaces the one in `u` for the
 * controller (the session's own tuning is what drives the car).
 */
export function driveLink(s, linkId, u, tuning) {
  const link = LINKS[linkId];
  let p = link.decode(u.map((x) => clamp(x, 0, 1)));
  if (tuning) p = { ...p, tuning };
  const t0 = s.time;
  const ctl = link.controller(p);
  const sc = link.scorer();
  const n = Math.round(link.maxSeconds * TICK_HZ);
  for (let i = 0; i < n; i++) {
    s.step(ctl(s.car, s.time - t0));
    if (sc.tick(s.car, s.time - t0)) break;
  }
  return { ...sc.result(), tuning: p.tuning, time: s.time };
}

/**
 * One attempt. opts.tuning fixes the tuning (else it is the vector's);
 * opts.state, a save state of a session on the world itself (spawn at the
 * start), is restored first; with opts.fromStart and no state the attempt
 * starts at the world's spawn; otherwise at the link's own spawn.
 */
export async function evaluate(linkId, u, { tuning = null, state = null, fromStart = false } = {}) {
  const link = LINKS[linkId];
  const t = tuning ?? link.decode(u.map((x) => clamp(x, 0, 1))).tuning;
  const s = await sessionFor(linkId, t, !!state || fromStart);
  if (state) s._restoreState(state);
  return driveLink(s, linkId, u, t);
}

// ── the cross-entropy search over a worker pool ──

function pool(n) {
  const workers = Array.from({ length: n }, () => new Worker(SELF, { workerData: { worker: true } }));
  let jobId = 0;
  const pending = new Map();
  for (const w of workers) {
    w.on('message', (m) => { const r = pending.get(m.id); pending.delete(m.id); r(m.result); });
    w.on('error', (e) => { throw e; });
  }
  // a tuning's attempts go to the worker that already has a session for it (sessions take ~0.2 s to build)
  const affinity = new Map();
  return {
    /** Hand every worker the start (tuning, save state) of the next attempts once. */
    setStart(start) { for (const w of workers) w.postMessage({ start }); },
    run(linkId, vectors, fixedTuning) {
      const load = Array(workers.length).fill(0);
      const cap = Math.ceil((vectors.length / workers.length) * 1.5);
      return Promise.all(vectors.map((u) => new Promise((resolve) => {
        const id = jobId++;
        pending.set(id, resolve);
        const key = linkId + '|' + JSON.stringify(fixedTuning ?? LINKS[linkId].decode(u).tuning);
        let w = affinity.get(key);
        if (w === undefined || load[w] >= cap) {
          w = load.indexOf(Math.min(...load));
          affinity.set(key, w);
        }
        load[w]++;
        workers[w].postMessage({ id, linkId, u });
      })));
    },
    close() { for (const w of workers) w.terminate(); },
  };
}

/**
 * CEM with restarts. Each restart: a mean drawn uniformly in the unit cube
 * (the first restart's at 0.5), sd 0.3; each generation samples `pop`
 * vectors, keeps the best `elite`, refits mean and sd (sd floor 0.02, with a
 * little smoothing). start: { tuning, state, fromStart } for every attempt
 * (see evaluate). Stops at the first success. Returns the best result found
 * and a summary per restart.
 */
export async function search(linkId, { start = {}, seed = 1, restarts = 4, gens = 12, pop = 48, elite = 8, workers = Math.max(1, os.cpus().length - 2), log = console.log } = {}) {
  const link = LINKS[linkId];
  const D = link.dims.length;
  const r = rng(seed);
  const P = pool(workers);
  P.setStart(start);
  let best = null, attempts = 0;
  const started = Date.now();
  const summary = [];
  try {
    for (let k = 0; k < restarts; k++) {
      let mean = Array.from({ length: D }, () => (k === 0 ? 0.5 : r()));
      let sd = Array(D).fill(0.3);
      let restartBest = null;
      for (let g = 0; g < gens; g++) {
        const vecs = Array.from({ length: pop }, () => mean.map((m, i) => clamp(m + sd[i] * gauss(r), 0, 1)));
        if (restartBest) vecs[0] = restartBest.u; // keep the best so far in the population
        const res = await P.run(linkId, vecs, start.tuning);
        attempts += vecs.length;
        const order = res.map((x, i) => ({ ...x, u: vecs[i] })).sort((a, b) => a.score - b.score);
        if (!restartBest || order[0].score < restartBest.score) restartBest = order[0];
        const el = order.slice(0, elite);
        const m2 = mean.map((_, i) => el.reduce((s, e) => s + e.u[i], 0) / el.length);
        const s2 = mean.map((_, i) => Math.sqrt(el.reduce((s, e) => s + (e.u[i] - m2[i]) ** 2, 0) / el.length));
        mean = m2.map((m, i) => 0.8 * m + 0.2 * mean[i]);
        sd = s2.map((s, i) => Math.max(0.02, 0.8 * s + 0.2 * sd[i]));
        log(`  link ${linkId} restart ${k} gen ${g}: best ${order[0].score.toFixed(2)} (restart ${restartBest.score.toFixed(2)}) ${JSON.stringify(brief(order[0]))}`);
        if (restartBest.ok) break;
      }
      summary.push({ restart: k, score: restartBest.score, ok: restartBest.ok, info: brief(restartBest), u: restartBest.u });
      if (!best || restartBest.score < best.score) best = restartBest;
      if (best.ok) break;
    }
  } finally {
    P.close();
  }
  return { best, attempts, seconds: (Date.now() - started) / 1000, summary };
}

function brief(x) {
  const o = {};
  for (const [k, v] of Object.entries(x)) {
    if (k === 'u' || k === 'run') continue;
    o[k] = typeof v === 'number' ? Math.round(v * 100) / 100 : v && typeof v === 'object' ? JSON.parse(JSON.stringify(v, (_, y) => (typeof y === 'number' ? Math.round(y * 100) / 100 : y))) : v;
  }
  return o;
}

/**
 * The chained search (a tool-assisted run): with one tuning, search each link
 * in turn from the save state in which the previous link's best attempt
 * succeeded; stitch the winners into one run from the spawn. Returns
 * { ok, stages: [{ link, u, result, attempts, seconds }], run, state }:
 * run = the untimed session's exportRun() at the end of the last link that
 * succeeded (its inputs start at the spawn).
 */
export async function chainSearch(links, tuning, opts = {}) {
  const log = opts.log ?? console.log;
  await loadPhysics();
  const s = createStuntSession(createStuntWorld(layout), { tuning });
  const stages = [];
  let state = null;
  try {
    // links already solved (opts.done: [{ link, u }]): drive them first, then search on from there
    for (const d of opts.done ?? []) {
      const res = driveLink(s, d.link, d.u, tuning);
      if (!res.ok) throw new Error(`chainSearch: the given solution of link ${d.link} no longer succeeds`);
      stages.push({ link: d.link, u: d.u, result: brief(res), attempts: 0, seconds: 0, summary: [] });
      log(`chain: link ${d.link} given: ${JSON.stringify(brief(res))}`);
      state = s._saveState();
    }
    for (const [i, linkId] of links.entries()) {
      const t0 = Date.now();
      const out = await search(linkId, { ...opts, seed: (opts.seed ?? 1) + i, start: { tuning, state, fromStart: true } });
      out.seconds = (Date.now() - t0) / 1000;
      // drive the winner once more here, from the same state, to get the state it ends in
      s.respawn();
      if (state) s._restoreState(state);
      const res = driveLink(s, linkId, out.best.u, tuning);
      stages.push({ link: linkId, u: out.best.u, result: brief(res), attempts: out.attempts, seconds: out.seconds, summary: out.summary });
      log(`chain: link ${linkId} ${res.ok ? 'done' : 'NOT done'} after ${out.attempts} attempts (${out.seconds.toFixed(0)} s): ${JSON.stringify(brief(res))}`);
      if (!res.ok) return { ok: false, stages, run: s.exportRun(), state };
      state = s._saveState();
    }
    return { ok: true, stages, run: s.exportRun(), state };
  } finally {
    s.dispose();
  }
}

// ── entry points ──

if (!isMainThread && workerData && workerData.worker) {
  let start = {};
  parentPort.on('message', async (m) => {
    if (m.start) { start = m.start; return; }
    const res = await evaluate(m.linkId, m.u, start);
    parentPort.postMessage({ id: m.id, result: res });
  });
} else if (isMainThread && process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
  const str = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : d; };
  const common = { seed: arg('seed', 1), restarts: arg('restarts', 4), gens: arg('gens', 12), pop: arg('pop', 48), elite: arg('elite', 8), workers: arg('workers', Math.max(1, os.cpus().length - 2)) };
  const tuning = process.argv.includes('--tuning') ? normalizeTuning(JSON.parse(str('tuning'))) : null;
  if (process.argv.includes('--chain')) {
    // node test/helpers/stunt-chain-search.mjs --chain 1k,2,3 --tuning '{"power":25,"topSpeed":5,"grip":25}' [--out run.json]
    const done = str('done') ? JSON.parse(readFileSync(str('done'), 'utf8')).stages.filter((st) => st.result.ok) : [];
    const out = await chainSearch(str('chain').split(','), tuning, { ...common, done });
    const total = out.stages.reduce((a, st) => a + st.attempts, 0), secs = out.stages.reduce((a, st) => a + st.seconds, 0);
    console.log(`chain ${out.ok ? 'COMPLETE' : 'INCOMPLETE'}: ${total} attempts in ${secs.toFixed(0)} s; tuning ${JSON.stringify(tuning)}`);
    for (const st of out.stages) console.log(`  link ${st.link}: ${JSON.stringify(st.result)}\n    u=${JSON.stringify(st.u)}`);
    if (str('out')) writeFileSync(str('out'), JSON.stringify({ tuning, ok: out.ok, stages: out.stages.map(({ link, u, result }) => ({ link, u, result })), run: out.run }) + '\n');
  } else {
    const linkId = str('link', '1');
    const out = await search(linkId, { ...common, start: { tuning } });
    console.log(`${LINKS[linkId].name}: ${out.attempts} attempts in ${out.seconds.toFixed(0)} s`);
    for (const s of out.summary) console.log(`  restart ${s.restart}: ${s.ok ? 'SUCCEEDS' : 'fails'}, score ${s.score.toFixed(2)} ${JSON.stringify(s.info)} u=${JSON.stringify(s.u)}`);
    console.log(`best: ${JSON.stringify(brief(out.best))}`);
    console.log(`best vector: ${JSON.stringify(out.best.u)}`);
  }
}
