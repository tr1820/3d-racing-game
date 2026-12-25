/**
 * Pure helpers for the Car block: the non-linear Acceleration slider scale and
 * the "time to top speed" text. No DOM, so they run in Node tests.
 *
 * The slider is a real range input over positions 0..POS_MAX. The first half of
 * the track covers MIN..KNEE (fine, 0.25 steps), the second half KNEE..MAX.
 */
import { POWER_RANGE } from '../sim/tuning.js';

export const POS_MAX = 1000;
export const KNEE = 5;
const HALF = POS_MAX / 2;

function snap(v) {
  const { min, max, step } = POWER_RANGE;
  return Math.min(max, Math.max(min, Math.round(v / step) * step));
}

/** Slider position (0..POS_MAX) to an acceleration value, snapped to the step. */
export function positionToPower(pos) {
  const p = Math.min(POS_MAX, Math.max(0, Number(pos) || 0));
  const { min, max } = POWER_RANGE;
  const v = p <= HALF ? min + ((KNEE - min) * p) / HALF : KNEE + ((max - KNEE) * (p - HALF)) / HALF;
  return snap(v);
}

/** Acceleration value to the slider position (an integer). */
export function powerToPosition(value) {
  const { min, max } = POWER_RANGE;
  const v = Math.min(max, Math.max(min, Number(value) || min));
  const p = v <= KNEE ? ((v - min) / (KNEE - min)) * HALF : HALF + ((v - KNEE) / (max - KNEE)) * HALF;
  return Math.round(p);
}

/** One keyboard step: 0.25 below 5, 1 from 5 upward. dir is +1 or -1. */
export function stepPower(value, dir) {
  const v = snap(value);
  let next;
  if (dir > 0) next = v < KNEE ? v + POWER_RANGE.step : Math.floor(v) + 1;
  else next = v <= KNEE ? v - POWER_RANGE.step : Math.ceil(v) - 1;
  return snap(next);
}

/** "about 13 s" (whole seconds up to 99), "about 2.5 min" (one decimal under 10 min). */
export function formatTimeToTop(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s < 0) return 'about 0 s';
  if (Math.round(s) <= 99) return `about ${Math.round(s)} s`;
  const m = s / 60;
  return m < 9.95 ? `about ${m.toFixed(1)} min` : `about ${Math.round(m)} min`;
}
