import * as THREE from 'three';

export const FLY_SPEED = 25; // m/s
export const FLY_SPEED_FAST = 150; // m/s with Shift
export const FLY_EASE = 0.12; // s, time constant of the velocity easing
export const FLY_MIN_Y = 0.5; // never lower than this above the plain
export const FLY_PITCH_LIMIT = (89 * Math.PI) / 180;
export const FLY_FOV = 65;
export const FLY_MARGIN = 500; // m around the content, horizontally
export const FLY_HEADROOM = 400; // m above the content
export const FLY_EMPTY_HALF = 1000; // no content: a 2 km box
export const FLY_EMPTY_HEIGHT = 1000;

const TWO_PI = Math.PI * 2;
const MAX_DT = 0.1;

const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const clamp1 = (v) => (v !== v ? 0 : v < -1 ? -1 : v > 1 ? 1 : v);

/** Wrap an angle to (-PI, PI]. */
export function wrapAngle(a) {
  if (a > -Math.PI && a <= Math.PI) return a;
  a = (a + Math.PI) % TWO_PI;
  if (a <= 0) a += TWO_PI;
  return a - Math.PI;
}

/** Limits box used when there is no content. */
export function emptyFlyLimits() {
  return {
    minX: -FLY_EMPTY_HALF, maxX: FLY_EMPTY_HALF,
    minZ: -FLY_EMPTY_HALF, maxZ: FLY_EMPTY_HALF,
    maxY: FLY_EMPTY_HEIGHT,
  };
}

/** Stunt world: its bounds expanded by 500 m horizontally and up to its height plus 400 m. */
export function worldFlyLimits(world) {
  const b = world && world.bounds;
  if (!b || !b.min || !b.max) return emptyFlyLimits();
  return {
    minX: b.min.x - FLY_MARGIN, maxX: b.max.x + FLY_MARGIN,
    minZ: b.min.z - FLY_MARGIN, maxZ: b.max.z + FLY_MARGIN,
    maxY: Math.max(b.max.y, 0) + FLY_HEADROOM,
  };
}

/** Race track: the bounding box of its samples expanded by 500 m, up to 400 m above the highest sample. */
export function trackFlyLimits(track) {
  const s = track && track.samples;
  if (!s || !s.length) return emptyFlyLimits();
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y1 = 0;
  for (let i = 0; i < s.length; i++) {
    const p = s[i].pos;
    if (p.x < x0) x0 = p.x;
    if (p.x > x1) x1 = p.x;
    if (p.z < z0) z0 = p.z;
    if (p.z > z1) z1 = p.z;
    if (p.y > y1) y1 = p.y;
  }
  if (!Number.isFinite(x0 + x1 + z0 + z1)) return emptyFlyLimits();
  return {
    minX: x0 - FLY_MARGIN, maxX: x1 + FLY_MARGIN,
    minZ: z0 - FLY_MARGIN, maxZ: z1 + FLY_MARGIN,
    maxY: y1 + FLY_HEADROOM,
  };
}

const scratchDir = new THREE.Vector3();

/**
 * Free-flying camera state and movement. Pure maths: no WebGL, no DOM.
 * yaw as for a Pose (0 looks along +Z, turning left increases it); pitch > 0 looks up.
 * update() allocates nothing.
 */
export function createFlyCamera() {
  let x = 0, y = 10, z = 0, yaw = 0, pitch = 0;
  let vx = 0, vy = 0, vz = 0;
  let limits = emptyFlyLimits();

  return {
    setLimits(l) { limits = l || emptyFlyLimits(); },
    get limits() { return limits; },

    /** Place the camera (angles are normalised) and stop it. */
    setPose(p) {
      x = num(p.x); y = num(p.y); z = num(p.z);
      yaw = wrapAngle(num(p.yaw));
      const pt = num(p.pitch);
      pitch = pt < -FLY_PITCH_LIMIT ? -FLY_PITCH_LIMIT : pt > FLY_PITCH_LIMIT ? FLY_PITCH_LIMIT : pt;
      vx = vy = vz = 0;
    },

    getPose() { return { x, y, z, yaw, pitch }; },
    get x() { return x; },
    get y() { return y; },
    get z() { return z; },
    get yaw() { return yaw; },
    get pitch() { return pitch; },

    /** Take position and direction from a three.js camera (world matrix is refreshed). */
    captureFrom(camera) {
      camera.getWorldDirection(scratchDir);
      const d = scratchDir;
      this.setPose({
        x: camera.position.x, y: camera.position.y, z: camera.position.z,
        yaw: Math.atan2(d.x, d.z),
        pitch: Math.asin(d.y < -1 ? -1 : d.y > 1 ? 1 : d.y),
      });
    },

    /** Write position and orientation onto a three.js camera. */
    applyTo(camera) {
      camera.position.set(x, y, z);
      if (camera.rotation.order !== 'YXZ') camera.rotation.order = 'YXZ';
      // a camera looks down -Z, so turn it half a revolution to face +Z at yaw 0
      camera.rotation.set(pitch, yaw + Math.PI, 0);
    },

    update(input, dt) {
      dt = dt > MAX_DT ? MAX_DT : dt > 0 ? dt : 0;
      yaw = wrapAngle(yaw + num(input.yaw));
      pitch += num(input.pitch);
      if (pitch < -FLY_PITCH_LIMIT) pitch = -FLY_PITCH_LIMIT;
      else if (pitch > FLY_PITCH_LIMIT) pitch = FLY_PITCH_LIMIT;

      const f = clamp1(input.forward), s = clamp1(input.strafe), l = clamp1(input.lift);
      const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
      // forward along the view, strafe along the level right-hand side (-cos, 0, sin), lift along +Y
      let dx = f * cp * sy - s * cy;
      let dy = f * sp + l;
      let dz = f * cp * cy + s * sy;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len > 1) { dx /= len; dy /= len; dz /= len; }
      const speed = input.fast ? FLY_SPEED_FAST : FLY_SPEED;
      const tx = dx * speed, ty = dy * speed, tz = dz * speed;

      if (dt > 0) {
        // exact integral of an exponential ease toward the target, so the
        // distance covered does not depend on how the time is sliced into frames
        const a = Math.exp(-dt / FLY_EASE);
        const k = FLY_EASE * (1 - a);
        x += tx * dt + (vx - tx) * k;
        y += ty * dt + (vy - ty) * k;
        z += tz * dt + (vz - tz) * k;
        vx = tx + (vx - tx) * a;
        vy = ty + (vy - ty) * a;
        vz = tz + (vz - tz) * a;
      }

      const L = limits;
      if (x < L.minX) { x = L.minX; if (vx < 0) vx = 0; } else if (x > L.maxX) { x = L.maxX; if (vx > 0) vx = 0; }
      if (z < L.minZ) { z = L.minZ; if (vz < 0) vz = 0; } else if (z > L.maxZ) { z = L.maxZ; if (vz > 0) vz = 0; }
      const top = Math.max(L.maxY, FLY_MIN_Y);
      if (y < FLY_MIN_Y) { y = FLY_MIN_Y; if (vy < 0) vy = 0; } else if (y > top) { y = top; if (vy > 0) vy = 0; }
    },
  };
}
