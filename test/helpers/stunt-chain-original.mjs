// Chain reaction (no pads) (src/stunt/worlds/chain-reaction-original.js): the
// tool-assisted reference run (test/fixtures/stunt-chain-original-reference.json),
// stitched from the three link solutions found by ./stunt-chain-search.mjs with
// the maximum car (power 25, top speed 5, grip assist on: grip 25):
//
//   node test/helpers/stunt-chain-search.mjs --chain 1k,2,3 --tuning '{"power":25,"topSpeed":5,"grip":25}' \
//        --seed 1 --restarts 6 --gens 15 --pop 64 --elite 10 --out a.json
//     found link 1 (seed 1); link 2 and 3 were then searched from its end state:
//   node test/helpers/stunt-chain-search.mjs --chain 2,3 --done a.json --tuning '{"power":25,"topSpeed":5,"grip":25}' \
//        --seed 11 --restarts 6 --gens 15 --pop 64 --elite 10 --out b.json
//
// Print the run's time and what happens at each link, and the windows (how
// many nearby variations of each link's parameters still succeed):
//   node test/helpers/stunt-chain-original.mjs [--windows]
// Regenerate the fixture (after an intended physics change and a bump of
// STUNT_SIM_VERSION; the vectors below may then need a new search):
//   node test/helpers/stunt-chain-original.mjs --write
// The run is ONE uninterrupted attempt from the spawn: each link's controller
// takes over from the state the previous one left, in one timed session; the
// save states used while searching are not part of it.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createStuntWorld } from '../../src/stunt/world.js';
import { loadPhysics, createStuntSession } from '../../src/stunt/session.js';
import { replayRun } from '../../src/stunt/replay.js';
import { WORLDS } from '../../src/stunt/worlds/index.js';
import { TICK_HZ } from '../../src/sim/constants.js';
import { LINKS, driveLink, rng } from './stunt-chain-search.mjs';

export const ORIGINAL_FIXTURE_URL = new URL('../fixtures/stunt-chain-original-reference.json', import.meta.url);
export const originalDef = () => WORLDS.find((d) => d.id === 'chain-reaction-original');

/** The maximum car: power 25, top speed 5, grip assist on (grip = 5^2 = 25). */
export const TUNING = Object.freeze({ power: 25, topSpeed: 5, grip: 25 });

/** The three link solutions (parameter vectors of LINKS['1k'], LINKS[2], LINKS[3], unit cube; the tuning entries are ignored). */
export const STAGES = Object.freeze([
  { link: '1k', u: [0.08515091223872423, 0.801138275938417, 0.1253475600094578, 0.8266373396146933, 0.4215596123232799, 0.24046970450195349, 0.20440932870689324, 0.788445056793688, 0.8871676798675387, 0.8740455413722642, 0.3010618602092534, 0.7612996920173175, 0.26616334229946825, 0.9245135346078829, 0.1863365083335722, 0.8830131683617576, 0.8561670554660898, 0.9626320619161104, 0.5636704982984454, 0.3424081715119846, 0.1427835683845951, 0.648919470595914, 0.17430462529780533] },
  { link: '2', u: [0.49890067687592227, 0.341396233222944, 0.34856981892771965, 0.26662164183675574, 0.6607388648775201, 0.22517657349506448, 0.21019416718866318, 0.30683484237960756, 0.3455514934972609, 0.6638155338136402, 0.40798493869735436, 0.42974955335695253] },
  { link: '3', u: [0.00229417103051055, 0.4765648285587033, 0.517709194646703, 0.7181529811335662, 0.6831233142081024, 0.013627213494550816, 0.9833263695196963, 0.6979922519340026, 0.5459035395180247, 0.24957306394334927, 0.46380486717487607, 0.5439391736798357, 0.11139364473100738, 0.35863431573350324, 0.71892242749482, 0.8030682919011527, 0.3146173966744613, 0.4041284248242343, 0.4635336990546963] },
]);

const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Drive the stitched run in session `s` (fresh, timed): the countdown, the
 * three links, then on through the finish gate. Returns per link where it
 * ended ({ link, ok, time, pos }).
 */
export function driveOriginal(s, stages = STAGES) {
  while (s.phase === 'countdown') s.step(NONE);
  const legs = [];
  for (const st of stages) {
    const r = driveLink(s, st.link, st.u, TUNING);
    legs.push({ link: st.link, ok: r.ok, time: s.time, pos: { ...s.car.pos }, result: r });
    if (!r.ok || s.phase === 'finished') break;
  }
  // on the platform (or still dropping onto it): east through the gate at x = 430
  for (let i = 0; i < 20 * TICK_HZ && s.phase !== 'finished' && legs.every((l) => l.ok); i++) {
    const c = s.car;
    if (c.wheelsOnGround === 0) { s.step(NONE); continue; }
    const want = Math.atan2(470 - c.pos.x, Math.min(235, Math.max(205, c.pos.z)) - c.pos.z);
    s.step({ throttle: c.speed < 40 ? 1 : 0, brake: 0, steer: Math.max(-1, Math.min(1, -wrap(want - c.yaw) * 2.5)), handbrake: false });
  }
  return legs;
}

/** The reference run, a StuntRun (null time if it does not finish). */
export async function originalRun(stages = STAGES) {
  await loadPhysics();
  const s = createStuntSession(createStuntWorld(originalDef()), { timed: true, tuning: TUNING });
  try {
    const legs = driveOriginal(s, stages);
    return { run: s.exportRun(), legs, phase: s.phase };
  } finally {
    s.dispose();
  }
}

/**
 * How narrow each link's window is: `n` variations of that link's vector
 * (every parameter moved by up to +-`spread` of its range, uniformly; the
 * other links as found), each driven in full from the spawn. Returns the
 * fraction that still completes that link and the fraction that still finishes.
 */
export async function windows(n = 40, spread = 0.01, seed = 7) {
  await loadPhysics();
  const world = createStuntWorld(originalDef());
  const s = createStuntSession(world, { timed: true, tuning: TUNING });
  const out = [];
  try {
    for (const [k, st] of STAGES.entries()) {
      const r = rng(seed + k);
      let link = 0, finish = 0;
      for (let i = 0; i < n; i++) {
        const u = st.u.map((x) => Math.min(1, Math.max(0, x + (r() * 2 - 1) * spread)));
        const stages = STAGES.map((x, j) => (j === k ? { ...x, u } : x));
        s.respawn();
        const legs = driveOriginal(s, stages);
        if (legs[k] && legs[k].ok) link++;
        if (s.phase === 'finished') finish++;
      }
      out.push({ link: st.link, n, spread, linkOk: link / n, finishOk: finish / n });
    }
    return out;
  } finally {
    s.dispose();
  }
}

/** Medals from a reference time: bronze +15 %, silver -5 %, gold -15 %, to 0.1 s. */
export const medalsFrom = (t) => ({ gold: Math.round(t * 0.85 * 10) / 10, silver: Math.round(t * 0.95 * 10) / 10, bronze: Math.round(t * 1.15 * 10) / 10 });

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const f = (v) => v.toFixed(1);
  const { run, legs } = await originalRun();
  for (const l of legs) console.log(`link ${l.link}: ${l.ok ? 'done' : 'FAILS'} at ${f(l.time)} s, at (${f(l.pos.x)}, ${f(l.pos.y)}, ${f(l.pos.z)}); ${JSON.stringify(l.result)}`);
  console.log(`run: ${run.time === null ? 'did not finish' : `${run.time} s`}, ${run.inputs.length / 5} input entries; medals ${JSON.stringify(run.time && medalsFrom(run.time))}`);
  if (run.time !== null) {
    const rep = replayRun(createStuntWorld(originalDef()), run);
    console.log(`replayRun from a fresh session: ${rep.finished ? `${rep.time} s` : 'did not finish'} (${rep.ticks} ticks)`);
  }
  if (process.argv.includes('--windows')) {
    for (const spread of [0.001, 0.005, 0.02]) for (const w of await windows(20, spread)) console.log(`window, link ${w.link}, every parameter +-${spread * 100} % of its range: ${f(w.linkOk * 100)} % complete the link, ${f(w.finishOk * 100)} % finish`);
  }
  if (process.argv.includes('--write')) {
    if (run.time === null) throw new Error('the run did not finish; not writing the fixture');
    mkdirSync(new URL('.', ORIGINAL_FIXTURE_URL), { recursive: true });
    writeFileSync(ORIGINAL_FIXTURE_URL, JSON.stringify(run) + '\n');
    console.log(`wrote ${fileURLToPath(ORIGINAL_FIXTURE_URL)}`);
  }
}
