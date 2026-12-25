/** Player settings, kept in localStorage. Never throws. */
import { POWER_RANGE, TOP_SPEED_RANGE } from './sim/tuning.js';

const KEY = 'ghostlap.settings';

const DEFAULTS = Object.freeze({
  soundEnabled: true, volume: 0.6, waitForReady: false, unlockAll: false, carPower: 1, carTopSpeed: 1, carGripAssist: true,
});

function toNumber(value) {
  return typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
}

function coerce(key, value, fallback) {
  if (key === 'carPower' || key === 'carTopSpeed') {
    const n = toNumber(value);
    if (!Number.isFinite(n)) return 1;
    const { min, max, step } = key === 'carPower' ? POWER_RANGE : TOP_SPEED_RANGE;
    return Math.min(max, Math.max(min, Math.round(n / step) * step));
  }
  if (key === 'volume') {
    const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
    if (!Number.isFinite(n)) return fallback;
    return Math.min(1, Math.max(0, n));
  }
  return value === undefined || value === null ? fallback : Boolean(value);
}

/** Merge a patch over a base, keeping only known keys. */
function merge(base, patch) {
  const out = { ...base };
  if (patch && typeof patch === 'object') {
    for (const key of Object.keys(DEFAULTS)) {
      if (Object.prototype.hasOwnProperty.call(patch, key)) out[key] = coerce(key, patch[key], out[key]);
    }
  }
  return out;
}

export function createSettingsStore(storage = globalThis.localStorage) {
  let current = { ...DEFAULTS };
  try {
    const raw = storage ? storage.getItem(KEY) : null;
    if (raw != null) current = merge(DEFAULTS, JSON.parse(raw));
  } catch {
    current = { ...DEFAULTS };
  }

  return {
    get() {
      return { ...current };
    },
    set(patch) {
      current = merge(current, patch);
      try {
        if (storage) storage.setItem(KEY, JSON.stringify(current));
      } catch {
        // keep the in-memory value
      }
      return { ...current };
    },
  };
}
