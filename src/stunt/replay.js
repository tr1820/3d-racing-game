// Replay a recorded StuntRun in a fresh session. Imports session.js, so it is on
// the Rapier side of the split (needs loadPhysics() resolved).

import { createStuntSession } from './session.js';
import { STUNT_SIM_VERSION } from './constants.js';
import { forEachInput, toCarInput } from './inputs.js';

export { encodeInputs, decodeInputs, quantiseInput, inputTicks } from './inputs.js';

/**
 * Re-drive `run` tick by tick in a fresh session on `world` (timed as the run
 * was, with the run's tuning). Returns whether the finish was reached, the finish time (null if not
 * reached), and the number of ticks fed. Throws if the run belongs to another
 * world, world version or sim version.
 */
export function replayRun(world, run) {
  if (!run || typeof run !== 'object') throw new Error('replayRun: run must be a StuntRun object');
  if (run.worldId !== world.id) {
    throw new Error(`replayRun: the run is for world "${run.worldId}", not "${world.id}"`);
  }
  if (run.worldVersion !== world.version) {
    throw new Error(`replayRun: the run is for version ${run.worldVersion} of world "${world.id}", which is now at version ${world.version}`);
  }
  if (run.simVersion !== STUNT_SIM_VERSION) {
    throw new Error(`replayRun: the run was driven with stunt sim version ${run.simVersion}; this is version ${STUNT_SIM_VERSION}`);
  }
  // the run's car strength; a run from before tuning existed has none: standard
  const session = createStuntSession(world, { timed: !!run.timed, tuning: run.tuning });
  try {
    const ticks = forEachInput(run.inputs, (qi) => session.step(toCarInput(qi)));
    const finished = session.result !== null;
    return { finished, time: finished ? session.result.time : null, ticks };
  } finally {
    session.dispose();
  }
}
