// Track geometry: closed centripetal Catmull-Rom centreline, resampled by arc
// length, plus the surface query the car calls every tick.
//
// Plan view: s, lateral and length are measured in the xz plane. The spline
// carries two more channels with the same weights as x and z: the centre
// height y and the cross slope (bank). They are resampled with the centreline.
//
// Height of the ground at track coordinates (s, l):
//   centre  hc(s): cubic Hermite through the sample heights with central-
//           difference slopes, so the slope is continuous (no load spikes).
//   road    |l| <= halfWidth: hc(s) - l * tan(bank(s)), bank also Hermite
//           (continuous rate). bank > 0 lowers the right edge.
//   bank    outside an edge the grass falls from that edge's height to 0 over
//           embankmentSlope horizontal metres per metre of drop.
//   ramps   on the road inside a ramp's span, plus the wedge height (query only).
// Every height is clamped at 0. surfaceAt() is the same surface without ramps.
//
// The normal is the true unit normal of that surface: the gradient in track
// coordinates (dh/ds, dh/dl) mapped to the world through the Jacobian of the
// plan-view mapping (s, l) -> centre(s) + l * right(s).
//
// Tracks without any height, bank or ramp keep the milestone-2 projection onto
// the polyline segments (bit-identical behaviour on the flat tracks). Tracks
// with relief project along the interpolated right vector instead, which is the
// exact inverse of surfaceAt(): s and lateral are continuous everywhere, so the
// height has no steps on the inside of corners.

import { estimateRaceTime, medalsFromEstimate } from './medals.js';

const SAMPLE_SPACING = 1; // target metres between centreline samples
const DENSE_PER_METRE = 4; // spline evaluations per metre of chord before resampling
const LOCAL_WINDOW = 40; // samples searched either side of the hint
const FAR_MARGIN = 3; // local result further than halfWidth + this triggers a global search
const SWITCH_GAIN = 2; // a global result must be this much closer (m) to replace the local one
const DEFAULT_EMBANKMENT = 1.5; // horizontal metres per metre of drop beside raised road
const MIN_STRETCH = 0.2; // floor on the mapping's Jacobian far inside a tight corner (where it would fold)
const CURV_SPAN = 2; // samples either side for the curvature (smooths point rounding on straights)

/** Centripetal Catmull-Rom point between p1 and p2 (Barry-Goldman form), u in [0, 1]. Carries y and bank. */
function catmullRom(p0, p1, p2, p3, u) {
  const knot = (a, b) => Math.max(Math.sqrt(Math.hypot(b.x - a.x, b.z - a.z)), 1e-6);
  const t0 = 0;
  const t1 = t0 + knot(p0, p1);
  const t2 = t1 + knot(p1, p2);
  const t3 = t2 + knot(p2, p3);
  const t = t1 + (t2 - t1) * u;
  const lerp = (a, b, ta, tb) => {
    const wa = (tb - t) / (tb - ta);
    const wb = (t - ta) / (tb - ta);
    return { x: a.x * wa + b.x * wb, z: a.z * wa + b.z * wb, y: a.y * wa + b.y * wb, b: a.b * wa + b.b * wb };
  };
  const a1 = lerp(p0, p1, t0, t1);
  const a2 = lerp(p1, p2, t1, t2);
  const a3 = lerp(p2, p3, t2, t3);
  const b1 = lerp(a1, a2, t0, t2);
  const b2 = lerp(a2, a3, t1, t3);
  return lerp(b1, b2, t1, t2);
}

/** Dense polyline along the closed spline, starting at points[0]. Not closed (last != first). */
function densePolyline(points) {
  const n = points.length;
  const pts = points.map((p) => ({ x: p.x, z: p.z, y: p.y ?? 0, b: p.bank ?? 0 }));
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const chord = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const steps = Math.max(16, Math.ceil(chord * DENSE_PER_METRE));
    for (let k = 0; k < steps; k++) out.push(catmullRom(p0, p1, p2, p3, k / steps));
  }
  return out;
}

const wrap = (s, length) => ((s % length) + length) % length;

/**
 * Surface lookup by lap fraction from TrackDef.surfaces. Zones cover [from, to),
 * wrap past the start line when to < from, and a later zone overrides an
 * earlier one. Road not covered is 'tarmac'.
 */
function surfaceZones(def) {
  const zones = Array.isArray(def.surfaces) ? def.surfaces : [];
  return (f) => {
    let id = 'tarmac';
    for (const z of zones) {
      const inside = z.to >= z.from ? f >= z.from && f < z.to : f >= z.from || f < z.to;
      if (inside) id = z.surface;
    }
    return id;
  };
}

export function createTrack(def) {
  if (!def || !Array.isArray(def.points) || def.points.length < 4) {
    throw new Error('TrackDef needs at least 4 points');
  }
  const halfWidthDefault = def.width / 2;
  const zoneAt = surfaceZones(def);
  const startOffset = def.startOffset ?? 8;
  const embankmentSlope = def.embankmentSlope ?? DEFAULT_EMBANKMENT;
  const defRamps = Array.isArray(def.ramps) ? def.ramps : [];
  const relief = defRamps.length > 0 || def.points.some((p) => (p.y ?? 0) !== 0 || (p.bank ?? 0) !== 0);

  // 1. Dense spline and its cumulative arc length (closed back to the first point).
  const dense = densePolyline(def.points);
  const m = dense.length;
  const cum = new Float64Array(m + 1);
  for (let i = 1; i <= m; i++) {
    const a = dense[i - 1];
    const b = dense[i % m];
    cum[i] = cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z);
  }
  const length = cum[m];

  // 2. Resample at uniform arc length.
  const count = Math.max(8, Math.round(length / SAMPLE_SPACING));
  const ds = length / count;
  const px = new Float64Array(count);
  const pz = new Float64Array(count);
  const py = new Float64Array(count); // centre height, >= 0
  const pb = new Float64Array(count); // bank, radians
  let j = 0;
  for (let i = 0; i < count; i++) {
    const s = i * ds;
    while (cum[j + 1] < s) j++;
    const a = dense[j];
    const b = dense[(j + 1) % m];
    const f = (s - cum[j]) / Math.max(cum[j + 1] - cum[j], 1e-12);
    px[i] = a.x + (b.x - a.x) * f;
    pz[i] = a.z + (b.z - a.z) * f;
    py[i] = Math.max(0, a.y + (b.y - a.y) * f);
    pb[i] = a.b + (b.b - a.b) * f;
  }

  // 3. Tangents (central difference), slopes and plan-view curvature per sample.
  const tx = new Float64Array(count);
  const tz = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const ip = (i - 1 + count) % count;
    const inx = (i + 1) % count;
    let x = px[inx] - px[ip];
    let z = pz[inx] - pz[ip];
    const tl = Math.hypot(x, z) || 1;
    tx[i] = x / tl;
    tz[i] = z / tl;
  }
  const slope = new Float64Array(count); // dh/ds at the centreline
  const bankRate = new Float64Array(count); // d(bank)/ds
  const curv = new Float64Array(count); // 1/m, > 0 turning left
  for (let i = 0; i < count; i++) {
    const ip = (i - 1 + count) % count;
    const inx = (i + 1) % count;
    slope[i] = (py[inx] - py[ip]) / (2 * ds);
    bankRate[i] = (pb[inx] - pb[ip]) / (2 * ds);
    // heading change over +-CURV_SPAN samples. Left turn = yaw increasing; with
    // tangent (sin yaw, cos yaw) that is a.z*b.x - a.x*b.z > 0
    const ia = (i - CURV_SPAN + count) % count;
    const ib = (i + CURV_SPAN) % count;
    const cross = tz[ia] * tx[ib] - tx[ia] * tz[ib];
    const dot = tx[ia] * tx[ib] + tz[ia] * tz[ib];
    curv[i] = Math.atan2(cross, dot) / (2 * CURV_SPAN * ds);
  }

  const samples = new Array(count);
  let maxHeight = 0;
  for (let i = 0; i < count; i++) {
    samples[i] = {
      s: i * ds,
      pos: { x: px[i], y: py[i], z: pz[i] },
      tangent: { x: tx[i], y: 0, z: tz[i] },
      right: { x: -tz[i], y: 0, z: tx[i] },
      halfWidth: halfWidthDefault,
      surface: zoneAt((i * ds) / length),
      slope: slope[i],
      bank: pb[i],
      curvature: curv[i],
    };
    if (py[i] > maxHeight) maxHeight = py[i];
  }

  // 4. Ramps, in driving order.
  const ramps = defRamps
    .map((r) => {
      const sLip = wrap(r.at * length, length);
      return { sStart: wrap(sLip - r.length, length), sLip, height: r.height };
    })
    .sort((a, b) => a.sLip - b.sLip);
  const rampLen = ramps.map((r) => wrap(r.sLip - r.sStart, length) || length);

  // ---- centreline evaluation ----

  /** Index and fraction of s within its sample segment. Shared by every evaluator. */
  function locate(sIn) {
    const s = wrap(sIn, length);
    const fi = s / ds;
    const i0 = Math.floor(fi) % count;
    return { s, i0, i1: (i0 + 1) % count, f: fi - Math.floor(fi) };
  }

  // Scratch result of centreAt (avoids allocation in the per-tick path).
  const C = { h: 0, dh: 0, bank: 0, dbank: 0, curv: 0 };
  /** Centre height, its slope, bank, bank rate and curvature at (i0, i1, f). */
  function centreAt(i0, i1, f) {
    const h0 = py[i0];
    const h1 = py[i1];
    const m0 = slope[i0] * ds;
    const m1 = slope[i1] * ds;
    const f2 = f * f;
    const f3 = f2 * f;
    let h = (2 * f3 - 3 * f2 + 1) * h0 + (f3 - 2 * f2 + f) * m0 + (-2 * f3 + 3 * f2) * h1 + (f3 - f2) * m1;
    let dh = ((6 * f2 - 6 * f) * h0 + (3 * f2 - 4 * f + 1) * m0 + (-6 * f2 + 6 * f) * h1 + (3 * f2 - 2 * f) * m1) / ds;
    if (h <= 0) {
      h = 0;
      dh = 0;
    }
    // bank: the same Hermite form, so the cross slope and its rate are continuous
    const b0 = pb[i0];
    const b1 = pb[i1];
    const k0 = bankRate[i0] * ds;
    const k1 = bankRate[i1] * ds;
    C.h = h;
    C.dh = dh;
    C.bank = (2 * f3 - 3 * f2 + 1) * b0 + (f3 - 2 * f2 + f) * k0 + (-2 * f3 + 3 * f2) * b1 + (f3 - f2) * k1;
    C.dbank = ((6 * f2 - 6 * f) * b0 + (3 * f2 - 4 * f + 1) * k0 + (-6 * f2 + 6 * f) * b1 + (3 * f2 - 2 * f) * k1) / ds;
    C.curv = curv[i0] + (curv[i1] - curv[i0]) * f;
    return C;
  }

  function sampleAt(sIn) {
    const { s, i0, i1, f } = locate(sIn);
    const a = samples[i0];
    const b = samples[i1];
    let x = a.tangent.x + (b.tangent.x - a.tangent.x) * f;
    let z = a.tangent.z + (b.tangent.z - a.tangent.z) * f;
    const tl = Math.hypot(x, z) || 1;
    x /= tl;
    z /= tl;
    const c = centreAt(i0, i1, f);
    return {
      s,
      pos: {
        x: a.pos.x + (b.pos.x - a.pos.x) * f,
        y: c.h,
        z: a.pos.z + (b.pos.z - a.pos.z) * f,
      },
      tangent: { x, y: 0, z },
      right: { x: -z, y: 0, z: x },
      halfWidth: a.halfWidth + (b.halfWidth - a.halfWidth) * f,
      surface: zoneAt(s / length),
      slope: c.dh,
      bank: c.bank,
      curvature: c.curv,
    };
  }

  /** Wedge height and its rise per metre of s at s (0, 0 outside every ramp). */
  const W = { h: 0, dh: 0 };
  function wedgeAt(s) {
    W.h = 0;
    W.dh = 0;
    for (let k = 0; k < ramps.length; k++) {
      const d = wrap(s - ramps[k].sStart, length);
      if (d < rampLen[k]) {
        W.dh = ramps[k].height / rampLen[k];
        W.h = W.dh * d;
        break;
      }
    }
    return W;
  }

  // Scratch ground result: height and the gradient in track coordinates.
  const GR = { h: 0, gs: 0, gl: 0, onTrack: true };
  /**
   * Ground height at (s, l) and its partial derivatives dh/ds (per metre of s)
   * and dh/dl. withRamps adds the wedges on the road.
   */
  function groundAt(i0, i1, f, s, l, withRamps) {
    const c = centreAt(i0, i1, f);
    const hw = halfWidthDefault;
    const tb = Math.tan(c.bank);
    const sec2 = 1 + tb * tb;
    if (Math.abs(l) <= hw) {
      let h = c.h - l * tb;
      let gs = c.dh - l * c.dbank * sec2;
      let gl = -tb;
      if (h <= 0) {
        h = 0;
        gs = 0;
        gl = 0;
      }
      if (withRamps && ramps.length) {
        const w = wedgeAt(s);
        if (w.h > 0 || w.dh > 0) {
          h += w.h;
          gs += w.dh;
        }
      }
      GR.h = h;
      GR.gs = gs;
      GR.gl = gl;
      GR.onTrack = true;
      return GR;
    }
    const side = l > 0 ? 1 : -1;
    let he = c.h - side * hw * tb; // edge height
    let ges = c.dh - side * hw * c.dbank * sec2;
    if (he <= 0) {
      he = 0;
      ges = 0;
    }
    const h = he - (Math.abs(l) - hw) / embankmentSlope;
    if (h <= 0) {
      GR.h = 0;
      GR.gs = 0;
      GR.gl = 0;
    } else {
      GR.h = h;
      GR.gs = ges;
      GR.gl = -side / embankmentSlope;
    }
    GR.onTrack = false;
    return GR;
  }

  /** World ground point at (s, lateral), ramps excluded. */
  function surfaceAt(sIn, lateral) {
    const { s, i0, i1, f } = locate(sIn);
    const a = samples[i0];
    const b = samples[i1];
    let x = a.tangent.x + (b.tangent.x - a.tangent.x) * f;
    let z = a.tangent.z + (b.tangent.z - a.tangent.z) * f;
    const tl = Math.hypot(x, z) || 1;
    x /= tl;
    z /= tl;
    const g = groundAt(i0, i1, f, s, lateral, false);
    return {
      x: a.pos.x + (b.pos.x - a.pos.x) * f + -z * lateral,
      y: g.h,
      z: a.pos.z + (b.pos.z - a.pos.z) * f + x * lateral,
    };
  }

  // ---- projection ----

  function nearestSampleIn(x, z, from, to) {
    let best = -1;
    let bestD = Infinity;
    for (let k = from; k <= to; k++) {
      const i = ((k % count) + count) % count;
      const dx = x - px[i];
      const dz = z - pz[i];
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    return best;
  }

  /** Milestone-2 projection onto the two polyline segments around sample k. Returns { s, dist, lateral }. */
  function refineFlat(x, z, k) {
    let bestS = 0;
    let bestD = Infinity;
    let bestLat = 0;
    for (let seg = k - 1; seg <= k; seg++) {
      const ia = ((seg % count) + count) % count;
      const ib = (ia + 1) % count;
      const ax = px[ia];
      const az = pz[ia];
      const ex = px[ib] - ax;
      const ez = pz[ib] - az;
      const el2 = ex * ex + ez * ez;
      let t = ((x - ax) * ex + (z - az) * ez) / el2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + ex * t;
      const qz = az + ez * t;
      const dx = x - qx;
      const dz = z - qz;
      const d = Math.hypot(dx, dz);
      if (d < bestD) {
        bestD = d;
        bestS = ia * ds + t * ds;
        // right of segment direction (ex, ez) is (-ez, ex)
        const side = dx * -ez + dz * ex;
        bestLat = side >= 0 ? d : -d;
      }
    }
    return { s: wrap(bestS, length), dist: bestD, lateral: bestLat };
  }

  /**
   * Projection along the interpolated right vector: finds t in a segment with
   * p = c(t) + l * r(t) / |r(t)|, the inverse of surfaceAt(). Falls back to the
   * segment projection when no segment around k contains the point.
   */
  function refineSmooth(x, z, k) {
    let bestS = 0;
    let bestLat = Infinity;
    for (let seg = k - 1; seg <= k; seg++) {
      const ia = ((seg % count) + count) % count;
      const ib = (ia + 1) % count;
      const ax = px[ia];
      const az = pz[ia];
      const ex = px[ib] - ax;
      const ez = pz[ib] - az;
      const rax = -tz[ia];
      const raz = tx[ia];
      const dx = -tz[ib] - rax;
      const dz = tx[ib] - raz;
      const wx = x - ax;
      const wz = z - az;
      // cross(w - t e, ra + t d) = 0  ->  A t^2 + B t + C = 0
      const A = -(ex * dz - ez * dx);
      const B = wx * dz - wz * dx - (ex * raz - ez * rax);
      const Cc = wx * raz - wz * rax;
      let r1 = NaN;
      let r2 = NaN;
      if (Math.abs(A) < 1e-12 * (Math.abs(B) + 1e-300)) {
        r1 = -Cc / B;
      } else {
        const disc = B * B - 4 * A * Cc;
        if (disc >= 0) {
          const q = -0.5 * (B + (B >= 0 ? 1 : -1) * Math.sqrt(disc));
          r1 = q / A;
          r2 = q !== 0 ? Cc / q : NaN;
        }
      }
      for (const t of [r1, r2]) {
        if (!(t >= -1e-9 && t <= 1 + 1e-9)) continue;
        const tt = t < 0 ? 0 : t > 1 ? 1 : t;
        const rx = rax + dx * tt;
        const rz = raz + dz * tt;
        const rl = Math.hypot(rx, rz) || 1;
        const lat = ((x - ax - ex * tt) * rx + (z - az - ez * tt) * rz) / rl;
        if (Math.abs(lat) < Math.abs(bestLat)) {
          bestLat = lat;
          bestS = ia * ds + tt * ds;
        }
      }
    }
    if (bestLat === Infinity) return refineFlat(x, z, k);
    return { s: wrap(bestS, length), dist: Math.abs(bestLat), lateral: bestLat };
  }

  const refine = relief ? refineSmooth : refineFlat;

  /** Query result at track coordinates. Flat tracks: height 0, straight up. */
  function result(s, lateral) {
    const hw = halfWidthDefault;
    const onTrack = Math.abs(lateral) <= hw;
    const surface = onTrack ? zoneAt(s / length) : 'grass';
    if (!relief) return { s, lateral, height: 0, normal: { x: 0, y: 1, z: 0 }, onTrack, surface };
    const { i0, i1, f } = locate(s);
    const g = groundAt(i0, i1, f, s, lateral, true);
    let normal;
    if (g.gs === 0 && g.gl === 0) {
      normal = { x: 0, y: 1, z: 0 };
    } else {
      // Jacobian of the plan-view mapping p(s, l) = c(s) + l * rhat(s):
      //   dp/ds = segment direction + l * drhat/ds,  dp/dl = rhat.
      // The world gradient G solves G . dp/ds = gs and G . dp/dl = gl.
      const ex = (px[i1] - px[i0]) / ds;
      const ez = (pz[i1] - pz[i0]) / ds;
      const rax = -tz[i0];
      const raz = tx[i0];
      const dx = -tz[i1] - rax;
      const dz = tx[i1] - raz;
      const rx = rax + dx * f;
      const rz = raz + dz * f;
      const rl = Math.hypot(rx, rz) || 1;
      const ux = rx / rl;
      const uz = rz / rl;
      const proj = ux * dx + uz * dz;
      const psx = ex + (lateral * (dx - ux * proj)) / (rl * ds);
      const psz = ez + (lateral * (dz - uz * proj)) / (rl * ds);
      let det = psx * uz - psz * ux;
      // far inside a tight corner the mapping folds; keep the gradient finite
      if (Math.abs(det) < MIN_STRETCH) det = det < 0 ? -MIN_STRETCH : MIN_STRETCH;
      const gx = (g.gs * uz - g.gl * psz) / det;
      const gz = (g.gl * psx - g.gs * ux) / det;
      const nl = Math.sqrt(gx * gx + 1 + gz * gz);
      normal = { x: -gx / nl, y: 1 / nl, z: -gz / nl };
    }
    return { s, lateral, height: g.h, normal, onTrack, surface };
  }

  function query(x, z, hintS) {
    let res = null;
    if (hintS !== undefined && hintS !== null && Number.isFinite(hintS)) {
      const hi = Math.round(wrap(hintS, length) / ds);
      const k = nearestSampleIn(x, z, hi - LOCAL_WINDOW, hi + LOCAL_WINDOW);
      const atEdge = k <= hi - LOCAL_WINDOW || k >= hi + LOCAL_WINDOW;
      res = refine(x, z, k);
      const far = res.dist > halfWidthDefault + FAR_MARGIN;
      if (atEdge || far) {
        const g = refine(x, z, nearestSampleIn(x, z, 0, count - 1));
        if (atEdge || g.dist < res.dist - SWITCH_GAIN) res = g;
      }
    } else {
      res = refine(x, z, nearestSampleIn(x, z, 0, count - 1));
    }
    return result(res.s, res.lateral);
  }

  const cpCount = def.checkpoints.length + 1;
  const checkpoints = def.checkpoints.map((f, index) => ({
    ...sampleAt(f * length),
    index,
    isFinish: false,
  }));
  checkpoints.push({ ...sampleAt(0), index: cpCount - 1, isFinish: true });

  const grid = sampleAt(length - startOffset);
  const start = {
    x: grid.pos.x,
    y: grid.pos.y,
    z: grid.pos.z,
    yaw: Math.atan2(grid.tangent.x, grid.tangent.z),
    pitch: 0,
    roll: 0,
  };
  if (relief) {
    // up axis = ground normal (see Pose in contracts.d.ts)
    const n = result(length - startOffset, 0).normal;
    const fwd = n.x * grid.tangent.x + n.z * grid.tangent.z;
    const rgt = n.x * grid.right.x + n.z * grid.right.z;
    start.pitch = Math.atan2(fwd, n.y);
    start.roll = Math.asin(Math.max(-1, Math.min(1, rgt)));
  }

  const track = {
    def,
    id: def.id,
    name: def.name,
    version: def.version,
    laps: def.laps,
    length,
    samples,
    checkpoints,
    start,
    ramps,
    embankmentSlope,
    maxHeight,
    medals: null,
    sampleAt,
    surfaceAt,
    query,
  };
  track.medals = def.medals ? { ...def.medals } : medalsFromEstimate(estimateRaceTime(track));
  return track;
}
