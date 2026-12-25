/**
 * Pure audio logic: no Web Audio, no DOM. Used by audio.js and the tests.
 */
import { surfaceOf } from '../sim/surfaces.js';

/** Speed (m/s) at which each gear shifts up. Five gears across 0-55 m/s. */
export const UPSHIFT_SPEEDS = [11, 22, 33, 44];
/** Shift down this far below the upshift speed (hysteresis band, m/s). */
export const SHIFT_HYSTERESIS = 1.5;
/** Road speed at which each gear reaches full engine speed. */
export const GEAR_TOP_SPEEDS = [13, 24, 35, 46, 58];
export const IDLE_ENGINE_SPEED = 0.18;
export const SKID_THRESHOLD = 0.15;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Pick the gear for a road speed, keeping the previous gear inside the
 * hysteresis band. Returns a gear index 0..4.
 */
export function gearFor(speed, prevGear = 0) {
  const v = Math.abs(speed) || 0;
  let g = clamp(prevGear | 0, 0, UPSHIFT_SPEEDS.length);
  while (g < UPSHIFT_SPEEDS.length && v >= UPSHIFT_SPEEDS[g]) g++;
  while (g > 0 && v < UPSHIFT_SPEEDS[g - 1] - SHIFT_HYSTERESIS) g--;
  return g;
}

/** Gear-stretch factor from AudioFrame.speedScale: clamped to 0.5..5, bad values (0, negative, NaN, junk) count as 1. */
export function speedScaleOf(scale) {
  const n = Number(scale);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return clamp(n, 0.5, 5);
}

/**
 * Road speed -> { gear, engineSpeed } with engineSpeed in IDLE..1. `scale`
 * stretches the faked gears: speed is divided by it first.
 */
export function engineFromSpeed(speed, prevGear = 0, out = { gear: 0, engineSpeed: IDLE_ENGINE_SPEED }, scale = 1) {
  const v = (Math.abs(speed) || 0) / speedScaleOf(scale);
  const gear = gearFor(v, prevGear);
  out.gear = gear;
  out.engineSpeed = clamp(IDLE_ENGINE_SPEED + (1 - IDLE_ENGINE_SPEED) * (v / GEAR_TOP_SPEEDS[gear]), IDLE_ENGINE_SPEED, 1);
  return out;
}

/** Create a reusable targets object. */
export function createTargets() {
  return {
    engineFreq: 0, engineCutoff: 0, engineGain: 0,
    skidGain: 0, skidFreq: 0, skidQ: 1,
    rumbleGain: 0, rumbleCutoff: 0,
  };
}

/**
 * Map an AudioFrame and engine speed to target parameter values. Writes into
 * `out` (no allocation) and returns it.
 */
export function computeTargets(frame, engineSpeed, out = createTargets()) {
  const speed = Math.abs(frame.speed) || 0;
  const throttle = clamp(frame.throttle || 0, 0, 1);
  const slip = clamp(frame.slip || 0, 0, 1);
  const es = clamp(engineSpeed + (frame.grounded === false ? 0.12 : 0), 0, 1.15);
  const surf = surfaceOf(frame.surface);

  // Fundamental pitch (Hz) and tone.
  out.engineFreq = 32 + 118 * es;
  out.engineCutoff = 260 + 900 * es + 2400 * throttle * (0.4 + 0.6 * es);

  if (!frame.active) {
    out.engineGain = 0;
    out.skidGain = 0;
    out.rumbleGain = 0;
  } else {
    out.engineGain = 0.07 + 0.2 * throttle + 0.05 * es;

    let skidMax = 0.4;
    if (surf.id === 'ice') skidMax = 0.1;
    out.skidGain = slip > SKID_THRESHOLD ? ((slip - SKID_THRESHOLD) / (1 - SKID_THRESHOLD)) * skidMax : 0;

    out.rumbleGain = Math.min(0.5, surf.roughness * (speed / 55) * 0.7);
  }

  // Skid colour: tyre squeal on tarmac, gravel on loose surfaces, hiss on ice.
  if (surf.id === 'ice') {
    out.skidFreq = 3800 + speed * 10;
    out.skidQ = 0.8;
  } else if (surf.looseness >= 0.3) {
    out.skidFreq = 550 + speed * 9;
    out.skidQ = 0.9;
  } else {
    out.skidFreq = 1500 + speed * 22;
    out.skidQ = 7;
  }
  out.rumbleCutoff = 110 + Math.min(speed, 55) * 5 + surf.roughness * 150;
  return out;
}

/**
 * One step for a frame: gear and engine speed from frame.speed / frame.speedScale,
 * then the target parameters. Writes into `state` and `out`, returns `out`.
 */
export function targetsForFrame(frame, prevGear, state, out = createTargets()) {
  engineFromSpeed(frame.speed, prevGear, state, frame.speedScale);
  return computeTargets(frame, state.engineSpeed, out);
}
