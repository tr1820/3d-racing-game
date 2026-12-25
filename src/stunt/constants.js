// Stunt-mode constants. Plain data: no Rapier, no three.js.

/**
 * Version of the stunt simulation. Bump it whenever a change to the stunt car,
 * the session's physics settings, input quantisation or the finish detection
 * could change how a recorded run plays back (its path or its finish time).
 * Records and replays carry the version they were driven with; those from
 * another version are ignored. After a bump, regenerate the reference runs:
 *   node test/helpers/stunt-reference.mjs --write
 *   node test/helpers/stunt-spires.mjs --write
 *   node test/helpers/stunt-chain.mjs --write
 *   node test/helpers/stunt-chain-original.mjs --write
 * and then the demo runs: node tools/make-demos.mjs
 */
// 2: milestone 6 tuning (air roll, landings, bounce, walls, self-righting)
// 3: launchpads can be driven onto (kerbs vs walls, drive-on launch), damper on
//    level ground, player tuning (CarTuning), larger ground plain
// 4: a pad's top bounces only a landing (padLandingSpeed), no drive-on kick,
//    rebound speed capped (bounceMaxOut); tuned grip (CarTuning.grip) and power up to 25
// (Launch pads, BlockDef.launch, came later without a bump: no world had one
// before, and a world without them moves bit for bit as before; worlds that add
// them bump their own version.)
export const STUNT_SIM_VERSION = 4;
