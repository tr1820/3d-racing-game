// All tracks, in menu order. A new track is a new file here plus one line below.
import meadowLoop from './meadow-loop.js';
import quarryRun from './quarry-run.js';
import ridgeway from './ridgeway.js';
import highline from './highline.js';

/** @type {import('../../contracts').TrackDef[]} */
export const TRACKS = [meadowLoop, quarryRun, ridgeway, highline];
