/**
 * Player-selected car strength, shared by race mode, stunt mode, the menu and
 * main.js. Plain data and pure functions. See CarTuning in src/contracts.d.ts.
 * All values are multipliers of the standard car.
 */

/** The standard car. Records, ghosts, medals and unlocks only count with this. */
export const STANDARD_TUNING = Object.freeze({ power: 1, topSpeed: 1 });

/**
 * Slider ranges. Acceleration goes much higher than top speed on purpose:
 * reaching k times the top speed in the same time takes about k * k times the
 * power, so a x5 top speed needs about x25 power to feel as lively as the
 * standard car.
 */
export const POWER_RANGE = Object.freeze({ min: 0.5, max: 25, step: 0.25 });
export const TOP_SPEED_RANGE = Object.freeze({ min: 0.5, max: 5, step: 0.25 });
/** grip is not a slider: it is 1, or set by the grip assist. Continuous. */
export const GRIP_RANGE = Object.freeze({ min: 0.5, max: 25 });

/** Older name, still used in places: the top-speed range. */
export const TUNING_RANGE = TOP_SPEED_RANGE;

/** Top speed of the standard car, for labels. */
export const STANDARD_TOP_SPEED_MS = 55;
export const STANDARD_TOP_SPEED_KMH = 198;

/** Seconds the standard race car takes to reach 90% of its top speed. */
export const STANDARD_TIME_TO_TOP_SPEED = 12.9;

function clampStep(v, range) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 1;
  return Math.min(range.max, Math.max(range.min, Math.round(n / range.step) * range.step));
}

function clampGrip(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 1;
  return Math.min(GRIP_RANGE.max, Math.max(GRIP_RANGE.min, n));
}

/**
 * A valid CarTuning from anything: missing or bad values become 1, others are
 * clamped (and the sliders' values snapped to their step).
 *
 * `grip` is written only when it is not 1. A missing grip means 1, so read it
 * with gripOf(). This keeps tunings recorded before grip existed, such as the
 * ones stored in saved runs and test fixtures, equal to what is produced now.
 */
export function normalizeTuning(t) {
  const out = {
    power: clampStep(t ? t.power : 1, POWER_RANGE),
    topSpeed: clampStep(t ? t.topSpeed : 1, TOP_SPEED_RANGE),
  };
  const grip = clampGrip(t ? t.grip ?? 1 : 1);
  if (grip !== 1) out.grip = grip;
  return out;
}

/** The grip multiplier of a tuning; 1 when it has none. */
export function gripOf(t) {
  return t && Number.isFinite(t.grip) ? t.grip : 1;
}

/** True when the tuning is the standard car (after normalising). */
export function isStandardTuning(t) {
  const n = normalizeTuning(t);
  return n.power === 1 && n.topSpeed === 1 && gripOf(n) === 1;
}

/**
 * Grip the grip assist gives a car: enough to take the same corner at the
 * car's higher top speed, which needs grip to grow with the square of speed.
 * Never below 1, so a slower car keeps the standard grip.
 */
export function assistGrip(topSpeed) {
  const k = Math.max(1, Number(topSpeed) || 1);
  return Math.min(GRIP_RANGE.max, k * k);
}

/** The CarTuning the menu's settings describe. */
export function tuningFromSettings(settings) {
  const power = settings ? settings.carPower : 1;
  const topSpeed = settings ? settings.carTopSpeed : 1;
  const base = normalizeTuning({ power, topSpeed });
  const assist = !settings || settings.carGripAssist !== false;
  return normalizeTuning({ power: base.power, topSpeed: base.topSpeed, grip: assist ? assistGrip(base.topSpeed) : 1 });
}

/**
 * Rough seconds to reach 90% of top speed on level tarmac, for the menu's hint.
 * The two cars gain speed differently: the race car's engine power scales with
 * `power` only, so the time grows with top speed squared (measured about 10%
 * quicker than this at high top speeds); the stunt car's engine power scales
 * with power times top speed, so the time grows with top speed.
 */
export function timeToTopSpeed(power, topSpeed, mode = 'race') {
  const n = normalizeTuning({ power, topSpeed });
  if (mode === 'stunt') return (STANDARD_TIME_TO_TOP_SPEED * n.topSpeed) / n.power;
  return (STANDARD_TIME_TO_TOP_SPEED * n.topSpeed * n.topSpeed) / n.power;
}
