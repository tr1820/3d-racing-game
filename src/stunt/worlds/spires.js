// Spires: a large stunt world built for height (milestone 6). About 590 m from
// south to north, 390 m across, 121 m tall, 1,537 blocks. Plain data plus arithmetic: the
// towers' spiral ramps, bridges and lattices are generated below from a few
// numbers. No imports.
//
// The car spawns at the origin facing +z, looking straight up the Causeway at
// the tallest tower. In world axes (facing +z from the spawn, +x is on your
// LEFT; "north" below means +z):
//
//   Green tower  (36 m)  centre (-110, 150), on your right; spiral from the ground, 6 ramps
//   Orange tower (78 m)  centre ( 110, 150), on your left; spiral from the ground, 13 ramps
//   Blue tower  (120 m)  centre (  17, 387), straight ahead; spiral from its 72 m base deck, 8 ramps
//   Wide bridge at 36 m joins Green and Orange (z = 167), with a 2 m beam
//     beside it (z = 182) as the risky alternative
//   Long bridge from Orange's top deck (78 m) down to Blue's base deck (72 m)
//   Causeway: five ramps straight north from the spawn to the Terrace (30 m),
//     then a 2 m beam climbs straight on to Blue's base deck (72 m)
//   The Stack: three stacked parking decks behind the spawn (24 m roof)
//   Open ground between them: a tunnel, a pillar grove, a comb of walls, a
//     banked bend, a lattice frame, a stone forest, a block of squat buildings,
//     a quarter-pipe, pads
//
// Spiral ramps (all three towers): a square core, a 10 m lane round it, ramps
// of 6 m rise over 24 m (14 degrees) along each side and flat 10 m landings at
// the corners. The lane always turns LEFT going up (the core is on your left).
// Low red kerbs run along the outer edge of every ramp.
//
// Colours: one family per tower (green, orange, blue cores), sand for every
// drivable route surface, yellow for the 2 m beams, magenta for bouncy pads,
// red kerbs, grey steel for pillars and lattices, slate walls and ceilings,
// teal banking, violet for the Stack.
//
// Timed run: from the spawn to the top of the Blue tower (120 m). The safe
// route climbs Green, crosses the wide bridge, climbs Orange, takes the long
// bridge to Blue and climbs it. The risky route goes straight north: the
// Causeway, the 2 m beam up to 72 m, then Blue's spiral.

const SAND = 0xe6d7b4; // route surfaces
const SAND_DARK = 0xd2c095; // route surfaces, alternate (bridges, decks)
const YELLOW = 0xf4c534; // narrow beams
const PAD = 0xf05bb5; // bouncy
const KERB = 0xd8433b;
const STEEL = 0x8a939c;
const STEEL_DARK = 0x6b737c;
const SLATE = 0x56606b;
const TEAL = 0x1fb5a8;
const WHITE = 0xe9ecef;
const VIOLET = [0x6c4fb8, 0x8468cf, 0x9d86e0];
const GREEN = [0x2e8b57, 0x3fa96a, 0x5cc483];
const ORANGE = [0xc8641e, 0xe07a2a, 0xf29340];
const BLUE = [0x2f5fb8, 0x3d74d4, 0x5a8fe8];
const STONE = [0x8f8576, 0xa39a8a, 0xb7ae9e, 0x7d7466];

const DEG = 180 / Math.PI;
const SLAB = 1; // thickness of decks and ramp slabs, m

/** v rotated by R = Ry(yaw) Rx(pitch), angles in radians (the YXZ block convention with no roll). */
function rotYX(yaw, pitch, [x, y, z]) {
  const y1 = y * Math.cos(pitch) - z * Math.sin(pitch);
  const z1 = y * Math.sin(pitch) + z * Math.cos(pitch);
  return [x * Math.cos(yaw) + z1 * Math.sin(yaw), y1, -x * Math.sin(yaw) + z1 * Math.cos(yaw)];
}

/**
 * A flat-topped slab whose top surface runs straight from (x0, y0, z0) to
 * (x1, y1, z1) along its centre line, `width` wide. Optional kerbs along both
 * edges or one ('right' / 'left' as seen driving from p0 to p1).
 */
function slabBetween([x0, y0, z0], [x1, y1, z1], width, color, extra = {}) {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  const h = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);
  const pitch = -Math.atan2(dy, h); // climbing = negative rotation about x
  const len = Math.hypot(h, dy) + (extra.ext ?? 0.2);
  const up = rotYX(yaw, pitch, [0, 1, 0]);
  const t = extra.thick ?? SLAB;
  const mid = [(x0 + x1) / 2 - (up[0] * t) / 2, (y0 + y1) / 2 - (up[1] * t) / 2, (z0 + z1) / 2 - (up[2] * t) / 2];
  const rot = [pitch * DEG, yaw * DEG, 0];
  const out = [{ shape: 'box', pos: mid, size: [width, t, len], rot, color, ...(extra.block ?? {}) }];
  for (const side of extra.kerbs ?? []) {
    const lx = (side === 'right' ? -1 : 1) * (width / 2 - 0.25);
    const o = rotYX(yaw, pitch, [lx, t / 2 + 0.3, 0]);
    out.push({ shape: 'box', pos: [mid[0] + o[0], mid[1] + o[1], mid[2] + o[2]], size: [0.5, 0.6, len - 0.6], rot, color: KERB });
  }
  return out;
}

// ── spiral towers ──

const LANE = 10; // lane width, m
const RISE = 6; // per side, m
const CORNERS = [[-1, -1], [-1, 1], [1, 1], [1, -1]]; // A (-x, -z), B (-x, +z), C (+x, +z), D (+x, -z) of the centre
const SIDE_DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // A->B +z, B->C +x, C->D -z, D->A -x

/**
 * A tower: square core of half size `a`, a spiral lane round it. Corner k of
 * the spiral is CORNERS[(c0 + k) % 4] at height y0 + k * RISE; side k runs
 * from corner k to corner k + 1 (k = k0 .. k1 - 1). Sides and corners one
 * revolution apart share an entry with a repeat (step 24 m up).
 */
function spiralTower({ cx, cz, a, c0, y0 = 0, k0, k1, coreTop, coreColors, skipCorners = [] }) {
  const R = a + LANE / 2;
  const out = [];
  const corner = (ci) => [cx + CORNERS[ci][0] * R, cz + CORNERS[ci][1] * R];
  // core, in 12 m bands of the tower's colours
  for (let y = 0, i = 0; y < coreTop; y += 12, i++) {
    const h = Math.min(12, coreTop - y);
    out.push({ shape: 'box', pos: [cx, y + h / 2, cz], size: [2 * a, h, 2 * a], color: coreColors[i % coreColors.length] });
  }
  for (let j = 0; j < 4; j++) {
    // sides k = k0 + j, k0 + j + 4, ...
    const ks = [];
    for (let k = k0 + j; k < k1; k += 4) ks.push(k);
    if (ks.length) {
      const k = ks[0];
      const ci = (c0 + k) % 4;
      const [d0, d1] = SIDE_DIR[ci];
      const [ax, az] = corner(ci);
      const [bx, bz] = corner((ci + 1) % 4);
      const h0 = y0 + k * RISE;
      const p0 = [ax + (d0 * LANE) / 2, h0, az + (d1 * LANE) / 2];
      const p1 = [bx - (d0 * LANE) / 2, h0 + RISE, bz - (d1 * LANE) / 2];
      const rep = ks.length > 1 ? { repeat: [{ count: ks.length, step: [0, 4 * RISE, 0] }] } : {};
      for (const b of slabBetween(p0, p1, LANE, SAND, { kerbs: ['right'] })) out.push({ ...b, ...rep });
    }
    // corners k = k0 + j (+1 .. ), heights above the ground only
    const kc = [];
    for (let k = k0 + 1 + j; k <= k1; k += 4) if (y0 + k * RISE > 0 && !skipCorners.includes(k)) kc.push(k);
    if (kc.length) {
      const ci = (c0 + kc[0]) % 4;
      const [x, z] = corner(ci);
      const h = y0 + kc[0] * RISE;
      const rep = kc.length > 1 ? { repeat: [{ count: kc.length, step: [0, 4 * RISE, 0] }] } : {};
      out.push({ shape: 'box', pos: [x, h - SLAB / 2, z], size: [LANE, SLAB, LANE], color: SAND, ...rep });
    }
  }
  return out;
}

/** A cylinder standing on the ground with its top at `top`. */
const post = (x, z, top, d, color) => ({ shape: 'cylinder', pos: [x, top / 2, z], size: [d, top, d], color });

// ── layout numbers (exported for the tests and the reference script) ──

const T3 = { cx: -110, cz: 150, a: 12, c0: 0, k0: 0, k1: 6, top: 36 }; // green
const T2 = { cx: 110, cz: 150, a: 12, c0: 3, k0: 0, k1: 13, top: 78 }; // orange
const T1 = { cx: 17, cz: 387, a: 12, c0: 0, k0: 0, k1: 8, y0: 72, top: 120 }; // blue
const R = 12 + LANE / 2; // 17
const BRIDGE_Z = T3.cz + R; // 167, the wide bridge's centre line
const BEAM_Z = 182; // the flat 2 m beam beside it
const TERRACE = { x0: -20, x1: 20, z0: 166, z1: 186, top: 30 };
const T1_BASE = { x0: -15, x1: 40, z0: 345, z1: 375, top: 72 }; // Blue's base deck
const LONG_BRIDGE = { from: [90, 170], to: [25, 347] }; // Orange's top deck (78 m) -> Blue's base deck (72 m)
const PIT = { x: 70, z: 150, size: 18, bounce: 1.65 }; // bounce pit beside Orange
// Height of the pads on the ground (the pit and the pad field), m. Version 3:
// 0.1 (was 0.5, taller than the car's 0.3 m ground clearance, so they could
// not be driven onto); low enough that a wheel crossing a gap between two
// pads still reaches the ground in it.
const PAD_H = 0.1;

export const LAYOUT = {
  lane: LANE,
  rise: RISE,
  towers: {
    green: { ...T3, corners: 'ABCD' },
    orange: { ...T2 },
    blue: { ...T1 },
  },
  /** Corner centres [x, z] of a tower, in spiral order from corner k = 0. */
  cornerPath(t, k0, k1) {
    const out = [];
    for (let k = k0; k <= k1; k++) {
      const ci = (t.c0 + k) % 4;
      out.push([t.cx + CORNERS[ci][0] * R, t.cz + CORNERS[ci][1] * R, (t.y0 ?? 0) + k * RISE]);
    }
    return out;
  },
  bridgeZ: BRIDGE_Z,
  beamZ: BEAM_Z,
  terrace: TERRACE,
  blueBase: T1_BASE,
  longBridge: LONG_BRIDGE,
  pit: PIT,
};

// ── the pieces ──

const blocks = [];
const add = (...b) => blocks.push(...b);

// Towers
add(...spiralTower({ ...T3, coreTop: T3.top, coreColors: GREEN }));
add(...spiralTower({ ...T2, coreTop: T2.top, coreColors: ORANGE }));
add(...spiralTower({ ...T1, coreTop: T1.top, coreColors: BLUE, skipCorners: [0] }));

// Green's top: a bridgehead beyond corner C (36 m, +z side), for the wide bridge and the beam
add({ shape: 'box', pos: [-89, 36 - SLAB / 2, 180], size: [18, SLAB, 16], color: SAND_DARK });
// Orange: bridgehead beyond corner B (36 m, +z side)
add({ shape: 'box', pos: [89, 36 - SLAB / 2, 180], size: [18, SLAB, 16], color: SAND_DARK });
// Orange's top deck (78 m): the core, the -x and +z lanes and an 8 m apron on the
// -x side (room to turn from the last corner, A, onto the long bridge). The -z
// lane holds the last ramp, the +x lane the one before. It roofs the lanes below.
add({ shape: 'box', pos: [89, 78 - SLAB / 2, 150], size: [18, SLAB, 44], color: SAND_DARK });
add({ shape: 'box', pos: [110, 78 - SLAB / 2, 155], size: [24, SLAB, 34], color: SAND_DARK });
// Blue's top deck (120 m): core and three lanes; the last ramp arrives along the -z lane
add({ shape: 'box', pos: [17, 120 - SLAB / 2, 392], size: [44, SLAB, 34], color: SAND_DARK });
// guard kerbs round Blue's top deck (its far +z and +x edges)
add({ shape: 'box', pos: [17, 120.3, 408.75], size: [44, 0.6, 0.5], color: KERB });
add({ shape: 'box', pos: [38.75, 120.3, 392], size: [0.5, 0.6, 34], color: KERB });

// Blue's base deck (72 m), where the long bridge and the beam arrive, and the
// lattice scaffold under it (24 columns, ties every 12 m)
add({ shape: 'box', pos: [(T1_BASE.x0 + T1_BASE.x1) / 2, 72 - SLAB / 2, (T1_BASE.z0 + T1_BASE.z1) / 2], size: [T1_BASE.x1 - T1_BASE.x0, SLAB, T1_BASE.z1 - T1_BASE.z0], color: SAND_DARK });
add({ shape: 'cylinder', pos: [-14, 35.75, 346], size: [1.2, 71.5, 1.2], color: STEEL, repeat: [{ count: 6, step: [10.6, 0, 0] }, { count: 4, step: [0, 0, 9.3] }] });
add({ shape: 'box', pos: [12.5, 12, 346], size: [54, 0.6, 0.6], color: STEEL_DARK, repeat: [{ count: 5, step: [0, 12, 0] }, { count: 4, step: [0, 0, 9.3] }] });
add({ shape: 'box', pos: [-14, 18, 360], size: [0.6, 0.6, 28], color: STEEL_DARK, repeat: [{ count: 5, step: [0, 12, 0] }, { count: 6, step: [10.6, 0, 0] }] });

// Wide bridge at 36 m, Green corner C to Orange corner B, with bollards along both edges
add({ shape: 'box', pos: [0, 36 - SLAB / 2, BRIDGE_Z], size: [178, SLAB, LANE], color: SAND_DARK });
add({ shape: 'box', pos: [-78, 36.45, BRIDGE_Z - 4.6], size: [0.6, 0.9, 0.6], color: WHITE, repeat: [{ count: 2, step: [0, 0, 9.2] }, { count: 40, step: [4, 0, 0] }] });
// its pillars (clear of the Terrace and the Causeway under its middle)
add({ ...post(-72, BRIDGE_Z - 3, 35, 1.6, STEEL), repeat: [{ count: 2, step: [0, 0, 6] }, { count: 4, step: [16, 0, 0] }] });
add({ ...post(24, BRIDGE_Z - 3, 35, 1.6, STEEL), repeat: [{ count: 2, step: [0, 0, 6] }, { count: 4, step: [16, 0, 0] }] });
// portal gantries over the wide bridge: a crossbar 4.5 m up (a ceiling to thread)
add({ shape: 'box', pos: [-60, 2.25 + 36, BRIDGE_Z - 5.3], size: [0.6, 4.5, 0.6], color: SLATE, repeat: [{ count: 5, step: [30, 0, 0] }, { count: 2, step: [0, 0, 10.6] }] });
add({ shape: 'box', pos: [-60, 36 + 4.8, BRIDGE_Z], size: [0.8, 0.6, 11.2], color: SLATE, repeat: [{ count: 5, step: [30, 0, 0] }] });

// The flat 2 m beam beside the wide bridge, on six pillars
add({ shape: 'box', pos: [0, 36 - 0.25, BEAM_Z], size: [162, 0.5, 2], color: YELLOW });
add({ ...post(-70, BEAM_Z, 35.5, 1, STEEL), repeat: [{ count: 3, step: [20, 0, 0] }] });
add({ ...post(30, BEAM_Z, 35.5, 1, STEEL), repeat: [{ count: 3, step: [20, 0, 0] }] });

// Long bridge: Orange's top deck (78 m) down to Blue's base deck (72 m), bollards, two lattice piers
{
  const [x0, z0] = LONG_BRIDGE.from, [x1, z1] = LONG_BRIDGE.to;
  add(...slabBetween([x0, 78, z0], [x1, 72, z1], LANE, SAND_DARK, { ext: 4 }));
  const L = Math.hypot(x1 - x0, z1 - z0);
  const ux = (x1 - x0) / L, uz = (z1 - z0) / L;
  const yaw = Math.atan2(ux, uz) * DEG;
  // bollards: both edges, every 6 m from 8 m in
  const nx = uz * 4.6, nz = -ux * 4.6; // to the left edge
  const drop = -6 / L; // the bridge falls 6 m over its length
  add({ shape: 'box', pos: [x0 + ux * 8 + nx, 78 + drop * 8 + 0.45, z0 + uz * 8 + nz], size: [0.6, 0.9, 0.6], rot: [0, yaw, 0], color: WHITE, repeat: [{ count: 2, step: [-2 * nx, 0, -2 * nz] }, { count: Math.floor((L - 16) / 6) + 1, step: [ux * 6, drop * 6, uz * 6] }] });
  // piers at a third and two thirds: 3 x 3 columns, ties every 8 m
  for (const f of [1 / 3, 2 / 3]) {
    const px = x0 + (x1 - x0) * f, pz = z0 + (z1 - z0) * f;
    const top = 78 - 6 * f - SLAB - 0.4; // just under the deck there (bridges sag a little at the edges)
    add({ shape: 'box', pos: [px - 3.5, top / 2, pz - 3.5], size: [0.8, top, 0.8], color: STEEL, repeat: [{ count: 3, step: [3.5, 0, 0] }, { count: 3, step: [0, 0, 3.5] }] });
    add({ shape: 'box', pos: [px, 8, pz - 3.5], size: [7.8, 0.5, 0.5], color: STEEL_DARK, repeat: [{ count: 8, step: [0, 8, 0] }, { count: 3, step: [0, 0, 3.5] }] });
    add({ shape: 'box', pos: [px - 3.5, 12, pz], size: [0.5, 0.5, 7.8], color: STEEL_DARK, repeat: [{ count: 8, step: [0, 8, 0] }, { count: 3, step: [3.5, 0, 0] }] });
  }
}

// Causeway: five ramps (6 m over 24 m) with 4 m landings, straight ahead of the spawn
for (let i = 0; i < 5; i++) {
  const z0 = 30 + i * 28;
  add({ shape: 'ramp', pos: [0, i * 6 + 3, z0 + 12], size: [12, 6, 24], color: SAND });
  if (i > 0) add({ shape: 'box', pos: [0, i * 3, z0 + 12], size: [12, i * 6, 24], color: SLATE });
  if (i < 4) add({ shape: 'box', pos: [0, (i + 1) * 3, z0 + 26], size: [12, (i + 1) * 6, 4], color: SAND });
}
// the Terrace (30 m), under the wide bridge and the flat beam
add({ shape: 'box', pos: [0, TERRACE.top / 2, (TERRACE.z0 + TERRACE.z1) / 2], size: [TERRACE.x1 - TERRACE.x0, TERRACE.top, TERRACE.z1 - TERRACE.z0], color: SLATE });
add({ shape: 'box', pos: [0, TERRACE.top + 0.05, (TERRACE.z0 + TERRACE.z1) / 2], size: [TERRACE.x1 - TERRACE.x0 - 0.2, 0.1, TERRACE.z1 - TERRACE.z0 - 0.2], color: SAND });
// The climbing beam: 2 m wide, from the Terrace's far edge (30 m) to Blue's base deck (72 m)
{
  const p0 = [0, TERRACE.top, TERRACE.z1], p1 = [0, 72, T1_BASE.z0];
  add(...slabBetween(p0, p1, 2, YELLOW, { thick: 0.5, ext: 0.6 }));
  const slope = (p1[1] - p0[1]) / (p1[2] - p0[2]);
  for (let z = TERRACE.z1 + 16; z < T1_BASE.z0 - 4; z += 16) {
    const top = p0[1] + (z - p0[2]) * slope - 0.5;
    add(post(0, z, top - 0.05, 0.9, STEEL));
  }
}

// Bounce pit beside Orange: drop off the wide bridge onto it and it throws you
// up past Orange's top deck (78 m)
add({ shape: 'box', pos: [PIT.x, PAD_H / 2, PIT.z], size: [PIT.size, PAD_H, PIT.size], color: PAD, bounce: PIT.bounce });

// Green's approach: a tunnel (walls and a ceiling) on the way to its first ramp
add({ shape: 'box', pos: [-134.5, 3, 95], size: [1, 6, 50], color: SLATE, repeat: [{ count: 2, step: [15, 0, 0] }] });
add({ shape: 'box', pos: [-127, 6.5, 95], size: [16, 1, 50], color: SLATE });

// The Stack: three stacked parking decks (8, 16, 24 m) behind the spawn on the -x side, a
// ramp per storey, columns between the decks. Its roof has a kicker.
{
  const x0 = -70, x1 = -40, z0 = -80, z1 = -20;
  const deck = (xa, xb, za, zb, top, c) => ({ shape: 'box', pos: [(xa + xb) / 2, top - SLAB / 2, (za + zb) / 2], size: [xb - xa, SLAB, zb - za], color: c });
  add({ shape: 'ramp', pos: [-64, 4, -64], size: [12, 8, 32], color: SAND }); // ground -> 8, north
  add(deck(-58, x1, z0, z1, 8, VIOLET[0]), deck(x0, -58, -48, z1, 8, VIOLET[0]));
  add({ shape: 'ramp', pos: [-46, 12, -36], size: [12, 8, 32], rot: [0, 180, 0], color: SAND }); // 8 -> 16, south
  add(deck(x0, -52, z0, z1, 16, VIOLET[1]), deck(-52, x1, z0, -52, 16, VIOLET[1]));
  add({ shape: 'ramp', pos: [-64, 20, -64], size: [12, 8, 32], color: SAND }); // 16 -> 24, north
  add(deck(-58, x1, z0, z1, 24, VIOLET[2]), deck(x0, -58, -48, z1, 24, VIOLET[2]));
  // columns per storey: the outer edges and the line between the ramp lanes
  for (const [base, h] of [[0, 7], [8, 7], [16, 7]]) {
    add({ shape: 'cylinder', pos: [-70.4, base + h / 2, -79.6], size: [0.8, h, 0.8], color: STEEL, repeat: [{ count: 3, step: [15.4, 0, 0] }, { count: 5, step: [0, 0, 14.8] }] });
  }
  add({ shape: 'ramp', pos: [-49, 24.6, -24], size: [8, 1.2, 6], color: KERB }); // roof kicker, north edge
}

// Pillar grove between the spawn and Orange: 14 x 7 white trunks
add({ shape: 'cylinder', pos: [22, 2.5, 78], size: [1, 5, 1], color: WHITE, repeat: [{ count: 14, step: [6, 0, 0] }, { count: 7, step: [0, 0, 6.5] }] });
// a comb of walls to thread (5 m gaps)
add({ shape: 'box', pos: [40, 2.5, 52], size: [8, 5, 1], color: SLATE, repeat: [{ count: 10, step: [13, 0, 0] }] });
// two bouncy walls to bounce off, angled
add({ shape: 'box', pos: [-40, 2.5, 100], size: [1, 5, 24], rot: [0, 30, 0], color: PAD, bounce: 0.9 });
add({ shape: 'box', pos: [60, 2.5, 270], size: [1, 5, 24], rot: [0, -30, 0], color: PAD, bounce: 0.9 });

// Banked bend on the +x side of the spawn: a half circle of 30 degree banked slabs
{
  const cx = 125, cz = -10, r = 26, w = 9, beta = (30 * Math.PI) / 180, n = 12;
  for (let i = 0; i < n; i++) {
    const phi = -Math.PI / 2 + ((i + 0.5) * Math.PI) / n;
    const rc = r + (w / 2) * Math.cos(beta);
    const yTop = (w / 2) * Math.sin(beta);
    // normal of a slab banked by beta, leaning toward the centre
    const nx = -Math.sin(beta) * Math.cos(phi), ny = Math.cos(beta), nz = -Math.sin(beta) * Math.sin(phi);
    add({
      shape: 'box',
      pos: [cx + rc * Math.cos(phi) - nx * 0.5, yTop - ny * 0.5, cz + rc * Math.sin(phi) - nz * 0.5],
      size: [w, 1, ((2 * Math.PI * (r + w / 2)) / (2 * n)) * 1.12],
      rot: [0, -phi * DEG, beta * DEG],
      color: TEAL,
    });
  }
}

// A lattice frame to drive through and fall into (10 x 10 columns 6 m apart,
// six levels of ties)
add({ shape: 'box', pos: [30, 18, -110], size: [0.6, 36, 0.6], color: STEEL, repeat: [{ count: 10, step: [6, 0, 0] }, { count: 10, step: [0, 0, 6] }] });
add({ shape: 'box', pos: [57, 6, -110], size: [54.6, 0.5, 0.5], color: STEEL_DARK, repeat: [{ count: 6, step: [0, 6, 0] }, { count: 10, step: [0, 0, 6] }] });
add({ shape: 'box', pos: [30, 6.5, -83], size: [0.5, 0.5, 54.6], color: STEEL_DARK, repeat: [{ count: 6, step: [0, 6, 0] }, { count: 10, step: [6, 0, 0] }] });

// Stone forest beyond Green (-x): four interleaved grids of pillars, 4 to 16 m tall
[[4, 0, 0], [8, 6, 0], [12, 0, 6], [16, 6, 6]].forEach(([h, ox, oz], i) => {
  add({ shape: 'box', pos: [-229 + ox, h / 2, 60 + oz], size: [2.5, h, 2.5], color: STONE[i], repeat: [{ count: 8, step: [12, 0, 0] }, { count: 16, step: [0, 0, 12] }] });
});

// The Quarter: a block of squat buildings (5 m square, 3 to 12 m tall) to weave through and hop across
[[3, 0, 0], [6, 6, 0], [9, 0, 6], [12, 6, 6]].forEach(([h, ox, oz], i) => {
  add({ shape: 'box', pos: [-200 + ox, h / 2, -100 + oz], size: [5, h, 5], color: STONE[(i + 2) % 4], repeat: [{ count: 5, step: [12, 0, 0] }, { count: 5, step: [0, 0, 12] }] });
});

// A quarter-pipe behind the spawn (rises toward -z)
{
  const r = 10, segs = 6, thick = 0.6, w = 30, z0 = -45;
  const step = Math.PI / 2 / segs;
  for (let i = 0; i < segs; i++) {
    const th = (i + 0.5) * step;
    add({
      shape: 'box',
      pos: [0, r - r * Math.cos(th) - (thick / 2) * Math.cos(th), z0 - (r * Math.sin(th) + (thick / 2) * Math.sin(th))],
      size: [w, thick, r * step * 1.15],
      rot: [-th * DEG, 180, 0],
      color: TEAL,
    });
  }
  add({ shape: 'box', pos: [0, 5, z0 - r - 0.5], size: [w, 10, 1], color: TEAL });
}

// Long drops: a catch hill beside Blue (off its top deck's +x edge), and a
// field of bouncy pads beyond it (off the far, +z edge)
add({ shape: 'ramp', pos: [100, 20, 387], size: [40, 40, 110], rot: [0, -90, 0], color: SAND });
add({ shape: 'box', pos: [-6, PAD_H / 2, 436], size: [11, PAD_H, 11], color: PAD, bounce: 0.85, repeat: [{ count: 4, step: [13, 0, 0] }, { count: 4, step: [0, 0, 13] }] });

export default {
  id: 'spires',
  name: 'Spires',
  description: 'Towers up to 120 m with bridges and beams between them. Climb, cross, fall, bounce.',
  version: 3, // 2: medals re-derived for STUNT_SIM_VERSION 3 (no geometry change); 3: ground pads 0.1 m tall (were 0.5)
  spawn: { x: 0, y: 0, z: 0, yaw: 0 },
  defaultColor: STEEL,
  // Timed run: to the top of the Blue tower. The box sits on its 120 m top
  // deck and catches the car as it comes off the last ramp.
  finish: { pos: [17, 124, 389], size: [46, 8, 44] },
  // From the scripted reference run on the safe route (test/fixtures/stunt-spires-reference.json,
  // 139.88 s with STUNT_SIM_VERSION 3, the same to the bit with 4 and world version 3, so the medals
  // stand): bronze = reference + 15 %, silver = reference - 5 %,
  // gold = reference - 15 %, rounded to 0.1 s. The risky route's script takes 67.2 s.
  medals: { gold: 118.9, silver: 132.9, bronze: 160.9 },
  blocks,
};
