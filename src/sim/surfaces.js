/**
 * Surface table shared by the sim (physics), the view (colour, shake) and the
 * audio (rumble). Plain data. See SurfaceDef in src/contracts.d.ts.
 * Multipliers are relative to tarmac = 1. Changing a physics value here means
 * bumping SIM_VERSION in constants.js.
 *
 * How the car uses them (src/sim/car.js): grip scales the sideways grip and the
 * yaw-rate cap; traction scales the whole drive force; braking scales the
 * brakes and the handbrake; dragMul scales v^2 drag; rollingDecel is a constant
 * m/s^2; looseness adds rotation (more under power), weakens the pull back out
 * of a slide and drops grip once sliding. Character:
 *   dirt  loose and driftable, tail out under power, comes back
 *   sand  bogs down: heavy drag and rolling loss, weak drive, short top speed
 *   ice   almost no grip or braking, very little drag: carry the right speed in
 */
export const SURFACES = {
  tarmac: { id: 'tarmac', name: 'Tarmac', grip: 1.0,  traction: 1.0,  braking: 1.0,  dragMul: 1.0, rollingDecel: 0.15, looseness: 0.0,  roughness: 0.0,  color: 0x3b3e44 },
  grass:  { id: 'grass',  name: 'Grass',  grip: 0.5,  traction: 0.5,  braking: 0.5,  dragMul: 3.0, rollingDecel: 1.5,  looseness: 0.3,  roughness: 0.5,  color: 0x4c9a3f },
  dirt:   { id: 'dirt',   name: 'Dirt',   grip: 0.72, traction: 0.75, braking: 0.7,  dragMul: 1.3, rollingDecel: 0.5,  looseness: 0.55, roughness: 0.6,  color: 0x8a6a45 },
  sand:   { id: 'sand',   name: 'Sand',   grip: 0.6,  traction: 0.55, braking: 0.65, dragMul: 2.4, rollingDecel: 1.6,  looseness: 0.35, roughness: 0.35, color: 0xd9c48a },
  ice:    { id: 'ice',    name: 'Ice',    grip: 0.28, traction: 0.35, braking: 0.3,  dragMul: 0.5, rollingDecel: 0.05, looseness: 1.0,  roughness: 0.05, color: 0xbfe3f2 },
};

/** Surface definition for an id; tarmac for an unknown id. */
export function surfaceOf(id) {
  return SURFACES[id] || SURFACES.tarmac;
}
