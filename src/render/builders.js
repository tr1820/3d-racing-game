// Pure geometry builders. No WebGL context, no DOM: these run in Node.
import * as THREE from 'three';
import { surfaceOf } from '../sim/surfaces.js';

const _c = new THREE.Color();

/** Accumulates non-indexed triangles with a flat colour per vertex. */
class MeshBuilder {
  constructor() {
    this.pos = [];
    this.col = [];
  }
  tri(a, b, c, color) {
    _c.set(color);
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.col.push(_c.r, _c.g, _c.b);
    }
  }
  /** Quad A,B,C,D where triangles are (A,B,C) and (B,D,C). */
  quad(a, b, c, d, color) {
    this.tri(a, b, c, color);
    this.tri(b, d, c, color);
  }
  /** Quad with winding fixed so that its normal points along `out`. */
  quadOut(a, b, c, d, color, out) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * out[0] + ny * out[1] + nz * out[2] >= 0) this.quad(a, b, c, d, color);
    else this.quad(a, c, b, d, color);
  }
  /** Box centred at c with half extents h along orthonormal axes X, Y, Z. */
  box(c, h, X, Y, Z, color) {
    const axes = [X, Y, Z];
    const half = [h[0], h[1], h[2]];
    for (let k = 0; k < 3; k++) {
      const i = (k + 1) % 3, j = (k + 2) % 3;
      for (const sgn of [-1, 1]) {
        const corner = (si, sj) => [
          c[0] + axes[k][0] * half[k] * sgn + axes[i][0] * half[i] * si + axes[j][0] * half[j] * sj,
          c[1] + axes[k][1] * half[k] * sgn + axes[i][1] * half[i] * si + axes[j][1] * half[j] * sj,
          c[2] + axes[k][2] * half[k] * sgn + axes[i][2] * half[i] * si + axes[j][2] * half[j] * sj,
        ];
        const out = [axes[k][0] * sgn, axes[k][1] * sgn, axes[k][2] * sgn];
        this.quadOut(corner(-1, -1), corner(1, -1), corner(-1, 1), corner(1, 1), color, out);
      }
    }
  }
  toGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}

const wrapS = (s, L) => ((s % L) + L) % L;

/**
 * Surface helper for a track. Uses track.surfaceAt when present; an old stub
 * without it falls back to the sample's own position (flat, as before).
 * point(i, lat) is the ground point at sample i and lateral offset lat.
 * up[i] is the road's unit up vector at sample i.
 */
export function makeSurface(track) {
  const S = track.samples;
  const n = S.length;
  const L = track.length;
  const has = typeof track.surfaceAt === 'function';
  const at = (s, lat) => {
    const p = track.surfaceAt(wrapS(s, L), lat);
    return [p.x, p.y, p.z];
  };
  const point = (i, lat) => {
    const s = S[((i % n) + n) % n];
    if (has) return at(s.s, lat);
    return [s.pos.x + s.right.x * lat, s.pos.y ?? 0, s.pos.z + s.right.z * lat];
  };
  const up = new Array(n);
  for (let i = 0; i < n; i++) {
    const hw = S[i].halfWidth;
    const l = point(i, -hw), r = point(i, hw);
    const p0 = point(i - 1, 0), p1 = point(i + 1, 0);
    const ax = r[0] - l[0], ay = r[1] - l[1], az = r[2] - l[2];
    const tx = p1[0] - p0[0], ty = p1[1] - p0[1], tz = p1[2] - p0[2];
    // up = across x along
    let ux = ay * tz - az * ty, uy = az * tx - ax * tz, uz = ax * ty - ay * tx;
    const len = Math.hypot(ux, uy, uz);
    if (!(len > 1e-9) || Math.abs(ux) + Math.abs(uz) < 1e-9 * len) { ux = 0; uy = 1; uz = 0; }
    else { ux /= len; uy /= len; uz /= len; if (uy < 0) { ux = -ux; uy = -uy; uz = -uz; } }
    up[i] = [ux, uy, uz];
  }
  const halfWidthAt = (s) => {
    if (typeof track.sampleAt === 'function') return track.sampleAt(wrapS(s, L)).halfWidth;
    return S[Math.round(wrapS(s, L) / L * n) % n].halfWidth;
  };
  return { has, point, at, up, halfWidthAt, slope: track.embankmentSlope ?? 1.5 };
}

/**
 * Strip along the centreline from sample `start`, `count` segments (indices wrap).
 * Lateral offsets are mul * halfWidth + add; off1 > off0. `lift` is measured
 * along the road's up vector. Winding gives an upward normal.
 */
const isTarmac = (s) => !s.surface || s.surface === 'tarmac';

function addStrip(b, ctx, samples, start, count, off0, off1, lift, color, tarmacOnly = false) {
  const n = samples.length;
  const pt = (i, o) => {
    const p = ctx.point(i, o);
    const u = ctx.up[i % n];
    return [p[0] + u[0] * lift, p[1] + u[1] * lift, p[2] + u[2] * lift];
  };
  for (let k = 0; k < count; k++) {
    const i0 = (start + k) % n, i1 = (start + k + 1) % n;
    const s0 = samples[i0], s1 = samples[i1];
    if (tarmacOnly && !isTarmac(s0)) continue;
    // a function colour is evaluated per segment from its start sample
    const col = typeof color === 'function' ? color(s0) : color;
    const a = pt(i0, off0[0] * s0.halfWidth + off0[1]);
    const bb = pt(i0, off1[0] * s0.halfWidth + off1[1]);
    const c = pt(i1, off0[0] * s1.halfWidth + off0[1]);
    const d = pt(i1, off1[0] * s1.halfWidth + off1[1]);
    b.quad(a, bb, c, d, col);
  }
}

export const ROAD_COLORS = {
  asphalt: 0x3a3d42,
  line: 0xf2f2f2,
  kerbRed: 0xd8232a,
  kerbWhite: 0xf4f4f4,
  black: 0x151515,
};

export const KERB_WIDTH = 0.9;

/** Road ribbon, markings, kerbs and the chequered start/finish strip as one vertex-coloured geometry. */
export function buildRoadGeometry(track) {
  const S = track.samples;
  const n = S.length;
  const b = new MeshBuilder();
  const ctx = makeSurface(track);
  const Y_ROAD = 0.02, Y_MARK = 0.045, Y_FINISH = 0.06;

  // road surface: each segment takes the colour of its start sample, so a change
  // of surface is a hard line at a sample (vertices are not shared between quads)
  addStrip(b, ctx, S, 0, n, [-1, 0], [1, 0], Y_ROAD, (s) => surfaceOf(s.surface).color);

  // edge lines
  addStrip(b, ctx, S, 0, n, [-1, 0.25], [-1, 0.55], Y_MARK, ROAD_COLORS.line, true);
  addStrip(b, ctx, S, 0, n, [1, -0.55], [1, -0.25], Y_MARK, ROAD_COLORS.line, true);

  // dashed centre line, 4 m dash, 4 m gap
  const spacing = track.length / n;
  const dash = Math.max(1, Math.round(4 / spacing));
  for (let i = 0; i + dash < n; i += dash * 2) {
    addStrip(b, ctx, S, i, dash, [0, -0.1], [0, 0.1], Y_MARK, ROAD_COLORS.line, true);
  }

  // kerbs, red/white blocks about 3 m long, just outside both edges
  const block = Math.max(1, Math.round(3 / spacing));
  for (let i = 0, k = 0; i < n; i += block, k++) {
    const cnt = Math.min(block, n - i);
    const color = k % 2 ? ROAD_COLORS.kerbWhite : ROAD_COLORS.kerbRed;
    addStrip(b, ctx, S, i, cnt, [-1, -KERB_WIDTH], [-1, 0], Y_MARK, color);
    addStrip(b, ctx, S, i, cnt, [1, 0], [1, KERB_WIDTH], Y_MARK, color);
  }

  // chequered start/finish strip at s = 0, two rows of ~1 m squares
  const s0 = S[0];
  const hw = s0.halfWidth;
  const cols = Math.max(2, Math.round(hw * 2));
  const cw = (hw * 2) / cols;
  const u0 = ctx.up[0];
  const P = (o, t) => {
    if (ctx.has) {
      const p = ctx.at(s0.s + t, o);
      return [p[0] + u0[0] * Y_FINISH, p[1] + u0[1] * Y_FINISH, p[2] + u0[2] * Y_FINISH];
    }
    return [
      s0.pos.x + s0.right.x * o + s0.tangent.x * t,
      (s0.pos.y ?? 0) + Y_FINISH,
      s0.pos.z + s0.right.z * o + s0.tangent.z * t,
    ];
  };
  for (let row = 0; row < 2; row++) {
    for (let c = 0; c < cols; c++) {
      const o0 = -hw + c * cw, o1 = o0 + cw;
      const t0 = -1 + row, t1 = t0 + 1;
      b.quad(P(o0, t0), P(o1, t0), P(o0, t1), P(o1, t1),
        (c + row) % 2 ? ROAD_COLORS.kerbWhite : ROAD_COLORS.black);
    }
  }
  return b.toGeometry();
}

// ───────────────────────────── grass banks ─────────────────────────────

export const TERRAIN_COLUMNS = 4;
export const BANK_COLOR = 0x3b7d2f;

/**
 * Grass banks from each kerb's outer edge down to y = 0, as an indexed mesh
 * with smooth normals. Per side, per sample, TERRAIN_COLUMNS columns: the
 * kerb edge, two between, and the foot (edge height * embankmentSlope beyond
 * the road edge). On the inside of a corner the lateral distance is clamped
 * below the centre of curvature. Returns null for a flat track.
 */
export function buildTerrainGeometry(track) {
  const S = track.samples;
  const n = S.length;
  const ctx = makeSurface(track);
  if (!ctx.has) return null;
  const C = TERRAIN_COLUMNS;
  const pos = new Float32Array(2 * n * C * 3);
  const index = [];
  let any = false;
  let w = 0;
  for (const side of [-1, 1]) {
    const base = w / 3;
    for (let i = 0; i < n; i++) {
      const s = S[i];
      const hw = s.halfWidth;
      const hEdge = ctx.point(i, side * hw)[1];
      const lat0 = hw + KERB_WIDTH;
      const foot = Math.max(hw + hEdge * ctx.slope, lat0);
      const c = s.curvature || 0;
      const maxLat = side * c < 0 ? 0.95 / Math.abs(c) : Infinity;
      for (let j = 0; j < C; j++) {
        let lat = lat0 + ((foot - lat0) * j) / (C - 1);
        if (lat > maxLat) lat = maxLat;
        const p = ctx.point(i, side * lat);
        let y = Math.max(0, p[1]);
        if (j === C - 1) y = 0; // the foot meets the plain
        if (y > 1e-4) any = true;
        pos[w++] = p[0]; pos[w++] = y; pos[w++] = p[2];
      }
    }
    for (let i = 0; i < n; i++) {
      const i1 = (i + 1) % n;
      for (let j = 0; j < C - 1; j++) {
        const a = base + i * C + j, bb = a + 1, c2 = base + i1 * C + j, d = c2 + 1;
        if (side > 0) index.push(a, bb, c2, bb, d, c2);
        else index.push(a, c2, bb, bb, c2, d);
      }
    }
  }
  if (!any) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// ───────────────────────────── ramps ─────────────────────────────

export const RAMP_COLORS = { top: 0xffc61a, chevron: 0x242424, side: 0x8c6a00, lip: 0x6e5300 };
export const RAMP_LIFT = 0.05;

/**
 * Jump wedges as one vertex-coloured geometry (null when there are none). The
 * top rises in a straight line from RAMP_LIFT above the road at sStart to
 * height above the road at sLip (vertical offsets), with chevrons pointing
 * forward; sides and the vertical face under the lip are darker.
 */
export function buildRampGeometry(track) {
  const ramps = track.ramps;
  if (!ramps || !ramps.length) return null;
  const ctx = makeSurface(track);
  const L = track.length;
  const step = L / track.samples.length;
  const b = new MeshBuilder();
  for (const r of ramps) {
    const len = wrapS(r.sLip - r.sStart, L);
    if (!(len > 0)) continue;
    const ds = [0];
    for (let d = step; d < len - step * 0.25; d += step) ds.push(d);
    ds.push(len);
    const hw = ctx.halfWidthAt(r.sStart);
    const cols = Math.max(2, Math.round((2 * hw) / 0.8));
    const lat = (j) => -hw + (2 * hw * j) / cols;
    const K = ds.length;
    const grid = []; // grid[k][j] = top vertex
    const bottom = [];
    for (let k = 0; k < K; k++) {
      const s = r.sStart + ds[k];
      const h = (r.height * ds[k]) / len;
      const row = [];
      for (let j = 0; j <= cols; j++) {
        const p = ctx.at(s, lat(j));
        row.push([p[0], p[1] + RAMP_LIFT + h, p[2]]);
      }
      grid.push(row);
      const l = ctx.at(s, -hw), rr = ctx.at(s, hw);
      bottom.push([[l[0], l[1] + 0.03, l[2]], [rr[0], rr[1] + 0.03, rr[2]]]);
    }
    const UP = [0, 1, 0];
    for (let k = 0; k < K - 1; k++) {
      const dc = (ds[k] + ds[k + 1]) / 2;
      for (let j = 0; j < cols; j++) {
        const latc = Math.abs((lat(j) + lat(j + 1)) / 2);
        const band = Math.floor((len - dc + 0.7 * latc) / 1.1);
        const color = band % 2 ? RAMP_COLORS.chevron : RAMP_COLORS.top;
        b.quadOut(grid[k][j], grid[k][j + 1], grid[k + 1][j], grid[k + 1][j + 1], color, UP);
      }
      const gl0 = grid[k][0], gl1 = grid[k + 1][0];
      const gr0 = grid[k][cols], gr1 = grid[k + 1][cols];
      const across = [gr0[0] - gl0[0], 0, gr0[2] - gl0[2]];
      const outL = [-across[0], 0, -across[2]];
      b.quadOut(bottom[k][0], gl0, bottom[k + 1][0], gl1, RAMP_COLORS.side, outL);
      b.quadOut(bottom[k][1], gr0, bottom[k + 1][1], gr1, RAMP_COLORS.side, across);
    }
    // vertical face under the lip, facing the driving direction
    const gl = grid[K - 1][0], gr = grid[K - 1][cols];
    const pl = grid[K - 2][0], pr = grid[K - 2][cols];
    const fwd = [(gl[0] - pl[0]) + (gr[0] - pr[0]), 0, (gl[2] - pl[2]) + (gr[2] - pr[2])];
    b.quadOut(bottom[K - 1][0], bottom[K - 1][1], gl, gr, RAMP_COLORS.lip, fwd);
  }
  if (!b.pos.length) return null;
  return b.toGeometry();
}

export const GATE_CLEARANCE = 6.5;

/**
 * One checkpoint gate in world space: a post each side standing on the ground
 * and a level banner GATE_CLEARANCE above the highest road point of the gate.
 * Vertex colours are white (so the material colour tints it) except the finish
 * banner, which is chequered. `track` (optional) supplies surfaceAt.
 */
export function buildGateGeometry(cp, track) {
  const b = new MeshBuilder();
  const hx = Math.hypot(cp.right.x, cp.right.z) || 1;
  const X = [cp.right.x / hx, 0, cp.right.z / hx];
  const Y = [0, 1, 0];
  const ht = Math.hypot(cp.tangent.x, cp.tangent.z) || 1;
  const Z = [cp.tangent.x / ht, 0, cp.tangent.z / ht];
  const hw = cp.halfWidth;
  const off = hw + 1.0;
  const surf = track && typeof track.surfaceAt === 'function' ? track.surfaceAt.bind(track) : null;
  const groundAt = (o) => (surf ? Math.max(0, surf(cp.s, o).y) : (cp.pos.y ?? 0));
  const roadY = cp.pos.y ?? 0;
  const roadTop = surf ? Math.max(roadY, groundAt(-hw), groundAt(hw)) : roadY;
  const at = (o, y) => [cp.pos.x + X[0] * o, y, cp.pos.z + X[2] * o];
  const bannerBottom = roadTop + GATE_CLEARANCE;
  const bannerTop = bannerBottom + 0.9;
  for (const o of [-off, off]) {
    const g0 = groundAt(o);
    const h = bannerTop - g0;
    b.box(at(o, g0 + h / 2), [0.2, h / 2, 0.2], X, Y, Z, 0xffffff);
  }
  if (cp.isFinish) {
    const segs = Math.max(4, Math.round(off * 2));
    const w = (off * 2) / segs;
    for (let r = 0; r < 2; r++) {
      for (let k = 0; k < segs; k++) {
        const o = -off + w * (k + 0.5);
        b.box(at(o, bannerBottom + 0.25 + r * 0.5), [w / 2, 0.25, 0.12], X, Y, Z,
          (k + r) % 2 ? 0xffffff : 0x151515);
      }
    }
  } else {
    b.box(at(0, bannerBottom + 0.45), [off + 0.2, 0.45, 0.12], X, Y, Z, 0xffffff);
  }
  return b.toGeometry();
}

// ───────────────────────────── scenery ─────────────────────────────

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const SCENERY_MIN_GAP = 6;
export const SCENERY_MAX_GAP = 150;

/**
 * Deterministic scenery layout for a track. Returns plain data:
 *   trees: [{ x, z, scale, rot, shade }], posts: [{ x, z, rot }]
 * Nothing is closer than SCENERY_MIN_GAP to a road edge.
 */
export function buildSceneryLayout(track, opts = {}) {
  const S = track.samples;
  const n = S.length;
  const maxTrees = opts.maxTrees ?? 320;
  const rng = mulberry32(hashString(String(track.id ?? '') + ':' + Math.round(track.length * 100)));
  const gap = SCENERY_MIN_GAP + 0.75; // slack for the sample spacing

  // width of the grass bank beside the road at each sample (0 on flat road)
  const ctx = makeSurface(track);
  const bank = new Float64Array(n);
  if (ctx.has) {
    for (let i = 0; i < n; i++) {
      const hw = S[i].halfWidth;
      bank[i] = Math.max(ctx.point(i, -hw)[1], ctx.point(i, hw)[1], 0) * ctx.slope;
    }
  }
  const lim2 = new Float64Array(n);
  for (let i = 0; i < n; i++) lim2[i] = (S[i].halfWidth + bank[i] + gap) ** 2;

  const clear = (x, z) => {
    for (let i = 0; i < n; i++) {
      const s = S[i];
      const dx = x - s.pos.x, dz = z - s.pos.z;
      if (dx * dx + dz * dz < lim2[i]) return false;
    }
    return true;
  };

  const trees = [];
  for (let attempt = 0; attempt < maxTrees * 12 && trees.length < maxTrees; attempt++) {
    const si = Math.floor(rng() * n);
    const s = S[si];
    const side = rng() < 0.5 ? -1 : 1;
    const dist = s.halfWidth + bank[si] + gap + Math.pow(rng(), 1.8) * (SCENERY_MAX_GAP - gap - 4);
    const along = (rng() - 0.5) * 12;
    const x = s.pos.x + s.right.x * side * dist + s.tangent.x * along;
    const z = s.pos.z + s.right.z * side * dist + s.tangent.z * along;
    if (!clear(x, z)) continue;
    trees.push({ x, z, scale: 0.8 + rng() * 0.9, rot: rng() * Math.PI * 2, shade: Math.floor(rng() * 3) });
  }

  const posts = [];
  const step = Math.max(1, Math.round(70 * n / track.length));
  for (let i = 0, k = 0; i < n && posts.length < 60; i += step, k++) {
    const s = S[i];
    const side = k % 2 ? -1 : 1;
    const dist = s.halfWidth + bank[i] + 9 + rng() * 3;
    const x = s.pos.x + s.right.x * side * dist;
    const z = s.pos.z + s.right.z * side * dist;
    if (!clear(x, z)) continue;
    posts.push({ x, z, rot: Math.atan2(s.tangent.x, s.tangent.z) });
  }
  return { trees, posts };
}

/** Template geometries for instancing. Heights are in metres from y = 0. */
export function buildTreeGeometries() {
  const trunk = new THREE.CylinderGeometry(0.3, 0.4, 2.0, 6);
  trunk.translate(0, 1.0, 0);
  const foliage = new THREE.ConeGeometry(1.9, 5.5, 7);
  foliage.translate(0, 2.0 + 2.75, 0);
  return { trunk, foliage };
}

export function buildPostGeometry() {
  const g = new THREE.BoxGeometry(0.35, 2.4, 0.35);
  g.translate(0, 1.2, 0);
  return g;
}
