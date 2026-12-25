// Chain reaction (no pads): the imported layout exactly as generated
// (./chain-reaction.js, made by tools/import-map.mjs and never edited by
// hand), with the source's spawn and finish and none of our launch pads.
// Listed after the padded version (./chain-reaction-world.js).
//
// It can be finished, but so far only by a tool-assisted run (a frame-exact
// input script found by search with save states, test/helpers/
// stunt-chain-search.mjs) with the MAXIMUM CUSTOM CAR: power 25, top speed 5,
// grip assist on (grip 25). Reference run: 33.45 s
// (test/fixtures/stunt-chain-original-reference.json, made by
// test/helpers/stunt-chain-original.mjs). Medals from it with the usual rule
// (gold -15 %, silver -5 %, bronze +15 %, to 0.1 s). Only the standard car is
// ranked, and no run with the standard car is known, so players cannot earn
// these medals: the times are a reference only.
// Plain data. No Rapier, no three.js.
import layout from './chain-reaction.js';

export default {
  ...layout,
  id: 'chain-reaction-original',
  name: 'Chain reaction (no pads)',
  version: 1,
  description: 'The imported layout as built, with no launch pads: a long road 200 m up twists into a bank, then decks, beams and big gaps lead to a finish platform 30 m higher. So far only finished by a tool-assisted run with the maximum custom car.',
  credit: 'Layout by Zeptjan, used with permission',
  medals: { gold: 28.4, silver: 31.8, bronze: 38.5 }, // from the tool-assisted reference run, 33.45 s (custom car: a reference only)
  blocks: layout.blocks,
};
