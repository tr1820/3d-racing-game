// Chain reaction as listed in WORLDS: the generated layout (./chain-reaction.js,
// made by tools/import-map.mjs and never edited by hand) plus our three launch
// pads (./chain-reaction-pads.js), the layout's blocks first and ours after.
// Version 2: the pads change the world's geometry; medals from the reference
// run (test/helpers/stunt-chain.mjs).
// Plain data. No Rapier, no three.js.
import layout from './chain-reaction.js';
import pads from './chain-reaction-pads.js';

export default {
  ...layout,
  version: 2,
  description: 'A long road 200 m up twists into a bank, then wide decks, narrow beams and big gaps lead to a finish platform 30 m higher. Green launch pads, added to the original layout, throw the car across the gaps.',
  credit: layout.credit,
  medals: { gold: 32.7, silver: 36.6, bronze: 44.3 }, // from the reference run, 38.52 s: gold -15 %, silver -5 %, bronze +15 %
  blocks: [...layout.blocks, ...pads],
};
