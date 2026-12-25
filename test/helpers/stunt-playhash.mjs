// Fingerprint of a scripted free-roam drive on the playground with the
// standard car, recorded before launch pads (BlockDef.launch) were added, so
// that work can be shown not to change how worlds without launch blocks move.
// The playground has ramps, quarter-pipes, walls and bouncy pads.
//   node test/helpers/stunt-playhash.mjs     prints the hash
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WORLDS } from '../../src/stunt/worlds/index.js';
import { sessionOf, scriptedInput, snapshot } from './stunt-harness.mjs';

/** Recorded with sim version 4 before launch pads existed. */
export const PLAYGROUND_HASH_BEFORE_LAUNCH = 'aa55a1443f9d83c796e0353af81e5f7b48816086869a693ce172bd0ba5932f81';

/** sha256 of the car state every 10 ticks over a scripted drive on the playground. */
export async function playgroundHash(ticks = 4000) {
  const s = await sessionOf(WORLDS.find((d) => d.id === 'playground'));
  const h = createHash('sha256');
  for (let i = 0; i < ticks; i++) {
    s.step(scriptedInput(i));
    if (i % 10 === 0) h.update(snapshot(s));
  }
  s.dispose();
  return h.digest('hex');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log(await playgroundHash());
}
