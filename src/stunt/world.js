// Stunt world format: resolve a StuntWorldDef (authored data) into a StuntWorld
// (one Block per piece, rotations as quaternions, bounds, spawn as a Pose).
//
// Pure: no Rapier, no three.js, no DOM. Used by the menu, the view, the physics
// session and the tests. See the STUNT MODE section of src/contracts.d.ts.
//
// Rotation convention (same as a Pose): rot = [x, y, z] in degrees, applied in
// YXZ order, R = Ry(y) * Rx(x) * Rz(z). Quaternions are [x, y, z, w]. A block
// or finish may give `quat` (any non-zero length, normalised here) instead of
// rot; when both are given, quat wins.
//
// Launch pads: BlockDef.launch (m/s in the block's local axes) resolves to
// Block.launch, the same velocity in world axes (turned by rot or quat). A
// block may not have both launch and bounce. Blocks without launch get no
// launch key at all.
//
// Repeat rule: each entry multiplies the piece; copy offsets add up over the
// entries. The expanded copies are ordered with the LAST entry varying fastest
// (the first entry is the outermost loop).

const SHAPES = new Set(['box', 'ramp', 'cylinder']);
const DEG = Math.PI / 180;

/** Colour used when neither the block nor the world gives one. */
export const DEFAULT_BLOCK_COLOR = 0x8c939c;

/**
 * Quaternion [x, y, z, w] for Euler angles in RADIANS applied in YXZ order
 * (R = Ry(y) * Rx(x) * Rz(z)), the same as a Pose / three.js 'YXZ'.
 */
export function quatFromEulerYXZ(x, y, z) {
  const c1 = Math.cos(x / 2), s1 = Math.sin(x / 2);
  const c2 = Math.cos(y / 2), s2 = Math.sin(y / 2);
  const c3 = Math.cos(z / 2), s3 = Math.sin(z / 2);
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 - s1 * s2 * c3,
    c1 * c2 * c3 + s1 * s2 * s3,
  ];
}

/** Rotate vector v = [x, y, z] by quaternion q = [x, y, z, w]. */
export function rotateByQuat(q, v) {
  const [qx, qy, qz, qw] = q;
  const [vx, vy, vz] = v;
  // t = 2 * (q.xyz x v); v' = v + w * t + q.xyz x t
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx),
  ];
}

/**
 * Corner points, in the block's local frame (centred on its bounding box), of
 * the solid a box or ramp occupies. Ramp: the bottom rectangle plus the top
 * edge at local +z (the slope rises from the bottom edge at -z to the top at +z,
 * the +z face is vertical).
 */
export function localCorners(shape, sx, sy, sz) {
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  if (shape === 'ramp') {
    return [
      [-hx, -hy, -hz], [hx, -hy, -hz], [-hx, -hy, hz], [hx, -hy, hz],
      [-hx, hy, hz], [hx, hy, hz],
    ];
  }
  const out = [];
  for (const x of [-hx, hx]) for (const y of [-hy, hy]) for (const z of [-hz, hz]) out.push([x, y, z]);
  return out;
}

function fail(where, msg) {
  throw new Error(`Stunt world ${where}: ${msg}`);
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isVec3 = (a) => Array.isArray(a) && a.length === 3 && a.every(isNum);

/** A quaternion [x, y, z, w] of four finite numbers and non-zero length, normalised; null if it is not one. */
function normalisedQuat(q) {
  if (!Array.isArray(q) || q.length !== 4 || !q.every(isNum)) return null;
  const l = Math.hypot(q[0], q[1], q[2], q[3]);
  if (!(l > 1e-9) || !Number.isFinite(l)) return null;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}

/** The rotation of a block or finish def: quat (normalised) when given, else rot (degrees, YXZ), else identity. */
function orientationOf(d) {
  if (d.quat !== undefined) return normalisedQuat(d.quat);
  const rot = d.rot ?? [0, 0, 0];
  return quatFromEulerYXZ(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG);
}

function validateBlock(b, i, worldId) {
  const where = `"${worldId}" block ${i}`;
  if (!b || typeof b !== 'object') fail(where, 'is not an object');
  if (!SHAPES.has(b.shape)) fail(where, `bad shape ${JSON.stringify(b.shape)} (expected box, ramp or cylinder)`);
  if (!isVec3(b.pos)) fail(where, 'pos must be [x, y, z] of finite numbers');
  if (!Array.isArray(b.size) || b.size.length !== 3) fail(where, 'size must be [x, y, z]');
  const checked = b.shape === 'cylinder' ? [0, 1] : [0, 1, 2];
  for (const k of checked) {
    if (!isNum(b.size[k]) || b.size[k] <= 0) fail(where, `size[${k}] must be a positive number, got ${b.size[k]}`);
  }
  if (b.rot !== undefined && !isVec3(b.rot)) fail(where, 'rot must be [x, y, z] degrees');
  if (b.quat !== undefined && !normalisedQuat(b.quat)) fail(where, 'quat must be [x, y, z, w]: four finite numbers, not all zero');
  if (b.color !== undefined && !(Number.isInteger(b.color) && b.color >= 0 && b.color <= 0xffffff)) {
    fail(where, 'color must be an integer 0xRRGGBB');
  }
  for (const key of ['friction', 'bounce']) {
    if (b[key] !== undefined && !(isNum(b[key]) && b[key] >= 0)) fail(where, `${key} must be a number >= 0`);
  }
  if (b.launch !== undefined) {
    if (!isVec3(b.launch)) fail(where, 'launch must be [x, y, z] of finite numbers (m/s, in the block\'s local axes)');
    if (b.bounce !== undefined) fail(where, 'a block cannot have both launch and bounce');
  }
  if (b.repeat !== undefined) {
    if (!Array.isArray(b.repeat)) fail(where, 'repeat must be an array');
    b.repeat.forEach((r, k) => {
      if (!r || !Number.isInteger(r.count) || r.count < 1) fail(where, `repeat[${k}].count must be an integer >= 1`);
      if (!isVec3(r.step)) fail(where, `repeat[${k}].step must be [x, y, z]`);
    });
  }
}

/** Offsets of every copy produced by a repeat list (last entry varies fastest). */
function repeatOffsets(repeat) {
  let offsets = [[0, 0, 0]];
  if (!repeat) return offsets;
  for (const { count, step } of repeat) {
    const next = [];
    for (const o of offsets) {
      for (let i = 0; i < count; i++) next.push([o[0] + i * step[0], o[1] + i * step[1], o[2] + i * step[2]]);
    }
    offsets = next;
  }
  return offsets;
}

/** World-space axis-aligned half extents of a block about its centre. */
function blockHalfExtents(shape, size, quat) {
  if (shape === 'cylinder') {
    // Exact AABB of a cylinder: axis a, half height h, radius r:
    // extent_i = |a_i| h + r sqrt(1 - a_i^2)
    const a = rotateByQuat(quat, [0, 1, 0]);
    const h = size.y / 2, r = size.x / 2;
    return a.map((ai) => Math.abs(ai) * h + r * Math.sqrt(Math.max(0, 1 - ai * ai)));
  }
  return null; // use corners
}

/**
 * Resolve a StuntWorldDef into a StuntWorld. Throws a descriptive Error on a
 * malformed def (bad shape, non-positive size, missing spawn, ...).
 */
export function createStuntWorld(def) {
  if (!def || typeof def !== 'object') throw new Error('Stunt world: def must be an object');
  const id = typeof def.id === 'string' && def.id ? def.id : fail('(no id)', 'id must be a non-empty string');
  const sp = def.spawn;
  if (!sp || typeof sp !== 'object') fail(`"${id}"`, 'missing spawn');
  for (const k of ['x', 'y', 'z', 'yaw']) {
    if (!isNum(sp[k])) fail(`"${id}"`, `spawn.${k} must be a finite number`);
  }
  if (!Array.isArray(def.blocks)) fail(`"${id}"`, 'blocks must be an array');
  if (def.defaultColor !== undefined && !(Number.isInteger(def.defaultColor) && def.defaultColor >= 0 && def.defaultColor <= 0xffffff)) {
    fail(`"${id}"`, 'defaultColor must be an integer 0xRRGGBB');
  }
  const defaultColor = def.defaultColor ?? DEFAULT_BLOCK_COLOR;

  const blocks = [];
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  const grow = (x, y, z) => {
    if (x < min.x) min.x = x; if (y < min.y) min.y = y; if (z < min.z) min.z = z;
    if (x > max.x) max.x = x; if (y > max.y) max.y = y; if (z > max.z) max.z = z;
  };

  def.blocks.forEach((b, i) => {
    validateBlock(b, i, id);
    const quat = orientationOf(b);
    // Cylinders ignore size[2]; it is reported equal to the diameter so a view
    // can scale a unit cylinder by size directly.
    const size = { x: b.size[0], y: b.size[1], z: b.shape === 'cylinder' ? b.size[0] : b.size[2] };
    const half = blockHalfExtents(b.shape, size, quat);
    const corners = half ? null : localCorners(b.shape, size.x, size.y, size.z).map((c) => rotateByQuat(quat, c));
    const color = b.color ?? defaultColor;
    // launch: local axes -> world axes, turned by the block's rotation
    let launch = null;
    if (b.launch !== undefined) {
      const [x, y, z] = rotateByQuat(quat, b.launch);
      launch = { x, y, z };
    }
    for (const o of repeatOffsets(b.repeat)) {
      const pos = { x: b.pos[0] + o[0], y: b.pos[1] + o[1], z: b.pos[2] + o[2] };
      const block = { index: blocks.length, shape: b.shape, pos, quat: quat.slice(), size: { ...size }, color };
      if (b.friction !== undefined) block.friction = b.friction;
      if (b.bounce !== undefined) block.bounce = b.bounce;
      if (launch) block.launch = { ...launch };
      blocks.push(block);
      if (half) {
        grow(pos.x - half[0], pos.y - half[1], pos.z - half[2]);
        grow(pos.x + half[0], pos.y + half[1], pos.z + half[2]);
      } else {
        for (const c of corners) grow(pos.x + c[0], pos.y + c[1], pos.z + c[2]);
      }
    }
  });

  if (def.credit !== undefined && def.credit !== null && typeof def.credit !== 'string') {
    fail(`"${id}"`, 'credit must be a string');
  }

  if (blocks.length === 0) {
    // An empty world: bounds collapse to the spawn point.
    grow(sp.x, sp.y, sp.z);
  }

  const { finish, medals } = resolveTimedRun(def, id);

  return {
    def,
    id,
    name: String(def.name ?? id),
    description: String(def.description ?? ''),
    version: isNum(def.version) ? def.version : 1,
    spawn: { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw, pitch: 0, roll: 0 },
    blocks,
    bounds: { min, max },
    finish,
    medals,
    credit: typeof def.credit === 'string' ? def.credit : null,
  };
}

/**
 * The timed run: def.finish -> { pos, quat, size } and def.medals -> Medals,
 * both null when absent. A finish needs medals (gold < silver < bronze, all
 * positive); medals without a finish are an error too. The finish is a trigger,
 * not a block: it does not count toward the world's bounds.
 */
function resolveTimedRun(def, id) {
  const where = `"${id}"`;
  const fd = def.finish;
  const md = def.medals;
  if (fd === undefined || fd === null) {
    if (md !== undefined && md !== null) fail(where, 'medals given without a finish');
    return { finish: null, medals: null };
  }
  if (typeof fd !== 'object') fail(where, 'finish must be an object');
  if (!isVec3(fd.pos)) fail(where, 'finish.pos must be [x, y, z] of finite numbers');
  if (!isVec3(fd.size)) fail(where, 'finish.size must be [x, y, z] of finite numbers');
  fd.size.forEach((v, k) => { if (!(v > 0)) fail(where, `finish.size[${k}] must be a positive number, got ${v}`); });
  if (fd.rot !== undefined && !isVec3(fd.rot)) fail(where, 'finish.rot must be [x, y, z] degrees');
  if (fd.quat !== undefined && !normalisedQuat(fd.quat)) fail(where, 'finish.quat must be [x, y, z, w]: four finite numbers, not all zero');
  if (!md || typeof md !== 'object') fail(where, 'a finish needs medals { gold, silver, bronze }');
  for (const k of ['gold', 'silver', 'bronze']) {
    if (!isNum(md[k]) || md[k] <= 0) fail(where, `medals.${k} must be a positive number of seconds`);
  }
  if (!(md.gold < md.silver && md.silver < md.bronze)) fail(where, 'medals must satisfy gold < silver < bronze');
  return {
    finish: {
      pos: { x: fd.pos[0], y: fd.pos[1], z: fd.pos[2] },
      quat: orientationOf(fd),
      size: { x: fd.size[0], y: fd.size[1], z: fd.size[2] },
    },
    medals: { gold: md.gold, silver: md.silver, bronze: md.bronze },
  };
}
