// Scripted routes through Spires (src/stunt/worlds/spires.js), driven with the
// path follower of ./stunt-reference.mjs. Produces Spires' reference run
// (test/fixtures/stunt-spires-reference.json): the safe route.
//
// Regenerate the fixture (after an intended physics change and a bump of
// STUNT_SIM_VERSION, or after Spires changes and its version is bumped):
//   node test/helpers/stunt-spires.mjs --write
// Print both routes' times (add --trace for the path):
//   node test/helpers/stunt-spires.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createStuntWorld } from '../../src/stunt/world.js';
import { loadPhysics, createStuntSession } from '../../src/stunt/session.js';
import { WORLDS } from '../../src/stunt/worlds/index.js';
import { LAYOUT } from '../../src/stunt/worlds/spires.js';
import { driveScript } from './stunt-reference.mjs';

export const SPIRES_FIXTURE_URL = new URL('../fixtures/stunt-spires-reference.json', import.meta.url);
export const spiresDef = () => WORLDS.find((d) => d.id === 'spires');

const { green, orange, blue } = LAYOUT.towers;

/**
 * A tower's spiral from corner k0 to k1 as follower points: each corner centre
 * at speed v (the last at vLast), with points a quarter and three quarters
 * along each ramp at speed vRamp.
 */
function corners(t, k0, k1, v, vRamp, vLast = v) {
  const c = LAYOUT.cornerPath(t, k0, k1);
  const out = [];
  c.forEach(([x, z], i) => {
    if (i > 0) {
      const [px, pz] = c[i - 1];
      for (const f of [0.3, 0.7]) out.push([px + (x - px) * f, pz + (z - pz) * f, vRamp]);
    }
    out.push([x, z, i === c.length - 1 ? vLast : v]);
  });
  return out;
}

/** Speeds, m/s: careful but not slow. */
export const SAFE_SPEEDS = { ground: 22, tunnel: 14, corner: 6, ramp: 10, bridge: 20 };

/**
 * The safe route: across the open ground and through the tunnel to Green, up
 * Green's spiral to 36 m, over the wide bridge, up Orange's spiral to 78 m,
 * across its top deck, over the long bridge to Blue's base deck (72 m) and up
 * Blue's spiral to the finish at 120 m.
 */
export function safeScript(V = SAFE_SPEEDS) {
  const path = [
    [0, 10, V.ground], [-100, 48, V.ground], [-127, 64, V.tunnel], [-127, 120, V.tunnel],
    // Green from its ground corner A (k = 0) to the top corner C (k = 6), straight on over the wide bridge
    ...corners(green, 0, 6, V.corner, V.ramp, 9).map((p, i) => (i === 0 ? [p[0], p[1], 9] : p)),
    [-60, LAYOUT.bridgeZ, V.bridge], [60, LAYOUT.bridgeZ, V.bridge],
    // Orange from corner B at 36 m (k = 6) to the top corner A at 78 m (k = 13)
    ...corners(orange, 6, 13, V.corner, V.ramp).map((p, i, a) => (i === 0 ? [p[0], p[1], 9] : i === a.length - 1 ? [p[0] - 3, p[1], 5] : p)),
    // left onto the top deck and over the long bridge
    [89, 150, 7], [LAYOUT.longBridge.from[0], LAYOUT.longBridge.from[1], 10],
    [LAYOUT.longBridge.to[0], LAYOUT.longBridge.to[1], V.bridge],
    // across Blue's base deck to its spiral (corner A, k = 0) and up to the top (k = 8)
    [6, 362, 7],
    ...corners(blue, 0, 8, V.corner, V.ramp),
    [0, 395, 5],
  ];
  return [{ wait: 'go' }, { follow: path, lookahead: 6, slack: 2, brakeLook: 8 }];
}

/** Speeds for the risky route. */
export const RISKY_SPEEDS = { causeway: 14, beam: 12, corner: 6, ramp: 10 };

/**
 * The risky route: straight ahead up the Causeway to the Terrace (30 m), under
 * the wide bridge and onto the 2 m beam, up it to Blue's base deck (72 m), then
 * Blue's spiral to the finish.
 */
export function riskyScript(V = RISKY_SPEEDS) {
  const path = [
    [0, 10, V.causeway], [0, 186, V.causeway], [0, LAYOUT.blueBase.z0, V.beam], [0, 362, 8],
    ...corners(blue, 0, 8, V.corner, V.ramp),
    [0, 395, 5],
  ];
  return [{ wait: 'go' }, { follow: path, lookahead: 8, slack: 2, brakeLook: 8 }];
}

export const SAFE_SCRIPT = safeScript();
export const RISKY_SCRIPT = riskyScript();

/**
 * The three ways up from the ground, each to its first deck, in free roam from
 * the spawn: { name, script, deckY, reached(car) }.
 */
export function waysUp() {
  const V = SAFE_SPEEDS;
  const at = (y, x0, x1, z0, z1) => (c) => c.pos.y > y - 0.3 && c.wheelsOnGround >= 3 && c.pos.x > x0 && c.pos.x < x1 && c.pos.z > z0 && c.pos.z < z1;
  const green = at(36, -132, -80, 128, 188); // Green's top (corner C, its core top, the bridgehead)
  const orange = at(36, 80, 98, 162, 188); // Orange's corner B and bridgehead at 36 m
  const terrace = at(LAYOUT.terrace.top, LAYOUT.terrace.x0, LAYOUT.terrace.x1, LAYOUT.terrace.z0, LAYOUT.terrace.z1);
  return [
    {
      name: 'Green spiral',
      deckY: 36,
      reached: green,
      script: [{ follow: [[0, 10, V.ground], [-100, 48, V.ground], [-127, 64, V.tunnel], [-127, 120, V.tunnel], ...corners(LAYOUT.towers.green, 0, 6, V.corner, V.ramp, 5), [-80, 167, 4]], lookahead: 6, slack: 2, brakeLook: 8, until: green }],
    },
    {
      name: 'Orange spiral',
      deckY: 36,
      reached: orange,
      // round the comb of walls and the banked bend, then in along Orange's -z lane from the +x side
      script: [{ follow: [[0, 10, V.ground], [60, 30, V.ground], [170, 40, V.ground], [170, 133, 12], [140, 133, 9], ...corners(LAYOUT.towers.orange, 0, 6, V.corner, V.ramp, 5), [93, 182, 4]], lookahead: 6, slack: 2, brakeLook: 8, until: orange }],
    },
    {
      name: 'Causeway',
      deckY: LAYOUT.terrace.top,
      reached: terrace,
      script: [{ follow: [[0, 10, 14], [0, 176, 8]], lookahead: 8, slack: 2, until: terrace }],
    },
  ];
}

/** Drive a script on Spires' timed run (or free roam, opts.timed = false) in a fresh session. */
export async function driveSpires(script, { timed = true, spawn, ...opts } = {}) {
  await loadPhysics();
  const def = spawn ? { ...spiresDef(), spawn } : spiresDef();
  const s = createStuntSession(createStuntWorld(def), { timed });
  try {
    return { ...driveScript(s, script, { maxSeconds: 240, ...opts }), car: { ...s.car }, phase: s.phase };
  } finally {
    s.dispose();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const trace = process.argv.includes('--trace');
  const only = process.argv.find((a) => a === 'safe' || a === 'risky');
  for (const [name, script] of [['safe', SAFE_SCRIPT], ['risky', RISKY_SCRIPT]]) {
    if (only && only !== name) continue;
    const r = await driveSpires(script, { trace });
    if (trace) console.log(r.trace.join('\n'));
    const c = r.car;
    console.log(`${name}: ${r.run.time === null ? `did not finish (ended at ${c.pos.x.toFixed(1)}, ${c.pos.y.toFixed(1)}, ${c.pos.z.toFixed(1)})` : `${r.run.time} s`} (${r.ticks} ticks, ${r.run.inputs.length / 5} input entries)`);
    if (name === 'safe' && process.argv.includes('--write')) {
      if (r.run.time === null) throw new Error('the safe script did not finish; not writing the fixture');
      mkdirSync(new URL('.', SPIRES_FIXTURE_URL), { recursive: true });
      writeFileSync(SPIRES_FIXTURE_URL, JSON.stringify(r.run) + '\n');
      console.log(`wrote ${fileURLToPath(SPIRES_FIXTURE_URL)}`);
    }
  }
}
