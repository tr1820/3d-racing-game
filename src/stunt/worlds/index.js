// All stunt worlds, in menu order. Plain data: no Rapier, no three.js.
import playground from './playground.js';
import spires from './spires.js';
import chainReaction from './chain-reaction-world.js'; // the generated layout plus our launch pads
import chainReactionOriginal from './chain-reaction-original.js'; // the generated layout alone, no pads

export const WORLDS = [playground, spires, chainReaction, chainReactionOriginal];
