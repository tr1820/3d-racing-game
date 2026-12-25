// Fingerprint of a grip-less custom tuning's motion (power 3, top speed 2),
// recorded before the grip and power-25 work, so that work can be shown not to
// change a tuning without grip. World: ordinary blocks only (no bouncy ones,
// whose rules changed separately in sim version 4).
//   node test/helpers/stunt-griphash.mjs     prints the hash
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sessionOf, worldDef, scriptedInput, snapshot } from './stunt-harness.mjs';

export const GRIPLESS_TUNING = Object.freeze({ power: 3, topSpeed: 2 });
const BLOCKS = [
  { shape: 'ramp', pos: [0, 0.5, 40], size: [10, 1, 6] },
  { shape: 'ramp', pos: [30, 2, 120], size: [12, 4, 20] },
  { shape: 'box', pos: [-30, 2, 80], size: [1, 4, 60] },
  { shape: 'cylinder', pos: [10, 1.5, 70], size: [1.2, 3, 1.2] },
];

/** sha256 of the car state every 10 ticks over a 3000-tick scripted drive. */
export async function griplessHash(tuning = GRIPLESS_TUNING, ticks = 3000) {
  const s = await sessionOf(worldDef(BLOCKS), { tuning });
  const h = createHash('sha256');
  for (let i = 0; i < ticks; i++) {
    s.step(scriptedInput(i));
    if (i % 10 === 0) h.update(snapshot(s));
  }
  s.dispose();
  return h.digest('hex');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log(await griplessHash());
}
