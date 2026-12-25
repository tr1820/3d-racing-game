// Regenerates the built-in demo runs: src/demos/<id>.json and src/demos/index.js.
//
//   node tools/make-demos.mjs
//
// Race tracks: the test autopilot drives the standard car. Stunt worlds: the
// recorded reference run (test/fixtures/stunt-*-reference.json) is replayed in
// a timed session. Each recording is the car pose every GHOST_SAMPLE_TICKS
// ticks from GO until two seconds after the finish. Deterministic: running it
// twice gives identical files. See DemoInfo and DemoRecording in
// src/contracts.d.ts.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { TRACKS } from '../src/sim/tracks/index.js';
import { createTrack } from '../src/sim/track.js';
import { createSession } from '../src/sim/session.js';
import { TICK_HZ, DT, GHOST_SAMPLE_TICKS, SIM_VERSION } from '../src/sim/constants.js';
import { autopilotInput } from '../test/helpers/autopilot.mjs';
import { WORLDS } from '../src/stunt/worlds/index.js';
import { createStuntWorld } from '../src/stunt/world.js';
import { loadPhysics, createStuntSession } from '../src/stunt/session.js';
import { forEachInput, toCarInput } from '../src/stunt/inputs.js';
import { STUNT_SIM_VERSION } from '../src/stunt/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEMO_DIR = path.join(ROOT, 'src', 'demos');
export const FIXTURE_DIR = path.join(ROOT, 'test', 'fixtures');
export const SAMPLE_HZ = TICK_HZ / GHOST_SAMPLE_TICKS;
/** Seconds recorded after the finish. */
export const TAIL_SECONDS = 2;
const MAX_SECONDS = 600;
const IDLE = { throttle: 0, brake: 0, steer: 0, handbrake: false };

const r3 = (v) => Math.round(v * 1000) / 1000 + 0;
const r4 = (v) => Math.round(v * 10000) / 10000 + 0;
const pushPose = (out, c) => out.push(r3(c.pos.x), r3(c.pos.y), r3(c.pos.z), r4(c.yaw), r4(c.pitch), r4(c.roll));

/** Drive one race track with the autopilot; returns a DemoRecording. */
export function buildRaceDemo(def) {
  const track = createTrack(def);
  const session = createSession(track, null);
  const samples = [];
  let n = -1; // ticks since GO
  for (let i = 0; i < MAX_SECONDS * TICK_HZ; i++) {
    const wasRacing = session.phase === 'racing';
    session.step(session.phase === 'racing' ? autopilotInput(session.car, track) : IDLE);
    if (!wasRacing && session.phase !== 'racing' && session.phase !== 'finished') continue; // countdown
    n++;
    if (n % GHOST_SAMPLE_TICKS === 0) pushPose(samples, session.car);
    if (session.result && n * DT >= session.result.totalTime + TAIL_SECONDS) break;
  }
  if (!session.result) throw new Error(`${def.id}: the autopilot did not finish within ${MAX_SECONDS} s`);
  return { id: def.id, kind: 'race', totalTime: session.result.totalTime, sampleHz: SAMPLE_HZ, samples };
}

/** Reference-run fixtures by world id, read from test/fixtures/stunt-*-reference.json. */
export function stuntFixtures() {
  const out = new Map();
  for (const f of readdirSync(FIXTURE_DIR).sort()) {
    if (!/^stunt-.*-reference\.json$/.test(f)) continue;
    const run = JSON.parse(readFileSync(path.join(FIXTURE_DIR, f), 'utf8'));
    if (run && run.worldId) out.set(run.worldId, { file: f, run });
  }
  return out;
}

/** Worlds that get a demo: a timed run (finish) and a reference fixture. */
export function stuntDemoWorlds() {
  const fixtures = stuntFixtures();
  const have = [];
  const skipped = [];
  for (const def of WORLDS) {
    const world = createStuntWorld(def);
    if (!world.finish) skipped.push({ id: def.id, why: 'no timed run' });
    else if (!fixtures.has(def.id)) skipped.push({ id: def.id, why: 'no reference fixture' });
    else have.push({ def, run: fixtures.get(def.id).run });
  }
  return { have, skipped };
}

/** Replay a world's reference run in a timed session; returns a DemoRecording. Needs loadPhysics() resolved. */
export function buildStuntDemo(def, run) {
  const world = createStuntWorld(def);
  if (run.worldVersion !== world.version) throw new Error(`${def.id}: the fixture is for world version ${run.worldVersion}, now ${world.version}; regenerate the fixture first`);
  if (run.simVersion !== STUNT_SIM_VERSION) throw new Error(`${def.id}: the fixture is for stunt sim version ${run.simVersion}, now ${STUNT_SIM_VERSION}; regenerate the fixture first`);
  const session = createStuntSession(world, { timed: true, tuning: run.tuning });
  try {
    const samples = [];
    let n = -1; // ticks since GO
    let finishedAt = Infinity;
    const feed = (input) => {
      const was = session.phase;
      session.step(input);
      if (was === 'countdown' && session.phase === 'countdown') return;
      n++;
      if (n % GHOST_SAMPLE_TICKS === 0) pushPose(samples, session.car);
      if (session.result && finishedAt === Infinity) finishedAt = session.result.time;
    };
    forEachInput(run.inputs, (qi) => feed(toCarInput(qi)));
    for (let i = 0; i < MAX_SECONDS * TICK_HZ && !(session.result && n * DT >= finishedAt + TAIL_SECONDS); i++) feed(IDLE);
    if (!session.result) throw new Error(`${def.id}: the reference run did not finish`);
    const t = session.result.time;
    if (t !== run.time) throw new Error(`${def.id}: the replay finished at ${t} s but the fixture records ${run.time} s; the fixture is out of date, regenerate it`);
    return { id: def.id, kind: 'stunt', totalTime: t, sampleHz: SAMPLE_HZ, samples };
  } finally {
    session.dispose();
  }
}

/** The JSON text of a recording, as written to disk. */
export const recordingJson = (rec) => JSON.stringify(rec);

/**
 * Runs that were found by a tool-assisted search (frame-exact inputs chosen
 * with save states) rather than by a driving script. Shown with the demo.
 */
const TOOL_ASSISTED = new Set(['chain-reaction-original']);

const fmtMult = (n) => String(Number(Number(n).toFixed(2)));

/** DemoInfo.note for a run: how it was made, when that is not "standard car, scripted driving". */
export function demoNote(id, tuning) {
  const parts = [];
  if (TOOL_ASSISTED.has(id)) parts.push('tool-assisted');
  const power = tuning && Number.isFinite(tuning.power) ? tuning.power : 1;
  const topSpeed = tuning && Number.isFinite(tuning.topSpeed) ? tuning.topSpeed : 1;
  const grip = tuning && Number.isFinite(tuning.grip) ? tuning.grip : 1;
  if (power !== 1 || topSpeed !== 1 || grip !== 1) {
    parts.push(`custom car power ×${fmtMult(power)}, speed ×${fmtMult(topSpeed)}${grip !== 1 ? ', grip assist' : ''}`);
  }
  return parts.length ? parts.join(' · ') : null;
}

/** The text of src/demos/index.js for these entries ({ id, kind, totalTime, mapVersion, simVersion, note }). */
export function indexSource(entries) {
  const rows = entries.map((e) =>
    `  ${JSON.stringify(e.id)}: { id: ${JSON.stringify(e.id)}, kind: ${JSON.stringify(e.kind)}, totalTime: ${e.totalTime}, mapVersion: ${e.mapVersion}, simVersion: ${e.simVersion},${e.note ? ` note: ${JSON.stringify(e.note)},` : ''} load: () => import('./${e.id}.json').then((m) => m.default) },`);
  return `// Built-in demo runs, one per map. GENERATED by \`node tools/make-demos.mjs\`: do not
// edit by hand. See DemoInfo and DemoRecording in src/contracts.d.ts.

/** @type {Record<string, import('../contracts').DemoInfo>} */
export const DEMOS = {
${rows.join('\n')}
};
`;
}

/** Build everything in memory: { recordings: [{ info, rec }], skipped }. */
export async function generateAll(log = () => {}) {
  const out = [];
  for (const def of TRACKS) {
    const rec = buildRaceDemo(def);
    out.push({ rec, mapVersion: def.version, simVersion: SIM_VERSION });
    log(rec);
  }
  const { have, skipped } = stuntDemoWorlds();
  if (have.length) await loadPhysics();
  for (const { def, run } of have) {
    const rec = buildStuntDemo(def, run);
    out.push({ rec, mapVersion: createStuntWorld(def).version, simVersion: STUNT_SIM_VERSION, note: demoNote(def.id, run.tuning) });
    log(rec);
  }
  return { demos: out, skipped };
}

async function main() {
  const { demos, skipped } = await generateAll();
  mkdirSync(DEMO_DIR, { recursive: true });
  const entries = [];
  for (const { rec, mapVersion, simVersion, note } of demos) {
    const file = path.join(DEMO_DIR, `${rec.id}.json`);
    writeFileSync(file, recordingJson(rec));
    const kb = (statSync(file).size / 1024).toFixed(1);
    console.log(`${rec.id.padEnd(18)} ${rec.kind.padEnd(6)} ${rec.totalTime.toFixed(3).padStart(8)} s  ${String(rec.samples.length / 6).padStart(5)} samples  ${kb.padStart(7)} KB`);
    entries.push({ id: rec.id, kind: rec.kind, totalTime: rec.totalTime, mapVersion, simVersion, note });
  }
  writeFileSync(path.join(DEMO_DIR, 'index.js'), indexSource(entries));
  for (const s of skipped) console.log(`skipped ${s.id}: ${s.why}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().then(() => process.exit(0), (e) => { console.error(e.message || e); process.exit(1); });
}
