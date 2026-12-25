// Stunt mode: Chain reaction, a layout imported with tools/import-map.mjs, plus
// our three launch pads (src/stunt/worlds/chain-reaction-pads.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createStuntWorld, rotateByQuat } from '../src/stunt/world.js';
import { loadPhysics, createStuntSession } from '../src/stunt/session.js';
import { replayRun } from '../src/stunt/replay.js';
import { STUNT_SIM_VERSION } from '../src/stunt/constants.js';
import { WORLDS } from '../src/stunt/worlds/index.js';
import { decodeInputs } from '../src/stunt/inputs.js';
import {
  convertFile, convertMap, expandPlacements, naiveBoxes, localBoxes, axisValues, arithmeticRuns, resolveColor, ROAD, BANK,
  TWIST_STRIPS, sweptPoint, twistFrame,
} from '../tools/import-map.mjs';
import { DT, TICK_HZ, NONE, FULL, input, run, runUntil, sessionAt } from './helpers/stunt-harness.mjs';
import {
  chainDef, layoutDef, stages, layoutStages, driveStage, LAYOUT, GAP_TUNING, PADS, PAD_LAUNCH, links, checkLink,
  CHAIN_FIXTURE_URL, CHAIN_SCRIPT, CHAIN_FAST_SCRIPT, driveChain, medalsFrom,
} from './helpers/stunt-chain.mjs';

const SOURCE = fileURLToPath(new URL('../new-map/Chain-reaction-for-Claude.json', import.meta.url));
const OUTPUT = fileURLToPath(new URL('../src/stunt/worlds/chain-reaction.js', import.meta.url));
const REGENERATE = 'node tools/import-map.mjs new-map/Chain-reaction-for-Claude.json src/stunt/worlds/chain-reaction.js';
const REGENERATE_RUN = 'node test/helpers/stunt-chain.mjs --write';
const src = JSON.parse(readFileSync(SOURCE, 'utf8'));
/** The generated layout alone (the converter's output). */
const def = layoutDef();
const world = () => createStuntWorld(def);
/** The world as listed in WORLDS: the layout plus our pads. */
const full = chainDef();
const fullWorld = () => createStuntWorld(full);
const fixture = () => JSON.parse(readFileSync(CHAIN_FIXTURE_URL, 'utf8'));
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} expected ${b} +- ${eps}, got ${a}`);

// ── the converter ──

test('converter: reproduces the committed world file byte for byte, and is deterministic', () => {
  const a = convertFile(SOURCE, OUTPUT).text;
  const b = convertFile(SOURCE, OUTPUT).text;
  assert.equal(a, b, 'two runs give the same text');
  assert.ok(a === readFileSync(OUTPUT, 'utf8'), `src/stunt/worlds/chain-reaction.js is not what the converter makes now. Run: ${REGENERATE}`);
  assert.match(a, /GENERATED FILE/);
  assert.match(a, /node tools\/import-map\.mjs new-map\/Chain-reaction-for-Claude\.json src\/stunt\/worlds\/chain-reaction\.js/);
  assert.match(a, /Zeptjan/);
});

test('converter: axes expand exactly (ranges and explicit lists, gaps kept); lists split into arithmetic runs', () => {
  assert.deepEqual(axisValues({ start: 8, step: 4, count: 3 }), [8, 12, 16]);
  assert.deepEqual(axisValues([0, 1, 2, 3, 5, 6]), [0, 1, 2, 3, 5, 6]);
  assert.deepEqual(arithmeticRuns([0, 1, 2, 3, 5, 6]), [{ start: 0, step: 1, count: 4 }, { start: 5, step: 1, count: 2 }]);
  assert.deepEqual(arithmeticRuns([-14, -10, 60, 64]), [{ start: -14, step: 4, count: 2 }, { start: 60, step: 4, count: 2 }]);
  assert.deepEqual(arithmeticRuns([7]), [{ start: 7, step: 0, count: 1 }]);
  assert.deepEqual(arithmeticRuns([0, 4, 12]), [{ start: 0, step: 4, count: 2 }, { start: 12, step: 0, count: 1 }]);
  // every run's values, in order, are the list again
  const list = [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 17, 18, 41, 42, 43];
  assert.deepEqual(arithmeticRuns(list).flatMap((r) => axisValues({ ...r, step: r.step })), list);
});

test('converter: 4,507 placements of 11 types, per-type counts as the catalogue says', () => {
  const pl = expandPlacements(src);
  assert.equal(pl.length, 4507);
  assert.equal(pl.length, src.map.blockCount);
  const counts = {};
  for (const p of pl) counts[p.typeId] = (counts[p.typeId] ?? 0) + 1;
  assert.equal(Object.keys(counts).length, 11);
  for (const [id, bt] of Object.entries(src.blockTypes)) assert.equal(counts[id], bt.instanceCount, `${bt.name}`);
  assert.equal(counts[20], 3537, 'every pillar segment');
  const { summary } = convertMap(src);
  assert.equal(summary.placements, 4507);
  assert.deepEqual(summary.typeCounts, counts);
});

test('converter: the pieces that share a grid anchor are both present', () => {
  const byAnchor = new Map();
  for (const p of expandPlacements(src)) {
    const k = p.grid.join(',');
    if (!byAnchor.has(k)) byAnchor.set(k, []);
    byAnchor.get(k).push(p);
  }
  const shared = [...byAnchor.values()].filter((v) => v.length > 1);
  assert.equal(shared.length, src.map.sharedAnchorLocations);
  assert.equal(shared.flat().length, src.map.instancesAtSharedAnchors);
  // in the world: the boxes of both pieces at each shared anchor
  const keyOf = (pos, size) => [...pos, ...size].map((v) => Math.round(v * 1000)).join(',');
  const have = new Set(world().blocks.map((b) => keyOf([b.pos.x, b.pos.y, b.pos.z], [b.size.x, b.size.y, b.size.z])));
  const boxes = naiveBoxes(src);
  for (const group of shared) {
    const types = new Set(group.map((p) => p.typeId));
    assert.equal(types.size, 2, 'two different pieces');
    for (const p of group) {
      const mine = boxes.filter((b) => b.typeId === p.typeId && b.grid.join(',') === p.grid.join(','));
      assert.ok(mine.length >= 1);
      for (const b of mine) assert.ok(have.has(keyOf(b.pos, b.size)), `type ${p.typeId} at ${p.grid} is in the world`);
    }
  }
});

test('converter: every box has finite numbers, positive size, a unit quaternion and a colour', () => {
  const w = world();
  for (const b of w.blocks) {
    assert.equal(b.shape, 'box');
    for (const v of [b.pos.x, b.pos.y, b.pos.z, ...b.quat]) assert.ok(Number.isFinite(v), `block ${b.index}`);
    for (const v of [b.size.x, b.size.y, b.size.z]) assert.ok(v > 0 && Number.isFinite(v), `block ${b.index} size`);
    near(Math.hypot(...b.quat), 1, 1e-9, `block ${b.index} quat`);
    assert.ok(Number.isInteger(b.color) && b.color >= 0 && b.color <= 0xffffff);
  }
});

test('converter: our repeat expansion gives exactly the boxes of a naive expansion of the source patterns', () => {
  // one-to-one matching within rounding (the file keeps 6 decimals of position and 10 of quaternion)
  const w = world();
  const naive = naiveBoxes(src);
  assert.equal(w.blocks.length, naive.length, 'same number of boxes');
  const cell = (p) => p.map((v) => Math.round(v)).join(',');
  const grid = new Map();
  for (const b of w.blocks) {
    const k = cell([b.pos.x, b.pos.y, b.pos.z]);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(b);
  }
  const used = new Set();
  const same = (o, n) => {
    const l = Math.hypot(...n.quat);
    const dq = Math.abs(o.quat.reduce((acc, v, i) => acc + v * n.quat[i] / l, 0));
    return Math.abs(o.pos.x - n.pos[0]) < 1e-5 && Math.abs(o.pos.y - n.pos[1]) < 1e-5 && Math.abs(o.pos.z - n.pos[2]) < 1e-5
      && Math.abs(o.size.x - n.size[0]) < 1e-5 && Math.abs(o.size.y - n.size[1]) < 1e-5 && Math.abs(o.size.z - n.size[2]) < 1e-5
      && dq > 1 - 1e-9 && o.color === n.color;
  };
  for (const n of naive) {
    let found = null;
    for (let dx = -1; dx <= 1 && !found; dx++) for (let dy = -1; dy <= 1 && !found; dy++) for (let dz = -1; dz <= 1 && !found; dz++) {
      const k = cell([n.pos[0] + dx, n.pos[1] + dy, n.pos[2] + dz]);
      found = (grid.get(k) ?? []).find((o) => !used.has(o.index) && same(o, n)) ?? null;
    }
    assert.ok(found, `no box in the world for type ${n.typeId} at grid ${n.grid}: ${n.pos.map((v) => v.toFixed(3))}`);
    used.add(found.index);
  }
  assert.equal(used.size, w.blocks.length, 'every world box matched once');
  // and the repeat rule is doing the work
  assert.ok(def.blocks.length < w.blocks.length / 5, `${def.blocks.length} entries for ${w.blocks.length} boxes`);
});

test('converter: colours resolve from material defaults and the type\'s palette overrides', () => {
  assert.equal(resolveColor(src, 0, 1, 'Road'), 0x949494, 'palette 1 has no overrides: the default');
  assert.equal(resolveColor(src, 0, 2, 'Road'), 0x5077b2);
  assert.equal(resolveColor(src, 29, 32, 'BlockSurface'), 0x131313);
  assert.equal(resolveColor(src, 29, 38, 'BlockSurface'), 0x20244b);
  assert.equal(resolveColor(src, 130, 37, 'BlockSurface'), 0x236363);
  assert.equal(resolveColor(src, 20, 3, 'Pillar'), 0x99713d);
  const colours = new Set(world().blocks.map((b) => b.color));
  assert.ok(colours.size >= 10, `${colours.size} colours`);
});

test('converter: rebuilt roads, bank, transition and finish deck match the catalogue\'s local bounds', () => {
  const bounds = (typeId) => createStuntWorld({ id: 'p', spawn: { x: 0, y: 0, z: 0, yaw: 0 }, blocks: localBoxes(src, typeId).map((b) => ({ shape: 'box', pos: b.center, size: b.size, quat: b.quat })) }).bounds;
  for (const t of [0, 5, 159, 167]) {
    const b = bounds(t), lb = src.blockTypes[t].localBounds;
    // our barriers have square tops; the source's are inset by about 0.26 m, so the banked pieces' low edge sits up to 0.25 m wider and 0.12 m higher
    for (const [k, i] of [['x', 0], ['y', 1], ['z', 2]]) {
      near(b.min[k], lb.min[i], 0.25, `type ${t} min ${k}`);
      near(b.max[k], lb.max[i], 0.25, `type ${t} max ${k}`);
    }
  }
  const f = bounds(78), lb = src.blockTypes[78].localBounds;
  assert.deepEqual([f.min.x, f.max.x, f.min.z, f.max.z], [lb.min[0], lb.max[0], lb.min[2], lb.max[2]], '40 m x 20 m');
  near(f.max.y, ROAD.top, 1e-9, 'deck only, no gate');
  // the road's deck top is flush with the thin plane's top
  near(Math.max(...localBoxes(src, 0).map((b) => b.center[1] + b.size[1] / 2).filter((y) => y < 0.5)), src.blockTypes[25].equivalentBoxPrimitives[0].size[1], 1e-6);
  assert.ok(BANK.deg < -25 && BANK.deg > -27, 'about 26 degrees, -x edge high');
});

test('converter: the transition meets the straight road flush at one end and the banked road at the other', () => {
  // deck surface height at local (x, z) of a piece: the highest deck box top under that point
  const surface = (boxes, x, z) => {
    let best = -Infinity;
    for (const b of boxes) {
      if (b.size[1] > 0.3) continue; // decks only
      const q = b.quat ?? [0, 0, 0, 1];
      const inv = [-q[0], -q[1], -q[2], q[3]];
      // intersect the vertical line through (x, z) with the box's top face
      const n = rotateByQuat(q, [0, 1, 0]);
      const top = [0, 1, 2].map((i) => b.center[i] + n[i] * b.size[1] / 2);
      const y = top[1] - (n[0] * (x - top[0]) + n[2] * (z - top[2])) / n[1];
      const l = rotateByQuat(inv, [x - b.center[0], y - b.center[1], z - b.center[2]]);
      if (Math.abs(l[0]) <= b.size[0] / 2 + 1e-6 && Math.abs(l[2]) <= b.size[2] / 2 + 1e-6) best = Math.max(best, y);
    }
    return best;
  };
  const road = localBoxes(src, 0), bank = localBoxes(src, 159), twist = localBoxes(src, 167);
  // The transition sits one grid level (5 m) below the road it meets, with its flat end at local z = +10;
  // the banked road shares its anchor height, starting at the transition's z = -50 (its own z = +10).
  for (const x of [-5, -2, 0, 2, 5]) {
    near(surface(twist, x, 9.9) - 5, surface(road, x, -9.9), 0.02, `flat end at x = ${x}`);
    near(surface(twist, x, -49.9), surface(bank, x, 9.9), 0.02, `banked end at x = ${x}`);
  }
  // our deck against the true twisted surface (the road profile's deck top, rolled and raised as the
  // converter eases it), sampled along lines of the profile every 25 cm: exact on each lane's centre
  // line (the slabs meet there), within a few centimetres at the lane edges
  const deviation = (pxs) => {
    let worst = 0;
    for (const px of pxs) {
      for (let z = 9.8; z > -49.8; z -= 0.25) {
        const [x, y] = sweptPoint(twistFrame, px, ROAD.top, z);
        worst = Math.max(worst, Math.abs(surface(twist, x, z) - y));
      }
    }
    return worst;
  };
  const lane = ROAD.width / TWIST_STRIPS;
  const centres = Array.from({ length: TWIST_STRIPS }, (_, j) => -ROAD.width / 2 + (j + 0.5) * lane);
  const onLanes = deviation(centres);
  const anywhere = deviation(Array.from({ length: 49 }, (_, i) => -6 + i * 0.25));
  console.log(`  twist: deck off the true twisted surface by at most ${onLanes.toFixed(3)} m on the lane centre lines, ${anywhere.toFixed(3)} m anywhere`);
  assert.ok(onLanes < 0.02, `lane centres: ${onLanes}`);
  assert.ok(anywhere < 0.05, `anywhere: ${anywhere}`);
});

// ── the world ──

test('Chain reaction: the generated layout resolves; block count, bounds, spawn, finish, credit', () => {
  const w = world();
  const b = w.bounds;
  console.log(`  Chain reaction: ${w.blocks.length} blocks from ${def.blocks.length} entries; bounds x ${b.min.x.toFixed(1)}..${b.max.x.toFixed(1)}, y ${b.min.y.toFixed(1)}..${b.max.y.toFixed(1)}, z ${b.min.z.toFixed(1)}..${b.max.z.toFixed(1)}`);
  assert.equal(w.blocks.length, 4841);
  // the source's world bounds: x -80..530, y 0..305, z -150..420 (our rebuilt pieces lie inside them)
  const sb = src.map.worldGeometryBounds;
  [['x', 0], ['y', 1], ['z', 2]].forEach(([k, i]) => {
    near(b.min[k], sb.min[i], 1, `min ${k}`);
    near(b.max[k], sb.max[i], 1, `max ${k}`);
  });
  assert.equal(w.name, 'Chain reaction');
  assert.equal(w.credit, 'Layout by Zeptjan, used with permission');
  assert.doesNotMatch(`${w.name} ${w.description}`, /poly/i, 'the description does not name the other game');
  assert.ok(w.description.length > 20 && !w.description.includes('\n'));
  // spawn: the source's start, on the start road's deck, facing -z
  near(w.spawn.x, src.playerStart.worldPosition[0], 1e-6);
  near(w.spawn.z, src.playerStart.worldPosition[2], 1e-6);
  near(w.spawn.y, 200.21, 1e-9, 'top of the start deck');
  near(Math.sin(w.spawn.yaw), 0, 1e-9);
  near(Math.cos(w.spawn.yaw), -1, 1e-9);
  // finish: where the source says, a 38.25 x 3.8 x 2 m box turned a quarter about y
  const t = src.triggers[0];
  assert.deepEqual(w.finish.pos, { x: t.worldCenter[0], y: t.worldCenter[1], z: t.worldCenter[2] });
  assert.deepEqual(w.finish.size, { x: 38.25, y: 3.8, z: 2 });
  t.quaternionXYZW.forEach((v, i) => near(w.finish.quat[i], v, 1e-9));
  // across the platform (world z), 2 m thick along world x, its bottom between the deck and the car's centre
  const across = rotateByQuat(w.finish.quat, [1, 0, 0]);
  near(Math.abs(across[2]), 1, 1e-9);
  const bottom = w.finish.pos.y - w.finish.size.y / 2;
  assert.ok(bottom > LAYOUT.finishDecks.top && bottom < LAYOUT.finishDecks.top + 0.4, `finish bottom ${bottom}`);
  assert.ok(w.medals.gold < w.medals.silver && w.medals.silver < w.medals.bronze);
});

test('Chain reaction as listed (third): every block of the generated layout unchanged, then exactly our three pads', () => {
  assert.equal(WORLDS[2].id, 'chain-reaction');
  assert.equal(WORLDS[2], full);
  // the def: the layout's entries first, the same objects, then the pads
  assert.equal(full.blocks.length, def.blocks.length + 3);
  full.blocks.slice(0, def.blocks.length).forEach((b, i) => assert.equal(b, def.blocks[i], `entry ${i}`));
  assert.deepEqual(full.blocks.slice(def.blocks.length), PADS);
  // resolved: the layout's 4,841 boxes exactly as the layout alone resolves them, then three pads
  const lw = world(), fw = fullWorld();
  assert.equal(fw.blocks.length, lw.blocks.length + 3);
  assert.deepEqual(fw.blocks.slice(0, lw.blocks.length), lw.blocks);
  const pads = fw.blocks.slice(lw.blocks.length);
  assert.ok(lw.blocks.every((b) => b.launch === undefined), 'the layout has no launch blocks');
  assert.ok(pads.every((b) => b.launch !== undefined && b.bounce === undefined));
  assert.equal(fw.blocks.filter((b) => b.launch).length, 3);
  // the rest of the def: same spawn, finish, credit and name; version bumped; the description mentions the pads
  for (const k of ['id', 'name', 'spawn', 'finish', 'credit']) assert.deepEqual(full[k], def[k], k);
  assert.equal(fw.credit, 'Layout by Zeptjan, used with permission');
  assert.equal(full.version, def.version + 1);
  assert.match(full.description, /launch pads/i);
  assert.ok(full.description.length > 20 && !full.description.includes('\n'));
  assert.doesNotMatch(`${full.name} ${full.description}`, /poly/i);
  assert.deepEqual(fw.bounds, lw.bounds, 'the pads lie inside the layout\'s bounds');
});

test('Chain reaction: the three pads are thin, wide, one colour of our own, on the route\'s surfaces, with the documented launches', () => {
  const fw = fullWorld();
  const pads = fw.blocks.slice(-3);
  const palette = new Set(world().blocks.map((b) => b.color));
  assert.equal(new Set(pads.map((b) => b.color)).size, 1, 'one colour');
  assert.ok(!palette.has(pads[0].color), 'not in the imported palette');
  // widths across the route against the surface's: the bank and the road 12 of 12.5 m between their barriers, the strip 19 of 20 m
  const [p1, p2, p3] = pads;
  for (const p of pads) near(p.size.y, 0.1, 1e-9, 'thin');
  assert.ok(p1.size.x >= 12 && p3.size.x >= 12 && p2.size.z >= 19);
  // each lies on its surface: the pad's underside on the deck's top, the same tilt
  const surfaceUnder = (p) => {
    const up = rotateByQuat(p.quat, [0, 1, 0]);
    const below = { x: p.pos.x - up[0] * 0.1, y: p.pos.y - up[1] * 0.1, z: p.pos.z - up[2] * 0.1 };
    return world().blocks.find((b) => {
      const inv = [-b.quat[0], -b.quat[1], -b.quat[2], b.quat[3]];
      const l = rotateByQuat(inv, [below.x - b.pos.x, below.y - b.pos.y, below.z - b.pos.z]);
      return Math.abs(l[0]) <= b.size.x / 2 && Math.abs(l[1]) <= b.size.y / 2 && Math.abs(l[2]) <= b.size.z / 2 && b.size.y < 0.3;
    });
  };
  for (const p of pads) {
    const deck = surfaceUnder(p);
    assert.ok(deck, `a deck under pad ${p.index}`);
    const up = rotateByQuat(p.quat, [0, 1, 0]);
    const deckUp = rotateByQuat(deck.quat, [0, 1, 0]);
    near(up[0] * deckUp[0] + up[1] * deckUp[1] + up[2] * deckUp[2], 1, 1e-9, 'tilted with the deck');
    // the pad's bottom face on the deck's top face
    const gap = (p.pos.x - deck.pos.x) * up[0] + (p.pos.y - deck.pos.y) * up[1] + (p.pos.z - deck.pos.z) * up[2] - (p.size.y + deck.size.y) / 2;
    near(gap, 0, 2e-3, `pad ${p.index} sits on block ${deck.index}`);
  }
  // pad 1 on the banked road, before the plank's end face (z = -50); pad 3 on the north road
  assert.ok(p1.pos.z + p1.size.z / 2 < -30 && p1.pos.z - p1.size.z / 2 > LAYOUT.bankEndZ + 5);
  assert.ok(p2.pos.x + p2.size.x / 2 < LAYOUT.stripBeam.x0, 'pad 2 ends before the beam starts');
  assert.ok(p3.pos.z + p3.size.z / 2 < LAYOUT.northRoad.z1);
  // the launch velocities, in world axes
  pads.forEach((p, i) => ['x', 'y', 'z'].forEach((k, j) => near(p.launch[k], PAD_LAUNCH[i][j], 1e-5, `pad ${i + 1} launch ${k}`)));
});

test('Chain reaction: the car settles on the start deck and stays still', async () => {
  const s = await sessionAt(full, full.spawn);
  run(s, TICK_HZ * 2);
  const before = { ...s.car.pos };
  run(s, TICK_HZ);
  const c = s.car;
  // (the car state reports about -0.03 m/s of vertical velocity at rest on any deck, the playground's too; the position does not move)
  assert.ok(Math.hypot(c.pos.x - before.x, c.pos.y - before.y, c.pos.z - before.z) < 0.002, 'still over the last second');
  console.log(`  at rest: (${c.pos.x.toFixed(3)}, ${c.pos.y.toFixed(3)}, ${c.pos.z.toFixed(3)}), ${c.wheelsOnGround} wheels, ground ${c.groundY.toFixed(3)}`);
  near(c.pos.y, 200.21, 0.05, 'on the deck');
  near(c.pos.x, def.spawn.x, 0.02);
  near(c.pos.z, def.spawn.z, 0.02);
  assert.equal(c.wheelsOnGround, 4);
  assert.ok(Math.hypot(c.vel.x, c.vel.z) < 0.01);
  assert.equal(c.flipped, false);
  near(c.groundY, 200.21, 0.02);
  s.dispose();
});

test('Chain reaction: the start road, the twist and the bank can be driven flat out', async () => {
  const r = await driveStage(stages()[0]);
  console.log(`  start road onto the bank: ${r.time.toFixed(1)} s, ${r.car.speed.toFixed(1)} m/s, roll ${r.car.roll.toFixed(2)} rad`);
  assert.ok(r.reached, 'reached the bank on its wheels');
  near(r.car.roll, -BANK.deg * Math.PI / 180, 0.05, 'rolled with the bank');
  assert.ok(r.car.speed > 45);
});

test('Chain reaction: stage by stage with the standard car, the pads carrying it across the three links (see test/helpers/stunt-chain.mjs)', async () => {
  for (const st of stages()) {
    const r = await driveStage(st);
    const c = r.car;
    console.log(`  ${st.name}: ${r.reached ? 'completes' : 'cannot'} (${c.pos.x.toFixed(1)}, ${c.pos.y.toFixed(1)}, ${c.pos.z.toFixed(1)}), ${r.launches} launch(es)`);
    assert.equal(r.reached ? 'completes' : 'fails', st.expect, st.name);
    assert.equal(r.launches, st.launches, `${st.name}: pads fired`);
    for (const v of [c.pos.x, c.pos.y, c.pos.z, c.vel.x, c.vel.y, c.vel.z]) assert.ok(Number.isFinite(v));
  }
});

test('Chain reaction without our pads (the generated layout alone): the three links cannot be crossed', async () => {
  for (const st of layoutStages()) {
    const r = await driveStage(st, { def });
    console.log(`  ${st.name}: ${r.reached ? 'completes' : 'cannot'}`);
    assert.equal(r.reached ? 'completes' : 'fails', st.expect, `${st.name}: ${st.why}`);
  }
});

test('Chain reaction without our pads: a tuned car (power 25, top speed 5) clears the 30 m gap but cannot stay on the far deck', async () => {
  const r = await driveStage(layoutStages()[2], { tuning: GAP_TUNING, def });
  assert.ok(r.arrived, 'lands on the east deck');
  assert.ok(!r.reached, 'and runs off it');
});

for (const link of links()) {
  test(`Chain reaction, ${link.name}: every arrival (lanes, a crawl to top speed, crooked, dropped on the pad) lands on the target and stays there, with no air control and with clumsy air control`, async () => {
    const cases = await checkLink(link);
    const bad = cases.filter((x) => !x.result.ok);
    const flights = cases.filter((x) => x.result.landing);
    const span = (k) => `${Math.min(...flights.map(k)).toFixed(1)}..${Math.max(...flights.map(k)).toFixed(1)}`;
    console.log(`  ${link.name}: ${cases.length - bad.length} of ${cases.length}; flight ${span((x) => x.result.landing.time)} s, apex ${span((x) => x.result.apex - x.result.launch.y)} m, landing ${span((x) => x.result.landing.hspeed)} m/s across, ${span((x) => x.result.landing.vspeed)} m/s down`);
    assert.deepEqual(bad.map((x) => ({ ...x, result: undefined })), [], 'arrivals that did not end on the target');
    // the flight is the pad's whatever the arrival: with no air control, the same launch velocity and the same flight time
    const calm = cases.filter((x) => x.air === 'none');
    const v0 = calm[0].result.launch.vel;
    for (const x of calm) {
      assert.equal(x.result.launches, 1);
      near(x.result.landing.time, calm[0].result.landing.time, 0.4, 'flight time');
      for (const k of ['x', 'z']) near(x.result.launch.vel[k], v0[k], 0.2, `launch velocity ${k}`);
    }
  });
}

// ── the reference run ──

test('Chain reaction: the reference script finishes through all three pads, is deterministic and produces the fixture; a faster line exists', async () => {
  const a = await driveChain(CHAIN_SCRIPT);
  const b = await driveChain(CHAIN_SCRIPT);
  assert.deepEqual(a.run, b.run);
  assert.equal(a.launches, 3, 'all three pads');
  assert.ok(a.run.time !== null, 'finishes');
  assert.deepEqual(a.run, fixture(), `The reference script no longer produces the fixture. Fix the regression, or bump STUNT_SIM_VERSION (or the world's version) and run: ${REGENERATE_RUN}`);
  const fast = await driveChain(CHAIN_FAST_SCRIPT);
  console.log(`  reference ${a.run.time.toFixed(3)} s, fast ${fast.run.time?.toFixed(3)} s`);
  assert.ok(fast.run.time !== null && fast.run.time < a.run.time);
  assert.equal(replayRun(fullWorld(), fast.run).time, fast.run.time);
});

test('fixture: the Chain reaction reference run replays to exactly its recorded time (guards against physics changes); medals from it', async () => {
  await loadPhysics();
  const w = fullWorld();
  const ref = fixture();
  assert.equal(ref.worldId, 'chain-reaction');
  const stale = `the fixture is for world version ${ref.worldVersion} / sim version ${ref.simVersion}, but Chain reaction is at version ${w.version} and STUNT_SIM_VERSION is ${STUNT_SIM_VERSION}. Regenerate it: ${REGENERATE_RUN}`;
  assert.equal(ref.worldVersion, w.version, stale);
  assert.equal(ref.simVersion, STUNT_SIM_VERSION, stale);
  assert.equal(ref.timed, true);
  const rep = replayRun(w, ref);
  assert.ok(
    rep.finished && rep.time === ref.time,
    `The Chain reaction reference run no longer reproduces: recorded ${ref.time} s, replayed ${rep.finished ? `${rep.time} s` : 'no finish'}.\n` +
      'Something changed how the stunt car moves or the world. If that was not intended, fix the regression.\n' +
      `If it was intended, bump STUNT_SIM_VERSION (physics) or the world's version (geometry), regenerate: ${REGENERATE_RUN}, and re-derive the medals.`,
  );
  assert.deepEqual(w.medals, medalsFrom(ref.time), 'medals: gold -15 %, silver -5 %, bronze +15 % of the reference, to 0.1 s');
  console.log(`  reference ${ref.time.toFixed(3)} s; medals gold ${w.medals.gold}, silver ${w.medals.silver}, bronze ${w.medals.bronze}`);
});

test('Chain reaction: off the end of the bank, a 200 m fall to the plain stays finite and the car drives away', async () => {
  // from the bank end on its high side, off the end at speed (the layout without our pads: pad 1 lies here)
  const s = await sessionAt(def, { x: -2.5, y: 201.4, z: -40, yaw: Math.PI });
  const ev = [];
  let maxFall = 0;
  const t = runUntil(s, (x) => x.car.pos.y < 2 && x.car.grounded, (i, x) => {
    maxFall = Math.max(maxFall, -x.car.vel.y);
    return x.car.pos.z > -50 ? input({ throttle: 1 }) : NONE;
  }, TICK_HZ * 20, ev);
  assert.ok(t > 0, 'reached the plain');
  run(s, TICK_HZ * 3, NONE);
  let righted = 0;
  if (s.car.flipped) righted = runUntil(s, (x) => !x.car.flipped && x.car.wheelsOnGround === 4, FULL, TICK_HZ * 5);
  run(s, TICK_HZ);
  const p0 = { ...s.car.pos };
  run(s, TICK_HZ * 4, FULL);
  const c = s.car;
  for (const v of [c.pos.x, c.pos.y, c.pos.z, c.vel.x, c.vel.y, c.vel.z, c.yaw, c.pitch, c.roll, c.speed]) assert.ok(Number.isFinite(v));
  const moved = Math.hypot(c.pos.x - p0.x, c.pos.z - p0.z);
  console.log(`  fell 200 m (${(t * DT).toFixed(1)} s, ${maxFall.toFixed(0)} m/s at the plain)${righted ? `, righted in ${(righted * DT).toFixed(1)} s` : ''}, then drove ${moved.toFixed(0)} m in 4 s`);
  assert.ok(Math.abs(c.pos.y) < 0.2, `on the plain: ${c.pos.y}`);
  assert.equal(c.flipped, false);
  assert.ok(moved > 30);
  s.dispose();
});

test('performance in Chain reaction: build, respawn, and the per-tick cost driving on it', async () => {
  await loadPhysics();
  const t0 = performance.now();
  const w = fullWorld();
  const resolveMs = performance.now() - t0;
  const s = createStuntSession(w);
  const build = performance.now() - t0;
  // the first stage's recorded inputs: down the start road, through the twist and onto the bank at ~50 m/s (just short of pad 1)
  const inputs = decodeInputs((await driveStage(stages()[0])).run.inputs);
  const t1 = performance.now();
  for (const inp of inputs) s.step(inp);
  const perTick = (performance.now() - t1) / inputs.length;
  assert.ok(s.car.pos.z < -30, 'drove the same path');
  const t2 = performance.now();
  s.respawn();
  const respawnMs = performance.now() - t2;
  s.dispose();
  console.log(`  Chain reaction (${w.blocks.length} blocks): resolve ${resolveMs.toFixed(0)} ms, build ${build.toFixed(0)} ms, ${perTick.toFixed(3)} ms per tick over ${inputs.length} ticks, respawn ${respawnMs.toFixed(0)} ms`);
  assert.ok(perTick < 0.6, `${perTick} ms per tick`);
  assert.ok(build < 1500 && respawnMs < 300);
});
