// Chain reaction: our additions to the imported layout (hand-written; the
// layout itself, ./chain-reaction.js, is generated and never edited by hand).
//
// The standard car can drive four of the layout's seven stages but cannot get
// across the three links between them (see test/helpers/stunt-chain.mjs), so
// we add one launch pad (BlockDef.launch) at each link. Each pad is a thin
// (0.1 m) plate lying on a driving surface the route crosses anyway, as wide
// as most of that surface, in one colour found nowhere in the imported
// palette. A car that drives or lands onto a pad's top leaves with the pad's
// launch velocity whatever its own speed, so each flight below is the same
// for every arrival: only where on the pad the car arrives moves it.
//
// Launch velocities are given in each pad's local axes (BlockDef.launch); the
// world-axis values they resolve to are in the comments (m/s: x east, y up,
// z south-to-north). Flight numbers measured with the standard car, no air
// control; see test/stunt-chain.test.mjs for the checks over every arrival.
// Plain data. No imports.

/** Colour of our pads: a bright green found nowhere in the imported palette. */
export const PAD_COLOR = 0x39ff6a;

/** Pad thickness, m. */
const T = 0.1;

export default [
  // Link 1: the end of the banked road (200 m up) to the first deck (220 m, x 80..140,
  // z -80..-20). Lies on the banked deck, rolled with it, across 12 of its 12.5 m
  // between the barriers, z -44..-34: a car coming down the bank meets it 16 m before
  // the plank's end face (z = -50). Thrown east, up and a little south, over the plank's
  // side and the deck's west wall, onto the middle of the deck.
  {
    shape: 'box',
    pos: [0.14114, 200.179607, -39],
    size: [12, T, 10],
    quat: [0, 0, -0.2252911599, 0.9742914827],
    color: PAD_COLOR,
    launch: [11.497477, 34.555145, -4], // world (25.5, 26, -4)
  },
  // Link 2: the strip at 220 m (x 160..330, z -60..-40) to the east deck (x 360..460,
  // z -30..30) across the 30 m gap. Across 19 of the strip's 20 m at x 280..288, 22 m
  // before the beam on its centre line starts (x = 310): thrown east-north-east, every
  // lane is north of the beam's line before it begins.
  {
    shape: 'box',
    pos: [284, 220.26, -50],
    size: [8, T, 19],
    color: PAD_COLOR,
    launch: [27, 19.5, 10.5],
  },
  // Link 3: the north road (220 m) to the finish platform (230 m, x 400..480,
  // z 200..240). Across 12 of the road's 12.5 m near its north end, z 170..176: a car
  // coming up the road meets it 34 m before the beam on the road's centre line. Thrown
  // north-east (35 degrees east of north), high over the corner posts at the platform's
  // south-west corner, onto its west half just short of the finish gate (x = 430),
  // still heading for it.
  {
    shape: 'box',
    pos: [390, 220.26, 173],
    size: [12, T, 6],
    color: PAD_COLOR,
    launch: [9.18, 21, 13.11],
  },
];
