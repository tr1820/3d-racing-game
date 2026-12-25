// Built-in demo runs: coverage, versions, shape, start position, freshness.
// Regenerate with: node tools/make-demos.mjs
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { DEMOS } from '../src/demos/index.js';
import { TRACKS } from '../src/sim/tracks/index.js';
import { createTrack } from '../src/sim/track.js';
import { SIM_VERSION } from '../src/sim/constants.js';
import { WORLDS } from '../src/stunt/worlds/index.js';
import { createStuntWorld } from '../src/stunt/world.js';
import { STUNT_SIM_VERSION } from '../src/stunt/constants.js';
import { loadPhysics } from '../src/stunt/session.js';
import {
  DEMO_DIR, buildRaceDemo, buildStuntDemo, stuntFixtures, recordingJson,
} from '../tools/make-demos.mjs';

const REGEN = 'run `node tools/make-demos.mjs` to regenerate the demos';
const indexSource = readFileSync(path.join(DEMO_DIR, 'index.js'), 'utf8');
const fixtures = stuntFixtures();
const stuntWorlds = WORLDS.filter((d) => createStuntWorld(d).finish && fixtures.has(d.id));
const fileOf = (id) => path.join(DEMO_DIR, `${id}.json`);

before(() => loadPhysics());

test('every race track and every stunt world with a reference run has a demo', () => {
  for (const def of TRACKS) assert.equal(DEMOS[def.id]?.kind, 'race', `no race demo for ${def.id}; ${REGEN}`);
  for (const def of stuntWorlds) assert.equal(DEMOS[def.id]?.kind, 'stunt', `no stunt demo for ${def.id}; ${REGEN}`);
  const known = new Set([...TRACKS, ...WORLDS].map((d) => d.id));
  for (const id of Object.keys(DEMOS)) assert.ok(known.has(id), `demo "${id}" has no map; ${REGEN}`);
});

test('the index imports one literal <id>.json per demo', () => {
  for (const id of Object.keys(DEMOS)) {
    assert.ok(indexSource.includes(`import('./${id}.json')`), `index.js does not import ./${id}.json; ${REGEN}`);
  }
});

test('demo versions match the current map and sim versions', () => {
  for (const def of TRACKS) {
    const d = DEMOS[def.id];
    assert.equal(d.mapVersion, def.version, `${def.id}: track version changed; ${REGEN}`);
    assert.equal(d.simVersion, SIM_VERSION, `${def.id}: SIM_VERSION changed; ${REGEN}`);
  }
  for (const def of stuntWorlds) {
    const d = DEMOS[def.id];
    assert.equal(d.mapVersion, createStuntWorld(def).version, `${def.id}: world version changed; ${REGEN}`);
    assert.equal(d.simVersion, STUNT_SIM_VERSION, `${def.id}: STUNT_SIM_VERSION changed; ${REGEN}`);
  }
});

/** The recording through DemoInfo.load(), or, where Node cannot import JSON without an attribute, the file. */
async function loadRecording(info) {
  try {
    return await info.load();
  } catch (e) {
    if (e && e.code !== 'ERR_IMPORT_ATTRIBUTE_MISSING' && e.code !== 'ERR_UNKNOWN_FILE_EXTENSION') throw e;
    return JSON.parse(readFileSync(fileOf(info.id), 'utf8'));
  }
}

const startOf = (id) => {
  const track = TRACKS.find((d) => d.id === id);
  if (track) return createTrack(track).start;
  return createStuntWorld(WORLDS.find((d) => d.id === id)).spawn;
};

for (const id of Object.keys(DEMOS)) {
  test(`demo ${id}: shape, start and progress`, async () => {
    const info = DEMOS[id];
    const rec = await loadRecording(info);
    const size = statSync(fileOf(id)).size;
    console.log(`  ${id}: ${info.totalTime.toFixed(3)} s, ${(size / 1024).toFixed(1)} KB`);
    assert.equal(rec.id, id);
    assert.equal(rec.kind, info.kind);
    assert.ok(Number.isFinite(rec.totalTime), 'totalTime is finite');
    assert.equal(rec.totalTime, info.totalTime, `index totalTime differs from the file; ${REGEN}`);
    assert.ok(rec.sampleHz > 0);
    assert.equal(rec.samples.length % 6, 0);
    assert.ok(rec.samples.every((v) => typeof v === 'number' && Number.isFinite(v)), 'no NaN or Infinity');
    const duration = rec.samples.length / 6 / rec.sampleHz;
    assert.ok(duration >= rec.totalTime + 1.5 && duration <= rec.totalTime + 2.5, `duration ${duration} s vs totalTime ${rec.totalTime} s`);
    const s = startOf(id);
    const d = (i) => Math.hypot(rec.samples[i] - s.x, rec.samples[i + 1] - s.y, rec.samples[i + 2] - s.z);
    assert.ok(d(0) < 1, `first sample is ${d(0).toFixed(2)} m from the start`);
    // laps return to the start, so use the farthest point of the first half, not one sample
    let far = 0;
    for (let i = 0; i < rec.samples.length / 2; i += 6) far = Math.max(far, d(i));
    assert.ok(far > 20, `the car got only ${far.toFixed(1)} m from the start in the first half`);
  });
}

for (const def of TRACKS) {
  test(`demo ${def.id} is up to date`, () => {
    const fresh = recordingJson(buildRaceDemo(def));
    assert.ok(fresh === readFileSync(fileOf(def.id), 'utf8'), `${def.id}.json is stale; ${REGEN}`);
  });
}
for (const def of stuntWorlds) {
  test(`demo ${def.id} is up to date`, () => {
    const fresh = recordingJson(buildStuntDemo(def, fixtures.get(def.id).run));
    assert.ok(fresh === readFileSync(fileOf(def.id), 'utf8'), `${def.id}.json is stale; ${REGEN}`);
  });
}
