// Rough-ground shake: cheap deterministic noise (sums of sines), no allocation.
import { surfaceOf } from '../sim/surfaces.js';

export const CAR_SHAKE_Y = 0.04;     // m, at intensity 1
export const CAR_SHAKE_ROLL = 0.012; // rad
export const CAM_SHAKE_Y = 0.02;     // m
export const CAM_SHAKE_X = 0.01;     // m
export const SHAKE_FULL_SPEED = 20;  // m/s

/** Noise in [-1, 1] from time t; `ph` decorrelates channels. */
function noise(t, ph) {
  return (Math.sin(t * 41 + ph) + 0.6 * Math.sin(t * 57.3 + ph * 1.7 + 1) + 0.4 * Math.sin(t * 79.9 + ph * 2.3 + 2)) / 2;
}

/** 0..1: surface roughness scaled by speed (zero at rest, full by 20 m/s). */
export function shakeIntensity(surfaceId, speed) {
  const v = Math.min(1, Math.abs(speed || 0) / SHAKE_FULL_SPEED);
  return surfaceOf(surfaceId).roughness * v;
}

/** Writes out.y (m) and out.roll (rad) for the car model. */
export function carShake(out, t, k) {
  out.y = CAR_SHAKE_Y * k * noise(t, 0);
  out.roll = CAR_SHAKE_ROLL * k * noise(t, 3.1);
  return out;
}

/** Writes out.x, out.y (m) for the camera. */
export function cameraShake(out, t, k) {
  out.y = CAM_SHAKE_Y * k * noise(t, 5.7);
  out.x = CAM_SHAKE_X * k * noise(t, 9.2);
  return out;
}
