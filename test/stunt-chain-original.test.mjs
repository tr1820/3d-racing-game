// Stunt mode: Chain reaction (no pads), the imported layout exactly as
// generated (src/stunt/worlds/chain-reaction.js) with none of our launch pads.
// It is finished by a tool-assisted run (TAS) with the maximum custom car
// (power 25, top speed 5, grip 25): test/fixtures/stunt-chain-original-reference.json,
// 33.452525 s, stitched by test/helpers/stunt-chain-original.mjs from link
// solutions found by test/helpers/stunt-chain-search.mjs. Search log (CEM over
// parameter vectors; attempts, best result):
//   link 1 (start road to the first deck), plank only, mixed tunings: 768, 28.8 m short
//   link 1, east barrier and plank, mixed tunings: 3,392, done (power 6.25, top speed 3.75)
//   link 1, maximum car (grip 25): 4,224, done (the run's)
//   link 2 (30 m level gap), mixed tunings from rest on the first deck: 2,880 / 2,304, done (power 4.75, top speed 1.25)
//   link 2 chained after link 1 with one tuning, before the run-up fixes: 4,320 / 2,880 / 5,760, not done
//   link 2 chained, maximum car, from link 1's save state: 2,176, done (the run's)
//   link 3 (10 m up to the finish platform), mixed tunings from rest: 576, done
//   link 3 chained, maximum car, from link 2's save state: 512, done (the run's)
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createStuntWorld } from '../src/stunt/world.js';
import { WORLDS } from '../src/stunt/worlds/index.js';
import layout from '../src/stunt/worlds/chain-reaction.js';
import original from '../src/stunt/worlds/chain-reaction-original.js';
import { loadPhysics } from '../src/stunt/session.js';
import { replayRun } from '../src/stunt/replay.js';
import { STUNT_SIM_VERSION } from '../src/stunt/constants.js';
import { ORIGINAL_FIXTURE_URL, TUNING, medalsFrom } from './helpers/stunt-chain-original.mjs';

const fixture = () => JSON.parse(readFileSync(ORIGINAL_FIXTURE_URL, 'utf8'));

test('chain reaction (no pads): listed fourth, right after the padded version, with its own id and an obvious name', () => {
  assert.equal(WORLDS[2].id, 'chain-reaction');
  assert.equal(WORLDS[3], original);
  assert.equal(original.id, 'chain-reaction-original');
  assert.equal(original.name, 'Chain reaction (no pads)');
  assert.equal(original.version, 1);
  assert.equal(original.credit, 'Layout by Zeptjan, used with permission');
  assert.ok(original.description.length > 20 && !/trackmania/i.test(original.description));
  assert.equal(new Set(WORLDS.map((d) => d.id)).size, WORLDS.length, 'ids are unique');
});

test('chain reaction (no pads): exactly the generated layout, spawn and finish; no launch or bouncy blocks', () => {
  assert.equal(original.blocks, layout.blocks, 'the very same block list');
  assert.deepEqual(original.spawn, layout.spawn);
  assert.deepEqual(original.finish, layout.finish);
  const w = createStuntWorld(original);
  const g = createStuntWorld(layout);
  assert.equal(w.blocks.length, g.blocks.length);
  assert.deepEqual(w.blocks, g.blocks);
  assert.deepEqual(w.spawn, g.spawn);
  assert.deepEqual(w.finish, g.finish);
  assert.ok(w.blocks.every((b) => b.launch === undefined && b.bounce === undefined));
  assert.equal(w.id, 'chain-reaction-original');
  assert.equal(w.credit, 'Layout by Zeptjan, used with permission');
  assert.ok(w.medals && w.medals.gold < w.medals.silver && w.medals.silver < w.medals.bronze);
});

test('chain reaction (no pads): the tool-assisted reference run replays from the spawn to its exact time, with the maximum car', async () => {
  await loadPhysics();
  const run = fixture();
  assert.equal(run.worldId, 'chain-reaction-original');
  assert.equal(run.worldVersion, original.version);
  assert.equal(run.simVersion, STUNT_SIM_VERSION);
  assert.equal(run.timed, true);
  assert.deepEqual(run.tuning, TUNING, 'one tuning for the whole run: power 25, top speed 5, grip 25');
  assert.equal(run.time, 33.452525);
  const rep = replayRun(createStuntWorld(original), run);
  assert.equal(rep.finished, true);
  assert.equal(rep.time, run.time);
  // the run is not valid on the padded world (another id), and the medals come from its time
  assert.throws(() => replayRun(createStuntWorld(WORLDS[2]), run));
  assert.deepEqual(original.medals, medalsFrom(run.time));
});
