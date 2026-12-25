import { GROUND_SIZE, GROUND_TILE } from './ground.js';

// Race-mode values (what the view always used before stunt worlds).
export const RACE_FOG_NEAR = 250;
export const RACE_FOG_FAR = 900;
export const RACE_CAMERA_FAR = 1500;

export const MIN_WORLD_RADIUS = 300;
export const FOG_NEAR_K = 1.5;
export const FOG_FAR_K = 5;
export const CAMERA_FAR_K = 6;

/** R: the larger of the world's horizontal extent and its height, at least 300 m. */
export function worldRadius(world) {
  const b = world && world.bounds;
  if (!b || !b.min || !b.max) return MIN_WORLD_RADIUS;
  const w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
  const h = b.max.y - Math.min(0, b.min.y);
  const r = Math.max(w, h);
  return Number.isFinite(r) ? Math.max(MIN_WORLD_RADIUS, r) : MIN_WORLD_RADIUS;
}

/** Fog and far-plane distances for a stunt world, or the race values for null. */
export function viewDistances(world) {
  if (!world) return { fogNear: RACE_FOG_NEAR, fogFar: RACE_FOG_FAR, far: RACE_CAMERA_FAR };
  const R = worldRadius(world);
  return {
    fogNear: Math.max(RACE_FOG_NEAR, FOG_NEAR_K * R),
    fogFar: Math.max(RACE_FOG_FAR, FOG_FAR_K * R),
    far: Math.max(RACE_CAMERA_FAR, CAMERA_FAR_K * R),
  };
}

/** Apply the distances to the fog, the camera and the ground plane. world = null restores race mode. */
export function applyViewDistance(world, fog, camera, ground) {
  const d = viewDistances(world);
  fog.near = d.fogNear;
  fog.far = d.fogFar;
  if (camera.far !== d.far) {
    camera.far = d.far;
    camera.updateProjectionMatrix();
  }
  // the ground follows the car, which is within a few metres of the camera
  ground.setReach(d.fogFar + 2 * GROUND_TILE);
  return d;
}

export { GROUND_SIZE };
