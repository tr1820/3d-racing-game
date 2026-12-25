// Converts an imported track layout (a readable map JSON: placement patterns,
// a block catalogue, orientations, a palette, the player start and a finish
// trigger) into a stunt world data file in our format (a StuntWorldDef, see
// the STUNT MODE section of src/contracts.d.ts).
//
//   node tools/import-map.mjs <source.json> <output.js>
//   node tools/import-map.mjs new-map/Chain-reaction-for-Claude.json src/stunt/worlds/chain-reaction.js
//
// A Node script run by hand; nothing under src/ imports it. Deterministic: the
// same source gives a byte-identical file.
//
// What is imported: where each piece sits and how it is turned, piece sizes,
// colours, the start and the finish trigger. Every piece is rebuilt from our
// box blocks:
// - box-shaped types: one box per entry of the catalogue's
//   equivalentBoxPrimitives (local centre rotated by the placement, plus the
//   grid anchor times the grid step);
// - straight roads (and the start road): a deck 13.13 m wide, 20 m long, top
//   at local y = 0.21, and two low barriers 0.3 m wide rising to y = 0.94;
// - the banked straight road: the same profile rolled about the road's centre
//   line (BANK below, fitted to the catalogue's local bounds);
// - the straight-to-banked transition: the profile swept from flat (local +z
//   end, flush with the straight road) to the bank (local -z end, flush with
//   the banked road), roll and height eased smoothly, in TWIST_SLABS short
//   slabs, each cut into TWIST_STRIPS lanes that follow their own rise;
// - the wide finish platform: its 40 m x 20 m deck only (no gate; our finish
//   marker is drawn from the finish box).
//
// Compact output: a placement pattern's axes are split into arithmetic runs
// and each run combination becomes one BlockDef with a nested `repeat`.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { createStuntWorld } from '../src/stunt/world.js';

// ── world metadata for the maps this converter knows (by source map name) ──

/**
 * Medals are required whenever a world has a finish. The standard car cannot
 * complete this layout (see test/helpers/stunt-chain.mjs), so there is no
 * reference run and these are PLACEHOLDERS: an estimated 33.0 s for a clean
 * run, from the stages our car can drive, timed from a standing start (start
 * road and twist 13.2 s; the decks and strip 9.2 s, the north road 10.3 s,
 * the finish platform 2.7 s, which a car arriving at speed would do in about
 * 6, 6 and 1.5 s) plus about 6 s in the air for the three jumps it cannot
 * make; then the usual rule (gold -15%, silver -5%, bronze +15%, to 0.1 s).
 */
const META = {
  'Chain reaction': {
    id: 'chain-reaction',
    name: 'Chain reaction',
    description: 'A long road 200 m up twists into a bank, then wide decks, narrow beams and big gaps lead to a finish platform 30 m higher.',
    credit: 'Layout by Zeptjan, used with permission',
    version: 1,
    medals: { gold: 28.1, silver: 31.4, bronze: 38 },
    medalsNote: [
      'Medals: PLACEHOLDERS, not from a reference run (the standard car cannot',
      'complete this layout); an estimate of 33 s for a clean run. See the converter.',
    ],
  },
};

// ── rebuilt road profiles (local frame of the piece, metres) ──

/** Road deck: 13.13 m wide, top at local y = 0.21 (flush with the thin plane's top). */
export const ROAD = { width: 13.13, top: 0.21, barrierWidth: 0.3, barrierTop: 0.94 };

/**
 * The banked straight road's roll, fitted to its catalogue bounds
 * (x -5.874..6.108, y 2.063..8.563): the flat road profile (deck corners at
 * x = +-6.567, y = 0; barrier tops at y = 0.942, their outer edges inset by d)
 * rolled about local z by `deg` and shifted by (x, y) reproduces both spans
 * exactly with deg = 26.04 and d = 0.258 (a barrier whose top is narrower than
 * its foot), and puts the deck's bottom centre line at (0.027, 4.946). The
 * -x edge is the high one. (The brief's reading was about 25.5 degrees with
 * the centre line at about 4.9: close.)
 */
export const BANK = { deg: -26.04, x: 0.027, y: 4.946 };

/**
 * The transition: the road profile swept from flat (local z = +10, deck
 * bottom at y = 5: one grid level up, flush with the next straight road) to
 * BANK (local z = -50, flush with the banked road), roll and height eased
 * with a smoothstep. TWIST_SLABS pieces along, the deck cut into TWIST_STRIPS
 * lanes across, each lane pitched to follow its own rise, so the surface has
 * no steps along a lane's centre line and at most a few centimetres at a
 * lane's edges.
 */
export const TWIST_SLABS = 12;
export const TWIST_STRIPS = 6;
const TWIST = { zFlat: 10, zBank: -50, flatY: 5, overlap: 0.1 };

/** Main material of each catalogue box type (one colour per box). */
const BOX_MATERIAL = { 20: 'Pillar', 22: 'Pillar', 25: 'Road', 29: 'BlockSurface', 130: 'BlockSurface', 133: 'BlockSurface' };

/** Piece types rebuilt here instead of from equivalentBoxPrimitives. */
const ROAD_TYPES = new Set([0, 5]);
const BANK_TYPE = 159;
const TWIST_TYPE = 167;
const FINISH_TYPE = 78;

// ── small maths ──

const r6 = (v) => { const n = Math.round(v * 1e6) / 1e6; return n === 0 ? 0 : n; };
const r10 = (v) => { const n = Math.round(v * 1e10) / 1e10; return n === 0 ? 0 : n; };

/** Hamilton product a * b of quaternions [x, y, z, w]. */
function qmul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

/** basisColumns applied to a local vector: B[0]*x + B[1]*y + B[2]*z (exact for the integer bases). */
const applyBasis = (B, v) => [0, 1, 2].map((i) => B[0][i] * v[0] + B[1][i] * v[1] + B[2][i] * v[2]);

const smoothstep = (u) => u * u * (3 - 2 * u);
const isIdentity = (q) => q[0] === 0 && q[1] === 0 && q[2] === 0 && q[3] === 1;

const hexColor = (s) => {
  if (!/^#[0-9a-fA-F]{6}$/.test(s)) throw new Error(`bad colour ${JSON.stringify(s)}`);
  return parseInt(s.slice(1), 16);
};

// ── source decoding ──

/** One axis of a pattern: an explicit list (kept as is, gaps and all) or { start, step, count }. */
export function axisValues(a) {
  if (Array.isArray(a)) return a.slice();
  if (a && Number.isInteger(a.count) && a.count >= 1) return Array.from({ length: a.count }, (_, i) => a.start + a.step * i);
  throw new Error(`bad axis ${JSON.stringify(a)}`);
}

/**
 * Every placement, in pattern order, each pattern's Cartesian product with x
 * outermost and z fastest: { pattern, typeId, rotation, axis, paletteId, startOrder, grid }.
 */
export function expandPlacements(src) {
  const order = src.placements.propertyOrder;
  const idx = (k) => { const i = order.indexOf(k); if (i < 0) throw new Error(`no ${k} in propertyOrder`); return i; };
  const [iType, iRot, iAxis, iPal, iStart] = ['typeId', 'rotation', 'axis', 'paletteId', 'startOrder'].map(idx);
  const out = [];
  src.placements.patterns.forEach((p, pattern) => {
    const pr = p.properties;
    const [X, Y, Z] = p.axes.map(axisValues);
    for (const x of X) for (const y of Y) for (const z of Z) {
      out.push({ pattern, typeId: pr[iType], rotation: pr[iRot], axis: pr[iAxis], paletteId: pr[iPal], startOrder: pr[iStart], grid: [x, y, z] });
    }
  });
  return out;
}

/** Split a list of numbers (in its given order) into maximal arithmetic runs: [{ start, step, count }]. */
export function arithmeticRuns(list) {
  const runs = [];
  let i = 0;
  while (i < list.length) {
    if (i + 1 < list.length) {
      const step = list[i + 1] - list[i];
      let j = i + 1;
      while (j + 1 < list.length && list[j + 1] - list[j] === step) j++;
      if (step !== 0) { runs.push({ start: list[i], step, count: j - i + 1 }); i = j + 1; continue; }
    }
    runs.push({ start: list[i], step: 0, count: 1 });
    i++;
  }
  return runs;
}

/** A pattern axis as runs: a range stays one run; a list is split into arithmetic runs. */
const axisRuns = (a) => (Array.isArray(a) ? arithmeticRuns(a) : [{ start: a.start, step: a.step, count: a.count }]);

/** The colour of `material` for a piece type and palette id: material defaults, then the type's overrides. */
export function resolveColor(src, typeId, paletteId, material) {
  const over = src.blockTypes[String(typeId)].materialOverridesByPaletteId?.[String(paletteId)] ?? {};
  const hex = over[material] ?? src.materialDefaultsSrgb[material];
  if (!hex) throw new Error(`no colour for material ${material} (type ${typeId}, palette ${paletteId})`);
  return hexColor(hex);
}

/** The road profile's boxes (deck and two barriers) for a slab of length `len` centred on z = 0, in the profile frame. */
function roadProfile(len) {
  const { width, top, barrierWidth: bw, barrierTop } = ROAD;
  const bx = width / 2 - bw / 2;
  const bh = barrierTop - top;
  return [
    { center: [0, top / 2, 0], size: [width, top, len], material: 'Road' },
    { center: [-bx, top + bh / 2, 0], size: [bw, bh, len], material: 'RoadBarrier' },
    { center: [bx, top + bh / 2, 0], size: [bw, bh, len], material: 'RoadBarrier' },
  ];
}

/** Quaternion [x, y, z, w] of the rotation whose matrix has columns a, b, c (orthonormal, right-handed). */
function quatFromColumns(a, b, c) {
  const [m00, m10, m20] = a, [m01, m11, m21] = b, [m02, m12, m22] = c;
  const tr = m00 + m11 + m22;
  let q;
  if (tr > 0) {
    const k = 0.5 / Math.sqrt(tr + 1);
    q = [(m21 - m12) * k, (m02 - m20) * k, (m10 - m01) * k, 0.25 / k];
  } else if (m00 > m11 && m00 > m22) {
    const k = 2 * Math.sqrt(1 + m00 - m11 - m22);
    q = [0.25 * k, (m01 + m10) / k, (m02 + m20) / k, (m21 - m12) / k];
  } else if (m11 > m22) {
    const k = 2 * Math.sqrt(1 + m11 - m00 - m22);
    q = [(m01 + m10) / k, 0.25 * k, (m12 + m21) / k, (m02 - m20) / k];
  } else {
    const k = 2 * Math.sqrt(1 + m22 - m00 - m11);
    q = [(m02 + m20) / k, (m12 + m21) / k, 0.25 * k, (m10 - m01) / k];
  }
  const l = Math.hypot(...q);
  return q.map((v) => v / l);
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };

/**
 * The road profile swept along local z with a roll that may vary: frameAt(z)
 * gives { roll (rad), x, y } (the profile's origin, the deck's bottom centre
 * line). A profile point (px, py) at z lies at (x + px cos r - py sin r,
 * y + px sin r + py cos r, z).
 */
export function sweptPoint(frameAt, px, py, z) {
  const f = frameAt(z);
  const c = Math.cos(f.roll), s = Math.sin(f.roll);
  return [f.x + px * c - py * s, f.y + px * s + py * c, z];
}

/**
 * One box following the swept profile over profile x0..x1, y0..y1 and local
 * z from za to zb: its centre line passes exactly through the profile's
 * centre point at both ends (so consecutive boxes along z meet there with no
 * step), its long axis runs from one to the other (it is pitched to follow a
 * rising or falling edge) and it is rolled to the profile's roll halfway.
 * `overlap` (m) lengthens it so neighbours along z leave no gap.
 */
function sweptBox(frameAt, x0, x1, y0, y1, za, zb, material, overlap) {
  const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
  // the box's long axis points toward +z, so its up axis is the profile's up
  const A = sweptPoint(frameAt, xm, ym, Math.min(za, zb)), B = sweptPoint(frameAt, xm, ym, Math.max(za, zb));
  const tz = unit(sub(B, A));
  const r = frameAt((za + zb) / 2).roll;
  const across = [Math.cos(r), Math.sin(r), 0];
  const tx = unit(sub(across, tz.map((v) => v * dot(across, tz))));
  const n = cross(tz, tx);
  return {
    center: [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2],
    size: [x1 - x0, y1 - y0, Math.hypot(...sub(B, A)) + overlap],
    quat: quatFromColumns(tx, n, tz),
    material,
  };
}

/**
 * The road profile swept from local z = z0 to z1 in `slabs` pieces along z;
 * the deck is cut into `strips` lanes across so each lane can follow its own
 * rise; the two barriers follow the edges.
 */
function sweptRoad(frameAt, z0, z1, slabs, strips, overlap) {
  const { width, top, barrierWidth: bw, barrierTop } = ROAD;
  const out = [];
  const len = (z1 - z0) / slabs;
  const lane = width / strips;
  for (let k = 0; k < slabs; k++) {
    const za = z0 + k * len, zb = za + len;
    for (let j = 0; j < strips; j++) {
      const x0 = -width / 2 + j * lane;
      // lanes overlap their neighbours by 10 cm: each is pitched and yawed a little differently, so
      // with a tighter fit hairline cracks open at their corners
      out.push(sweptBox(frameAt, x0 - (j > 0 ? 0.05 : 0), x0 + lane + (j < strips - 1 ? 0.05 : 0), 0, top, za, zb, 'Road', overlap));
    }
    out.push(sweptBox(frameAt, -width / 2, -width / 2 + bw, top, barrierTop, za, zb, 'RoadBarrier', overlap));
    out.push(sweptBox(frameAt, width / 2 - bw, width / 2, top, barrierTop, za, zb, 'RoadBarrier', overlap));
  }
  return out;
}

/** The transition's profile frame at local z: smoothstep from flat (zFlat) to BANK (zBank). */
export function twistFrame(z) {
  const u = Math.min(1, Math.max(0, (TWIST.zFlat - z) / (TWIST.zFlat - TWIST.zBank)));
  const s = smoothstep(u);
  return { roll: s * BANK.deg * Math.PI / 180, x: s * BANK.x, y: TWIST.flatY + s * (BANK.y - TWIST.flatY) };
}

const bankFrame = () => ({ roll: BANK.deg * Math.PI / 180, x: BANK.x, y: BANK.y });

/**
 * The boxes of one piece type in the piece's local frame:
 * [{ center, size, material, quat? }] (quat: the box's own rotation in that frame).
 */
export function localBoxes(src, typeId) {
  const bt = src.blockTypes[String(typeId)];
  if (!bt) throw new Error(`unknown piece type ${typeId}`);
  if (ROAD_TYPES.has(typeId)) return roadProfile(20);
  if (typeId === BANK_TYPE) return sweptRoad(bankFrame, 10, -10, 1, 1, 0);
  if (typeId === TWIST_TYPE) return sweptRoad(twistFrame, TWIST.zFlat, TWIST.zBank, TWIST_SLABS, TWIST_STRIPS, TWIST.overlap);
  if (typeId === FINISH_TYPE) {
    const lb = bt.localBounds;
    const w = lb.max[0] - lb.min[0], l = lb.max[2] - lb.min[2];
    return [{ center: [(lb.min[0] + lb.max[0]) / 2, ROAD.top / 2, (lb.min[2] + lb.max[2]) / 2], size: [w, ROAD.top, l], material: 'Road' }];
  }
  const prims = bt.equivalentBoxPrimitives;
  if (!prims) throw new Error(`piece type ${typeId} (${bt.name}) has no box equivalent and no rebuild rule`);
  const material = BOX_MATERIAL[typeId];
  if (!material) throw new Error(`no material chosen for piece type ${typeId}`);
  return prims.map((p) => ({ center: p.center.slice(), size: p.size.slice(), material }));
}

/** Orientation of a placement: { quat, basis }. */
function orientationOf(src, rotation, axis) {
  const o = src.orientations[`${rotation},${axis}`];
  if (!o) throw new Error(`no orientation ${rotation},${axis}`);
  return { quat: o.quaternionXYZW.slice(), basis: o.basisColumns };
}

/** One local box placed at a grid anchor: { pos, size, quat } in world metres (unrounded). */
function placeBox(box, o, grid, step) {
  const c = applyBasis(o.basis, box.center);
  const pos = [0, 1, 2].map((i) => grid[i] * step + c[i]);
  const quat = box.quat ? qmul(o.quat, box.quat) : o.quat.slice();
  return { pos, size: box.size.slice(), quat };
}

/** Every box of every placement, one by one (no repeat): the reference the compact output must reproduce. */
export function naiveBoxes(src) {
  const step = src.coordinates.gridStep;
  const out = [];
  for (const p of expandPlacements(src)) {
    const o = orientationOf(src, p.rotation, p.axis);
    for (const b of localBoxes(src, p.typeId)) {
      out.push({ typeId: p.typeId, grid: p.grid, ...placeBox(b, o, p.grid, step), color: resolveColor(src, p.typeId, p.paletteId, b.material) });
    }
  }
  return out;
}

/** A BlockDef from a placed box, rounded for the file. */
function blockDef(placed, color, repeat) {
  const d = { shape: 'box', pos: placed.pos.map(r6), size: placed.size.map(r6) };
  const q = placed.quat.map(r10);
  if (!isIdentity(q)) d.quat = q;
  d.color = color;
  if (repeat.length) d.repeat = repeat;
  return d;
}

/**
 * Convert a parsed source map. Returns { def, entries, summary } where
 * entries = [{ comment, block }] in file order (def.blocks is the blocks).
 */
export function convertMap(src, meta = META[src.map?.name]) {
  if (!meta) throw new Error(`no world metadata for map ${JSON.stringify(src.map?.name)}; add it to META in tools/import-map.mjs`);
  const step = src.coordinates.gridStep;
  const entries = [];
  const typeCounts = {};
  let placements = 0;
  src.placements.patterns.forEach((p, pattern) => {
    const [typeId, rotation, axis, paletteId] = p.properties;
    const o = orientationOf(src, rotation, axis);
    const boxes = localBoxes(src, typeId);
    const [rx, ry, rz] = p.axes.map(axisRuns);
    const n = p.axes.map((a) => axisValues(a).length).reduce((a, b) => a * b, 1);
    placements += n;
    typeCounts[typeId] = (typeCounts[typeId] ?? 0) + n;
    const name = src.blockTypes[String(typeId)].name;
    let first = true;
    for (const ax of rx) for (const ay of ry) for (const az of rz) {
      const repeat = [];
      [ax, ay, az].forEach((r, i) => {
        if (r.count > 1) { const s = [0, 0, 0]; s[i] = r6(r.step * step); repeat.push({ count: r.count, step: s }); }
      });
      for (const b of boxes) {
        const placed = placeBox(b, o, [ax.start, ay.start, az.start], step);
        entries.push({
          comment: first ? `pattern ${pattern}: ${name} (type ${typeId}), palette ${paletteId}, ${n} placement${n === 1 ? '' : 's'}` : null,
          block: blockDef(placed, resolveColor(src, typeId, paletteId, b.material), repeat),
        });
        first = false;
      }
    }
  });

  // spawn: the source start, standing on the start piece's deck
  const ps = src.playerStart;
  const startBlock = ps.sourceStartBlocks?.[0];
  if (!startBlock) throw new Error('no start block');
  const sp = expandPlacements(src).find((p) => p.typeId === startBlock.partId && p.grid.every((v, i) => v === startBlock.gridAnchor[i]));
  if (!sp) throw new Error('the start block is not among the placements');
  const deck = localBoxes(src, sp.typeId)[0];
  const deckTop = placeBox({ center: [0, deck.center[1] + deck.size[1] / 2, 0], size: [0, 0, 0] }, orientationOf(src, sp.rotation, sp.axis), sp.grid, step).pos[1];
  const [fx, , fz] = ps.forwardDirection;
  const spawn = { x: r6(ps.worldPosition[0]), y: r6(deckTop), z: r6(ps.worldPosition[2]), yaw: r10(Math.atan2(fx, fz)) };

  // finish: the source's single finish trigger, as given (our finish test sweeps
  // the car's path each tick, so its 2 m depth cannot be skipped; its bottom is
  // 0.09 m above the platform deck and the car's centre rides about 0.45 m up)
  const trig = (src.triggers ?? []).filter((t) => t.type === 'finish');
  if (trig.length !== 1) throw new Error(`expected one finish trigger, found ${trig.length}`);
  const t = trig[0];
  const finish = { pos: t.worldCenter.map(r6), size: t.localSize.map(r6), quat: t.quaternionXYZW.map(r10) };

  const def = {
    id: meta.id,
    name: meta.name,
    description: meta.description,
    credit: meta.credit,
    version: meta.version,
    spawn,
    finish,
    medals: { ...meta.medals },
    blocks: entries.map((e) => e.block),
  };
  const world = createStuntWorld(def);
  const summary = { placements, typeCounts, boxes: world.blocks.length, entries: def.blocks.length, bounds: world.bounds, spawn, finish };
  return { def, entries, summary, meta };
}

// ── output ──

const fmtNum = (v) => String(v);
const fmtArr = (a) => `[${a.map(fmtNum).join(', ')}]`;
const fmtColor = (c) => `0x${c.toString(16).padStart(6, '0')}`;

function fmtBlock(b) {
  const parts = [`shape: '${b.shape}'`, `pos: ${fmtArr(b.pos)}`, `size: ${fmtArr(b.size)}`];
  if (b.quat) parts.push(`quat: ${fmtArr(b.quat)}`);
  parts.push(`color: ${fmtColor(b.color)}`);
  if (b.repeat) parts.push(`repeat: [${b.repeat.map((r) => `{ count: ${r.count}, step: ${fmtArr(r.step)} }`).join(', ')}]`);
  return `{ ${parts.join(', ')} }`;
}

/** Repository-relative path with forward slashes. */
const repoRel = (p) => path.relative(path.resolve(fileURLToPath(new URL('..', import.meta.url))), path.resolve(p)).split(path.sep).join('/');

/** The world module's text. */
export function renderModule(src, conv, inPath, outPath) {
  const { def, entries, summary } = conv;
  const cmd = `node tools/import-map.mjs ${repoRel(inPath)} ${repoRel(outPath)}`;
  const types = Object.keys(summary.typeCounts).map(Number).sort((a, b) => a - b)
    .map((k) => `//   ${String(summary.typeCounts[k]).padStart(5)}  ${src.blockTypes[String(k)].name} (type ${k})`);
  const L = [];
  L.push(`// ${def.name}: a stunt world imported from a layout by ${src.map.author}, used with permission.`);
  L.push('//');
  L.push('// GENERATED FILE: do not edit by hand. Made by tools/import-map.mjs from');
  L.push(`// ${repoRel(inPath)} with:`);
  L.push(`//   ${cmd}`);
  L.push('// Change the converter (or the source) and run that again instead.');
  L.push('//');
  L.push(`// Layout: ${summary.placements} placements of ${types.length} piece types, rebuilt from our box blocks:`);
  L.push(...types);
  L.push(`// ${summary.boxes} boxes from ${summary.entries} entries (the repeat rule carries the placement patterns).`);
  L.push('// Roads, the banked road, the twisting transition and the finish platform are');
  L.push('// rebuilt as decks and barriers; see the converter for how.');
  L.push('//');
  for (const line of conv.meta.medalsNote ?? []) L.push(`// ${line}`);
  L.push('// Plain data. No imports.');
  L.push('');
  L.push('export default {');
  L.push(`  id: ${JSON.stringify(def.id)},`);
  L.push(`  name: ${JSON.stringify(def.name)},`);
  L.push(`  description: ${JSON.stringify(def.description)},`);
  L.push(`  credit: ${JSON.stringify(def.credit)},`);
  L.push(`  version: ${def.version},`);
  L.push(`  spawn: { x: ${def.spawn.x}, y: ${def.spawn.y}, z: ${def.spawn.z}, yaw: ${def.spawn.yaw} },`);
  L.push(`  finish: { pos: ${fmtArr(def.finish.pos)}, size: ${fmtArr(def.finish.size)}, quat: ${fmtArr(def.finish.quat)} },`);
  L.push(`  medals: { gold: ${def.medals.gold}, silver: ${def.medals.silver}, bronze: ${def.medals.bronze} },`);
  L.push('  blocks: [');
  for (const e of entries) {
    if (e.comment) L.push(`    // ${e.comment}`);
    L.push(`    ${fmtBlock(e.block)},`);
  }
  L.push('  ],');
  L.push('};');
  return L.join('\n') + '\n';
}

/** Read, convert and render: { text, summary }. */
export function convertFile(inPath, outPath) {
  const src = JSON.parse(readFileSync(inPath, 'utf8'));
  const conv = convertMap(src);
  return { text: renderModule(src, conv, inPath, outPath), summary: conv.summary, def: conv.def, src };
}

function printSummary(s, src) {
  const f = (v) => v.toFixed(2);
  console.log(`placements read: ${s.placements} (${Object.keys(s.typeCounts).length} piece types)`);
  for (const k of Object.keys(s.typeCounts).map(Number).sort((a, b) => a - b)) {
    console.log(`  ${String(s.typeCounts[k]).padStart(5)}  type ${String(k).padEnd(4)} ${src.blockTypes[String(k)].name}`);
  }
  console.log(`boxes written: ${s.boxes}`);
  console.log(`entries written: ${s.entries}`);
  const b = s.bounds;
  console.log(`bounds: x ${f(b.min.x)}..${f(b.max.x)}, y ${f(b.min.y)}..${f(b.max.y)}, z ${f(b.min.z)}..${f(b.max.z)}`);
  console.log(`spawn: (${s.spawn.x}, ${s.spawn.y}, ${s.spawn.z}), yaw ${s.spawn.yaw.toFixed(4)} rad`);
  console.log(`finish: centre (${s.finish.pos.join(', ')}), size (${s.finish.size.join(', ')}), quat (${s.finish.quat.join(', ')})`);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const [inPath, outPath] = process.argv.slice(2);
  if (!inPath || !outPath) {
    console.error('usage: node tools/import-map.mjs <source.json> <output.js>');
    process.exit(2);
  }
  const { text, summary, src } = convertFile(inPath, outPath);
  writeFileSync(outPath, text);
  printSummary(summary, src);
  console.log(`wrote ${repoRel(outPath)}`);
}
