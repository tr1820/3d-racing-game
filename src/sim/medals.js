// Medal targets: pure functions on race times, and the lap-time estimate that
// createTrack uses to derive a track's targets when its TrackDef has none.
//
// Estimate (quasi-steady, along the centreline, every ~1 m sample):
//   1. Cornering limit at each sample from the plan-view curvature, the
//      surface grip, the speed-dependent grip of car.js (gripAt), the bank and
//      the vertical curvature (crests unload the tyres, dips load them):
//        v^2 k cos(b) - g sin(b) <= grip(v) * (g cos(b) + v^2 k sin(b) + v^2 kv)
//      where b is the bank measured in favour of the turn.
//   2. Backward pass: braking (surface braking, load), drag, rolling and slope.
//   3. Forward pass over the whole race from rest on the grid: traction- then
//      power-limited drive, drag, rolling and slope, capped by 1 and 2. The
//      first lap is therefore a standing start, the others flying.
//   Time is plan-view distance stretched by the slope, over the mean speed.
// Ramps are ignored (their wedges are not part of the centreline height).

import { CAR, gripAt } from './car.js';
import { surfaceOf } from './surfaces.js';

/**
 * Medal target = estimate * factor. The estimate follows the centreline at the
 * car's limit; a driver using the road width beats it. Calibrated against the
 * test autopilot on all four tracks: the default (careful) autopilot runs at
 * 1.07-1.08 of the estimate, a clean near-limit autopilot at 0.97-1.01.
 *   gold   below the estimate: a committed, well-practised run
 *   silver clean, quick driving
 *   bronze a careful first run (the default autopilot earns it, with margin)
 */
export const MEDAL_FACTORS = { gold: 0.99, silver: 1.04, bronze: 1.1 };

/** Targets are rounded to this many seconds. */
const MEDAL_ROUNDING = 0.1;

const RANK = { bronze: 1, silver: 2, gold: 3 };
const BY_RANK = [null, 'bronze', 'silver', 'gold'];

/** The best medal a race time earns (a tie with the target earns it), or null. */
export function medalFor(time, medals) {
  if (!Number.isFinite(time) || !medals) return null;
  if (time <= medals.gold) return 'gold';
  if (time <= medals.silver) return 'silver';
  if (time <= medals.bronze) return 'bronze';
  return null;
}

/** The better of two medals; null when both are null. */
export function betterMedal(a, b) {
  const ra = RANK[a] || 0;
  const rb = RANK[b] || 0;
  return BY_RANK[Math.max(ra, rb)];
}

/** The next medal up from this time and its target; null once gold is earned. */
export function nextMedal(time, medals) {
  if (!medals) return null;
  const have = RANK[medalFor(time, medals)] || 0;
  if (have >= 3) return null;
  const medal = BY_RANK[have + 1];
  return { medal, time: medals[medal] };
}

/** Gold, silver and bronze from a race-time estimate. */
export function medalsFromEstimate(estimate) {
  const r = (t) => Math.round(t / MEDAL_ROUNDING) * MEDAL_ROUNDING;
  const gold = r(estimate * MEDAL_FACTORS.gold);
  const silver = Math.max(r(estimate * MEDAL_FACTORS.silver), gold + MEDAL_ROUNDING);
  const bronze = Math.max(r(estimate * MEDAL_FACTORS.bronze), silver + MEDAL_ROUNDING);
  return { gold: +gold.toFixed(3), silver: +silver.toFixed(3), bronze: +bronze.toFixed(3) };
}

const G = CAR.gravity;
const V_MAX = 120; // m/s, search ceiling for the cornering limit

/** Highest speed at which the tyres hold the sample's curvature (Infinity on a straight). */
function cornerLimit(k, bankFavour, kv, grip) {
  if (k < 1e-3) return Infinity; // radius over 1 km: a straight
  const cb = Math.cos(bankFavour);
  const sb = Math.sin(bankFavour);
  const holds = (v) => {
    const v2 = v * v;
    const need = v2 * k * cb - G * sb;
    const load = G * cb + v2 * k * sb + v2 * kv;
    return load > 0 && need <= gripAt(v) * grip * load;
  };
  if (holds(V_MAX)) return Infinity;
  let lo = 1;
  let hi = V_MAX;
  for (let it = 0; it < 30; it++) {
    const mid = 0.5 * (lo + hi);
    if (holds(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * Race time estimate in seconds for a Track (all laps, standing start from the
 * grid). Deterministic; a few milliseconds per track.
 */
export function estimateRaceTime(track) {
  const S = track.samples;
  const n = S.length;
  const ds = track.length / n;

  const vLim = new Float64Array(n);
  const stretch = new Float64Array(n); // path metres per plan metre
  const sinSlope = new Float64Array(n);
  const brakeA = new Float64Array(n);
  const tract = new Float64Array(n);
  const dragK = new Float64Array(n);
  const roll = new Float64Array(n);
  const kvA = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const smp = S[i];
    const surf = surfaceOf(smp.surface);
    const k = Math.abs(smp.curvature);
    const favour = smp.curvature > 0 ? -smp.bank : smp.bank;
    const kv = (S[(i + 1) % n].slope - S[(i - 1 + n) % n].slope) / (2 * ds);
    const st = Math.sqrt(1 + smp.slope * smp.slope);
    stretch[i] = st;
    sinSlope[i] = smp.slope / st;
    kvA[i] = kv / (st * st * st);
    vLim[i] = cornerLimit(k, favour, kvA[i], surf.grip);
    brakeA[i] = CAR.brakeAccel * surf.braking;
    tract[i] = surf.traction;
    dragK[i] = CAR.dragCoef * surf.dragMul;
    roll[i] = surf.rollingDecel;
  }
  // load factor (fraction of g pressing the tyres down) at speed v
  const loadAt = (i, v) => Math.max(0.05, 1 + (v * v * kvA[i]) / G);

  // Backward pass, periodic: twice round the loop so the wrap converges.
  const vb = Float64Array.from(vLim, (v) => Math.min(v, V_MAX));
  for (let pass = 0; pass < 2; pass++) {
    for (let k = n - 1; k >= 0; k--) {
      const i = k;
      const next = vb[(i + 1) % n];
      const v = next;
      const decel = brakeA[i] * loadAt(i, v) + dragK[i] * v * v + roll[i] + G * sinSlope[i];
      const reach = Math.sqrt(Math.max(0, next * next + 2 * Math.max(0.5, decel) * ds * stretch[i]));
      if (reach < vb[i]) vb[i] = reach;
    }
  }

  // Forward pass over the race distance from rest on the grid.
  const startOffset = track.def.startOffset ?? 8;
  const i0 = (Math.round((track.length - startOffset) / ds) + n) % n;
  const steps = track.laps * n + (n - i0) % n;
  let v = 0;
  let t = 0;
  for (let k = 0; k < steps; k++) {
    const i = (i0 + k) % n;
    const j = (i + 1) % n;
    const vs = Math.max(v, 0.5);
    const drive = tract[i] * Math.min(CAR.maxDriveAccel * loadAt(i, v), CAR.powerPerMass / Math.max(vs, 1));
    const a = drive - dragK[i] * v * v - roll[i] - G * sinSlope[i];
    let vn = Math.sqrt(Math.max(0.25, v * v + 2 * a * ds * stretch[i]));
    if (vn > vb[j]) vn = vb[j];
    t += (2 * ds * stretch[i]) / (v + vn);
    v = vn;
  }
  return t;
}
