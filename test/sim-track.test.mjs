import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTrack } from '../src/sim/track.js';
import { TRACKS } from '../src/sim/tracks/index.js';
import { SURFACES } from '../src/sim/surfaces.js';
import { estimateRaceTime, medalsFromEstimate, MEDAL_FACTORS } from '../src/sim/medals.js';
import { turtlePoints, testOval } from './helpers/autopilot.mjs';

const NEIGHBOUR_S = 40; // samples closer than this along the track are neighbours
const MARGIN = 13; // metres beyond the road width between non-neighbouring parts (25 m centreline to centreline)
const MIN_RADIUS = 17; // tightest allowed corner radius, metres, measured over +-4 m
const RELIEF = new Set(['ridgeway', 'highline']); // tracks with height, bank or ramps

const hasRelief = (def) => (def.ramps?.length ?? 0) > 0 || def.points.some((p) => (p.y ?? 0) !== 0 || (p.bank ?? 0) !== 0);
/** True when s lies on a ramp's wedge or within `margin` metres after its lip. */
function nearRamp(t, s, margin = 1) {
  return t.ramps.some((r) => {
    const d = (((s - r.sStart) % t.length) + t.length) % t.length;
    const span = (((r.sLip - r.sStart) % t.length) + t.length) % t.length;
    return d < span + margin || d > t.length - margin;
  });
}

/**
 * Grass-bank extent on each side of every sample, from the centreline: half
 * width plus that edge's height times embankmentSlope.
 */
function bankExtents(t) {
  const hw = t.def.width / 2;
  return t.samples.map((smp) => {
    const tb = Math.tan(smp.bank);
    return {
      L: hw + Math.max(0, smp.pos.y + hw * tb) * t.embankmentSlope,
      R: hw + Math.max(0, smp.pos.y - hw * tb) * t.embankmentSlope,
    };
  });
}

/** Smallest corner radius along the centreline, from the tangent change over +-4 samples. */
function minRadius(t) {
  const S = t.samples;
  const n = S.length;
  const span = 4;
  let min = Infinity;
  for (let i = 0; i < n; i++) {
    const a = S[(i - span + n) % n].tangent;
    const b = S[(i + span) % n].tangent;
    const ang = Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z));
    if (ang > 1e-9) min = Math.min(min, (2 * span * t.length) / n / ang);
  }
  return min;
}

test('TRACKS is a non-empty list with unique ids', () => {
  assert.ok(TRACKS.length > 0);
  assert.equal(new Set(TRACKS.map((t) => t.id)).size, TRACKS.length);
});

for (const def of TRACKS) {
  test(`track sanity: ${def.id}`, () => {
    const t = createTrack(def);
    assert.equal(t.id, def.id);
    assert.ok(t.length > 300 && t.length < 5000, `length ${t.length}`);
    if (def.id === 'meadow-loop') assert.ok(t.length >= 700 && t.length <= 900, `length ${t.length}`);

    const S = t.samples;
    const n = S.length;
    for (let i = 0; i < n; i++) {
      const a = S[i];
      const b = S[(i + 1) % n];
      const gap = Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
      assert.ok(gap > 0.9 && gap < 1.1, `sample gap ${gap} at ${i}`);
      assert.ok(Math.abs(Math.hypot(a.tangent.x, a.tangent.y, a.tangent.z) - 1) < 1e-9);
      assert.ok(Math.abs(Math.hypot(a.right.x, a.right.y, a.right.z) - 1) < 1e-9);
      assert.ok(Math.abs(a.tangent.x * a.right.x + a.tangent.z * a.right.z) < 1e-9);
      if (i > 0) assert.ok(a.s > S[i - 1].s);
      assert.ok(a.s >= 0 && a.s < t.length);
    }
    assert.equal(S[0].s, 0);
    assert.ok(Math.hypot(S[0].pos.x - def.points[0].x, S[0].pos.z - def.points[0].z) < 1e-6, 's = 0 at first point');

    // checkpoints
    assert.equal(t.checkpoints.length, def.checkpoints.length + 1);
    t.checkpoints.forEach((cp, i) => {
      assert.equal(cp.index, i);
      assert.equal(cp.isFinish, i === t.checkpoints.length - 1);
    });
    const inter = t.checkpoints.slice(0, -1);
    for (let i = 1; i < inter.length; i++) assert.ok(inter[i].s > inter[i - 1].s);
    assert.equal(t.checkpoints.at(-1).s, 0);

    // start pose
    const st = t.start;
    const sq = t.query(st.x, st.z);
    const off = def.startOffset ?? 8;
    assert.ok(Math.abs(sq.s - (t.length - off)) < 0.05, `start s ${sq.s}`);
    assert.ok(Math.abs(sq.lateral) < 0.05);
    const tan = t.sampleAt(sq.s).tangent;
    assert.ok(Math.sin(st.yaw) * tan.x + Math.cos(st.yaw) * tan.z > 0.999, 'start faces along the track');

    // no part of the road comes near a non-neighbouring part
    const limit = def.width + MARGIN;
    let minD = Infinity;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dsep = Math.min(S[j].s - S[i].s, t.length - (S[j].s - S[i].s));
        if (dsep < NEIGHBOUR_S) continue;
        const d = Math.hypot(S[i].pos.x - S[j].pos.x, S[i].pos.z - S[j].pos.z);
        if (d < minD) minD = d;
      }
    }
    assert.ok(minD > limit, `closest non-neighbouring parts ${minD.toFixed(1)} m`);
    assert.ok(minRadius(t) >= MIN_RADIUS, `tightest radius ${minRadius(t).toFixed(1)} m`);

    // relief: nothing below the plain; grass banks of non-neighbouring parts of
    // the road never overlap; on the inside of every corner the bank is
    // narrower than the radius, so the terrain does not fold
    assert.equal(t.embankmentSlope, def.embankmentSlope ?? 1.5);
    let maxY = 0;
    for (const smp of S) {
      assert.ok(smp.pos.y >= 0);
      maxY = Math.max(maxY, smp.pos.y);
    }
    assert.equal(t.maxHeight, maxY);
    const ext = bankExtents(t);
    let bankMargin = Infinity;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dsep = Math.min(S[j].s - S[i].s, t.length - (S[j].s - S[i].s));
        const dx = S[j].pos.x - S[i].pos.x;
        const dz = S[j].pos.z - S[i].pos.z;
        const d = Math.hypot(dx, dz);
        // neighbours: close along the road, or the road between them runs roughly straight
        if (dsep < NEIGHBOUR_S || dsep < 1.5 * d) continue;
        const si = dx * S[i].right.x + dz * S[i].right.z > 0 ? 'R' : 'L';
        const sj = -dx * S[j].right.x - dz * S[j].right.z > 0 ? 'R' : 'L';
        bankMargin = Math.min(bankMargin, d - ext[i][si] - ext[j][sj]);
      }
    }
    assert.ok(bankMargin > 0, `grass banks of non-neighbouring parts overlap by ${-bankMargin} m`);
    let foldMargin = Infinity;
    for (let i = 0; i < n; i++) {
      const c = S[i].curvature;
      if (Math.abs(c) < 1e-4) continue;
      foldMargin = Math.min(foldMargin, 1 / Math.abs(c) - (c > 0 ? ext[i].L : ext[i].R));
    }
    assert.ok(foldMargin > 0, `inside bank wider than the corner radius by ${-foldMargin} m`);

    // surfaces: every sample carries a known one, and so do checkpoints
    for (const smp of S) assert.ok(SURFACES[smp.surface], `surface ${smp.surface}`);
    for (const cp of t.checkpoints) {
      const at = t.sampleAt(cp.s);
      assert.equal(cp.surface, at.surface);
      for (const k of ['slope', 'bank', 'curvature']) assert.equal(cp[k], at[k], `checkpoint ${k}`);
      assert.equal(cp.pos.y, at.pos.y);
    }
    for (const z of def.surfaces ?? []) {
      assert.ok(SURFACES[z.surface], z.surface);
      assert.ok(z.from >= 0 && z.from < 1 && z.to > 0 && z.to <= 1);
    }

    // query round-trips sample positions, with and without a hint
    for (let i = 0; i < n; i += 7) {
      const smp = S[i];
      for (const hint of [undefined, smp.s + 3]) {
        const q = t.query(smp.pos.x, smp.pos.z, hint);
        const dsErr = Math.abs(((q.s - smp.s + t.length * 1.5) % t.length) - t.length / 2);
        assert.ok(dsErr < 0.05, `s ${q.s} vs ${smp.s}`);
        assert.ok(Math.abs(q.lateral) < 0.05);
        assert.equal(q.onTrack, true);
        assert.equal(q.surface, smp.surface);
        if (!hasRelief(def)) {
          assert.equal(q.height, 0);
          assert.deepEqual(q.normal, { x: 0, y: 1, z: 0 });
        } else if (!nearRamp(t, smp.s)) {
          assert.ok(Math.abs(q.height - smp.pos.y) < 1e-6, `height ${q.height} vs centre ${smp.pos.y}`);
        }
        assert.ok(Math.abs(Math.hypot(q.normal.x, q.normal.y, q.normal.z) - 1) < 1e-9, 'unit normal');
      }
      // offset to the right
      const p = { x: smp.pos.x + smp.right.x * 4, z: smp.pos.z + smp.right.z * 4 };
      const q = t.query(p.x, p.z, smp.s);
      assert.ok(Math.abs(q.lateral - 4) < 0.1, `lateral ${q.lateral}`);
      const far = t.query(smp.pos.x - smp.right.x * (def.width / 2 + 2), smp.pos.z - smp.right.z * (def.width / 2 + 2), smp.s);
      assert.equal(far.onTrack, false);
      assert.equal(far.surface, 'grass');
      assert.ok(far.lateral < 0);
    }
  });
}

test('Meadow Loop stays the all-tarmac learning track', () => {
  const def = TRACKS[0];
  assert.equal(def.id, 'meadow-loop');
  assert.equal(def.version, 1);
  const t = createTrack(def);
  for (const smp of t.samples) assert.equal(smp.surface, 'tarmac');
});

test('Quarry Run: second in the list, 2 laps, 1000-1300 m, dirt and sand on the road, no ice', () => {
  const def = TRACKS[1];
  assert.equal(def.id, 'quarry-run');
  assert.equal(def.laps, 2);
  assert.equal(def.width, 12);
  assert.ok(def.checkpoints.length >= 3 && def.checkpoints.length <= 4);
  const t = createTrack(def);
  assert.ok(t.length >= 1000 && t.length <= 1300, `length ${t.length}`);
  const metres = {};
  for (const smp of t.samples) metres[smp.surface] = (metres[smp.surface] || 0) + t.length / t.samples.length;
  for (const id of ['tarmac', 'dirt', 'sand']) assert.ok(metres[id] > 50, `${id}: ${metres[id]} m`);
  assert.equal(metres.ice, undefined, 'ice is a surface type but is not used on this track');
  assert.equal(metres.grass, undefined, 'no grass on the road');
});

test('surface zones: [from, to) by lap fraction, wrapping, later entries win, tarmac by default', () => {
  const base = TRACKS[0];
  const def = {
    ...base,
    surfaces: [
      { from: 0.9, to: 0.1, surface: 'ice' }, // wraps past the start line
      { from: 0.05, to: 0.2, surface: 'dirt' }, // overrides the end of the ice
      { from: 0.5, to: 0.6, surface: 'sand' },
    ],
  };
  const t = createTrack(def);
  const L = t.length;
  const expected = (s) => {
    const f = s / L;
    if (f >= 0.5 && f < 0.6) return 'sand';
    if (f >= 0.05 && f < 0.2) return 'dirt';
    if (f >= 0.9 || f < 0.1) return 'ice';
    return 'tarmac';
  };
  const seen = new Set();
  for (const smp of t.samples) {
    assert.equal(smp.surface, expected(smp.s), `sample at ${smp.s.toFixed(1)} (${(smp.s / L).toFixed(4)})`);
    seen.add(smp.surface);
  }
  assert.deepEqual([...seen].sort(), ['dirt', 'ice', 'sand', 'tarmac']);
  assert.equal(t.samples[0].surface, 'ice', 'zone wraps onto the start line');
  assert.equal(t.samples.at(-1).surface, 'ice');

  // boundaries are [from, to)
  assert.equal(t.sampleAt(0.5 * L + 0.01).surface, 'sand');
  assert.equal(t.sampleAt(0.5 * L - 0.01).surface, 'tarmac');
  assert.equal(t.sampleAt(0.6 * L - 0.01).surface, 'sand');
  assert.equal(t.sampleAt(0.6 * L + 0.01).surface, 'tarmac');
  assert.equal(t.sampleAt(0.2 * L + 0.01).surface, 'tarmac');
  assert.equal(t.sampleAt(0.2 * L - 0.01).surface, 'dirt');
  assert.equal(t.sampleAt(-1).surface, 'ice', 'sampleAt wraps');

  // checkpoints and the finish line
  assert.equal(t.checkpoints.at(-1).surface, 'ice');
  for (const cp of t.checkpoints) assert.equal(cp.surface, expected(cp.s));

  // query: the road surface on the road, grass off it
  for (const f of [0.02, 0.15, 0.55, 0.7, 0.95]) {
    const smp = t.sampleAt(f * L);
    const on = t.query(smp.pos.x + smp.right.x * 3, smp.pos.z + smp.right.z * 3, smp.s);
    assert.equal(on.onTrack, true);
    assert.equal(on.surface, expected(smp.s));
    const off = t.query(smp.pos.x + smp.right.x * 9, smp.pos.z + smp.right.z * 9, smp.s);
    assert.equal(off.onTrack, false);
    assert.equal(off.surface, 'grass');
  }
});

// ---------- milestone 3: elevation, banking, ramps ----------

/** Normal from finite differences of query height in world x and z. */
function fdNormal(t, x, z, hint, e = 0.01) {
  const hx = (t.query(x + e, z, hint).height - t.query(x - e, z, hint).height) / (2 * e);
  const hz = (t.query(x, z + e, hint).height - t.query(x, z - e, hint).height) / (2 * e);
  const l = Math.hypot(hx, 1, hz);
  return { x: -hx / l, y: 1 / l, z: -hz / l };
}

const reliefTracks = TRACKS.filter(hasRelief).map((d) => createTrack(d));

test('new track fields: samples carry slope, bank, curvature; start and checkpoints sit on the road', () => {
  for (const def of TRACKS) {
    const t = createTrack(def);
    for (const smp of t.samples) {
      for (const k of ['slope', 'bank', 'curvature']) assert.equal(typeof smp[k], 'number', k);
      assert.ok(Number.isFinite(smp.slope) && Number.isFinite(smp.curvature));
    }
    const q = t.query(t.start.x, t.start.z);
    assert.ok(Math.abs(t.start.y - q.height) < 1e-6, `${def.id}: start.y ${t.start.y} vs ${q.height}`);
    for (const cp of t.checkpoints) assert.ok(Math.abs(cp.pos.y - t.sampleAt(cp.s).pos.y) < 1e-12);
    assert.ok(Array.isArray(t.ramps));
    assert.ok(t.medals.gold < t.medals.silver && t.medals.silver < t.medals.bronze);
  }
});

test('curvature sign: positive turning left, negative turning right', () => {
  const t = createTrack({ id: 'k', name: 'k', version: 1, laps: 1, width: 12, checkpoints: [0.5],
    points: turtlePoints([{ straight: 100 }, { left: 40, deg: 180 }, { straight: 100 }, { left: 40, deg: 180 }]).points });
  const mid = t.sampleAt(100 + 20 * Math.PI);
  assert.ok(Math.abs(mid.curvature - 1 / 40) < 0.002, `left arc curvature ${mid.curvature}`);
  const mirror = createTrack({ ...t.def, points: t.def.points.map((p) => ({ x: -p.x, z: p.z })) });
  assert.ok(Math.abs(mirror.sampleAt(100 + 20 * Math.PI).curvature + 1 / 40) < 0.002, 'mirrored: turning right');
  assert.ok(Math.abs(t.sampleAt(50).curvature) < 1e-6, 'straight');
});

test('flat tracks are unchanged: height 0, normal up, no ramps, same lengths', () => {
  const lengths = { 'meadow-loop': 852.7, 'quarry-run': 1193.8 };
  for (const def of TRACKS.filter((d) => !hasRelief(d))) {
    const t = createTrack(def);
    assert.equal(t.maxHeight, 0);
    assert.deepEqual(t.ramps, []);
    assert.equal(t.start.y, 0);
    if (lengths[def.id]) assert.ok(Math.abs(t.length - lengths[def.id]) < 0.05, `${def.id} length ${t.length}`);
    for (let i = 0; i < t.samples.length; i += 5) {
      const smp = t.samples[i];
      assert.equal(smp.pos.y, 0);
      assert.equal(smp.slope, 0);
      assert.equal(smp.bank, 0);
      for (const l of [-30, -6, 0, 6, 30]) assert.equal(t.surfaceAt(smp.s, l).y, 0);
    }
  }
});

test('height: centre interpolates point y smoothly, clamps at 0; bank > 0 lowers the right edge', () => {
  const t = testOval({ hKeys: [[0, 0], [100, 0], [150, 5], [200, 0]], bKeys: [[0, 0], [100, 0], [120, 0.2], [180, 0.2], [200, 0]] });
  assert.ok(Math.abs(t.sampleAt(150).pos.y - 5) < 0.05, `top ${t.sampleAt(150).pos.y}`);
  assert.ok(Math.abs(t.maxHeight - 5) < 0.05);
  const smp = t.sampleAt(150);
  assert.ok(Math.abs(smp.bank - 0.2) < 1e-3);
  const right = t.surfaceAt(150, 5);
  const left = t.surfaceAt(150, -5);
  assert.ok(Math.abs(right.y - (smp.pos.y - 5 * Math.tan(0.2))) < 1e-9, 'right edge lowered');
  assert.ok(Math.abs(left.y - (smp.pos.y + 5 * Math.tan(0.2))) < 1e-9, 'left edge raised');
  // where the bank would push the low edge under the plain, it is clamped at 0
  const low = testOval({ bKeys: [[0, 0.2]] });
  assert.equal(low.surfaceAt(50, 6).y, 0);
  assert.ok(low.surfaceAt(50, -6).y > 1);
  for (const tr of [t, low, ...reliefTracks]) {
    for (let s = 0; s < tr.length; s += 2.7) for (const l of [-40, -8, -6, 0, 6, 8, 40]) assert.ok(tr.surfaceAt(s, l).y >= 0);
  }
});

test('height and normal are continuous across the road edge and down the grass bank', () => {
  for (const t of [testOval({ hKeys: [[0, 6]], bKeys: [[0, 0], [100, 0], [130, -0.15], [170, -0.15], [200, 0]] }), ...reliefTracks]) {
    const hw = t.def.width / 2;
    for (let s = 3; s < t.length; s += 37.3) {
      if (nearRamp(t, s, 2)) continue;
      let prev = null;
      for (let l = -hw - 25; l <= hw + 25; l += 0.05) {
        const p = t.surfaceAt(s, l);
        const q = t.query(p.x, p.z, s);
        if (prev) {
          assert.ok(Math.abs(q.height - prev.height) < 0.05 * 0.7 + 1e-9, `${t.id} s ${s.toFixed(1)} l ${l.toFixed(2)}: step ${q.height - prev.height}`);
        }
        // the normal is the true normal of the surface (except right at a crease)
        const nearCrease = Math.abs(Math.abs(l) - hw) < 0.1 || q.height < 0.02;
        if (!nearCrease && Math.round(l * 20) % 20 === 0) {
          const fd = fdNormal(t, p.x, p.z, s);
          const err = Math.hypot(fd.x - q.normal.x, fd.y - q.normal.y, fd.z - q.normal.z);
          assert.ok(err < 5e-3, `${t.id} s ${s.toFixed(1)} l ${l.toFixed(2)}: normal off by ${err}`);
        }
        prev = q;
      }
      // the bank meets the plain at height(edge) * embankmentSlope beyond the edge
      const edge = t.surfaceAt(s, hw).y;
      assert.equal(t.surfaceAt(s, hw + edge * t.embankmentSlope + 0.01).y, 0);
      if (edge > 0.5) assert.ok(t.surfaceAt(s, hw + 1).y > 0 && t.surfaceAt(s, hw + 1).y < edge);
    }
    // along the road too: no steps between samples
    for (const l of [-5, 0, 5]) {
      let prev = t.surfaceAt(0, l).y;
      for (let s = 0.1; s < t.length; s += 0.1) {
        const y = t.surfaceAt(s, l).y;
        assert.ok(Math.abs(y - prev) < 0.05, `${t.id} along s ${s.toFixed(1)} l ${l}: step ${y - prev}`);
        prev = y;
      }
    }
  }
});

test('surfaceAt agrees exactly with query away from ramps (and query inverts it)', () => {
  for (const t of reliefTracks) {
    let checked = 0;
    for (let s = 0.37; s < t.length; s += 9.1) {
      if (nearRamp(t, s, 0.5)) continue;
      for (const l of [-24, -9, -6, -3.3, 0, 2.2, 5.99, 7, 15, 24]) {
        const p = t.surfaceAt(s, l);
        // far out on a bank the point may be nearer another part of the road; skip those
        if (Math.abs(l) > 9 && Math.abs(t.query(p.x, p.z).lateral) < Math.abs(l) - 1e-6) continue;
        const q = t.query(p.x, p.z, s);
        const dsErr = Math.abs(((q.s - s + t.length * 1.5) % t.length) - t.length / 2);
        assert.ok(dsErr < 1e-6, `${t.id}: s ${q.s} vs ${s}`);
        assert.ok(Math.abs(q.lateral - l) < 1e-6, `${t.id}: lateral ${q.lateral} vs ${l}`);
        assert.ok(Math.abs(q.height - p.y) < 1e-9, `${t.id}: height ${q.height} vs ${p.y}`);
        checked++;
      }
    }
    assert.ok(checked > 1000);
  }
});

test('ramps: resolved in driving order; the wedge rises linearly to the lip, then drops by its height', () => {
  const t = testOval({ hKeys: [[0, 1]], ramps: [{ d: 200, length: 10, height: 2 }, { d: 120, length: 8, height: 1 }] });
  assert.equal(t.ramps.length, 2);
  assert.ok(t.ramps[0].sLip < t.ramps[1].sLip, 'driving order');
  const r = t.ramps[1];
  assert.ok(Math.abs(r.sLip - 200) < 0.5 && Math.abs(r.sLip - r.sStart - 10) < 1e-9 && r.height === 2);
  for (const l of [-5.9, 0, 5.9]) {
    const at = (s) => {
      const p = t.surfaceAt(s, l);
      return { road: p.y, q: t.query(p.x, p.z, s) };
    };
    const a = at(r.sStart - 0.5);
    assert.ok(Math.abs(a.q.height - a.road) < 1e-9, 'before the wedge');
    const m = at(r.sStart + 5);
    assert.ok(Math.abs(m.q.height - m.road - 1) < 1e-6, `half way up: ${m.q.height - m.road}`);
    const lip = at(r.sLip - 1e-3);
    assert.ok(Math.abs(lip.q.height - lip.road - 2) < 1e-3, 'at the lip');
    const after = at(r.sLip + 1e-3);
    assert.ok(Math.abs(after.q.height - after.road) < 1e-9, 'after the lip the wedge is gone');
    // the incline shows in the normal: it tilts back toward the approach
    const tan = t.sampleAt(r.sStart + 5).tangent;
    const n = m.q.normal;
    assert.ok(Math.abs((n.x * tan.x + n.z * tan.z) / n.y + 0.2) < 1e-3, 'normal of a 1 in 5 incline');
  }
  // off the road beside the wedge: the grass bank, no wedge
  const side = t.surfaceAt(r.sStart + 5, 8);
  assert.ok(Math.abs(t.query(side.x, side.z, r.sStart + 5).height - side.y) < 1e-9);
});

test('relief tracks: 3rd Ridgeway (hills) and 4th Highline (hills, ramps, dirt)', (t) => {
  assert.equal(TRACKS[2].id, 'ridgeway');
  assert.equal(TRACKS[3].id, 'highline');
  const ranges = { ridgeway: [1200, 1500], highline: [1400, 1800] };
  for (const def of TRACKS.slice(2)) {
    const tr = createTrack(def);
    const metres = {};
    for (const smp of tr.samples) metres[smp.surface] = (metres[smp.surface] || 0) + tr.length / tr.samples.length;
    t.diagnostic(`${def.name}: ${tr.length.toFixed(1)} m, max height ${tr.maxHeight.toFixed(2)} m, surfaces ${JSON.stringify(Object.fromEntries(Object.entries(metres).map(([k, v]) => [k, Math.round(v)])))}`);
    assert.equal(def.laps, 2);
    assert.ok(tr.length >= ranges[def.id][0] && tr.length <= ranges[def.id][1], `${def.id} length ${tr.length}`);
    assert.ok(tr.maxHeight >= 10 && tr.maxHeight <= 14, `${def.id} max height ${tr.maxHeight}`);
    assert.equal(metres.ice, undefined, 'no ice');
    // a fast banked sweeper: bank of 0.1 rad or more in favour of a corner of radius 45 m or more
    const sweeper = tr.samples.some((smp) => Math.abs(smp.curvature) > 1 / 90 && Math.abs(smp.curvature) < 1 / 45 && -Math.sign(smp.curvature) * smp.bank >= 0.1);
    assert.ok(sweeper, 'banked sweeper');
    // climbs and descents of real size
    assert.ok(Math.max(...tr.samples.map((s) => s.slope)) > 0.04 && Math.min(...tr.samples.map((s) => s.slope)) < -0.04);
  }
  const ridge = createTrack(TRACKS[2]);
  assert.equal(ridge.ramps.length, 0);
  assert.ok(ridge.samples.every((s) => s.surface === 'tarmac'));
  const high = createTrack(TRACKS[3]);
  const heights = high.ramps.map((r) => r.height).sort();
  assert.equal(heights.length, 2);
  assert.ok(heights[0] >= 0.8 && heights[0] <= 1.2, 'small ramp about 1 m');
  assert.ok(heights[1] >= 2 && heights[1] <= 2.5, 'big ramp 2-2.5 m');
  assert.ok(high.samples.some((s) => s.surface === 'dirt' || s.surface === 'sand'), 'dirt or sand');
  // a banked hairpin: radius under 30 m with 0.1 rad of bank in favour of the turn
  assert.ok(high.samples.some((s) => Math.abs(s.curvature) > 1 / 30 && -Math.sign(s.curvature) * s.bank >= 0.1), 'banked hairpin');
  // straight approach and landing zone around each ramp: no corner from 30 m before the start to 60 m after the lip
  for (const r of high.ramps) {
    for (let d = -30 - (r.sLip - r.sStart); d <= 60; d += 1) {
      assert.ok(Math.abs(high.sampleAt(r.sLip + d).curvature) < 1 / 400, `corner near the ramp at lip ${d > 0 ? '+' : ''}${d}`);
    }
  }
});

// ---------- medals ----------

test('medals: derived from the lap estimate when absent, taken from the def when given', (t) => {
  for (const def of TRACKS) {
    const tr = createTrack(def);
    const est = estimateRaceTime(tr);
    assert.deepEqual(tr.medals, medalsFromEstimate(est));
    assert.ok(Math.abs(tr.medals.gold - est * MEDAL_FACTORS.gold) <= 0.05 + 1e-9);
    assert.ok(Math.abs(tr.medals.bronze - est * MEDAL_FACTORS.bronze) <= 0.05 + 1e-9);
    t.diagnostic(`${def.name}: estimate ${est.toFixed(2)} s, gold ${tr.medals.gold}, silver ${tr.medals.silver}, bronze ${tr.medals.bronze}`);
    assert.equal(estimateRaceTime(createTrack(def)), est, 'deterministic');
  }
  const given = { gold: 10, silver: 20, bronze: 30 };
  assert.deepEqual(createTrack({ ...TRACKS[0], medals: given }).medals, given);
  assert.ok(MEDAL_FACTORS.gold < MEDAL_FACTORS.silver && MEDAL_FACTORS.silver < MEDAL_FACTORS.bronze);
});

test('medal estimate: banking and grip make it faster, more laps and a climb make it slower', () => {
  const flat = testOval({ hKeys: [[0, 3]] });
  const banked = testOval({ hKeys: [[0, 3]], bKeys: [[0, 0], [300, 0], [310, -0.2], [460, -0.2], [470, 0], [770, 0], [780, -0.2], [930, -0.2], [940, 0]] });
  const est = (t) => estimateRaceTime(t);
  assert.ok(est(banked) < est(flat) - 0.5, `banked ${est(banked)} vs flat ${est(flat)}`);
  const twoLaps = createTrack({ ...flat.def, laps: 2 });
  assert.ok(est(twoLaps) > 1.8 * est(flat) && est(twoLaps) < 2 * est(flat), 'flying second lap is quicker than the standing first');
  const dirt = createTrack({ ...flat.def, surfaces: [{ from: 0, to: 1, surface: 'dirt' }] });
  assert.ok(est(dirt) > est(flat) + 2);
  const t0 = performance.now();
  for (const def of TRACKS) estimateRaceTime(createTrack(def));
  assert.ok(performance.now() - t0 < 1000, 'fast enough to run at track creation');
});
