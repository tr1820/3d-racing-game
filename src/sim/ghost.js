// Ghost recorder and player. Samples are flat: GHOST_STRIDE numbers per sample
// (x, y, z, yaw, pitch, roll, progress); sample i is at race time i / sampleHz.

import { GHOST_STRIDE } from './constants.js';

const TWO_PI = Math.PI * 2;
const round3 = (v) => Math.round(v * 1000) / 1000;
/** Wrap an angle to (-PI, PI]. */
export const wrapAngle = (a) => a - TWO_PI * Math.ceil((a - Math.PI) / TWO_PI);
const lerpAngle = (a, b, f) => a + wrapAngle(b - a) * f;

export function createGhostRecorder() {
  const samples = [];
  return {
    samples,
    /** Append one sample. pose: {x,y,z,yaw,pitch,roll}. */
    push(pose, progress) {
      samples.push(
        round3(pose.x),
        round3(pose.y),
        round3(pose.z),
        round3(wrapAngle(pose.yaw)),
        round3(wrapAngle(pose.pitch)),
        round3(wrapAngle(pose.roll)),
        round3(progress),
      );
    },
  };
}

/**
 * Player for a RaceRecord. Returns null when the record holds no samples.
 * endProgress (optional) is the progress at which the record finished; past the
 * last sample, timeAtProgress interpolates toward (record.totalTime, endProgress).
 */
export function createGhostPlayer(record, endProgress) {
  if (!record || !Array.isArray(record.samples) || record.samples.length < GHOST_STRIDE) return null;
  const data = record.samples;
  const hz = record.sampleHz;
  const n = Math.floor(data.length / GHOST_STRIDE);

  // Running maximum of progress, so "first time the run reached p" is a monotone search.
  const maxProg = new Float64Array(n);
  let m = -Infinity;
  for (let i = 0; i < n; i++) {
    m = Math.max(m, data[i * GHOST_STRIDE + 6]);
    maxProg[i] = m;
  }

  function poseAt(t) {
    const fi = Math.max(0, t * hz);
    let i0 = Math.floor(fi);
    let f = fi - i0;
    if (i0 >= n - 1) {
      i0 = n - 1;
      f = 0;
    }
    const a = i0 * GHOST_STRIDE;
    const b = Math.min(i0 + 1, n - 1) * GHOST_STRIDE;
    return {
      x: data[a] + (data[b] - data[a]) * f,
      y: data[a + 1] + (data[b + 1] - data[a + 1]) * f,
      z: data[a + 2] + (data[b + 2] - data[a + 2]) * f,
      yaw: wrapAngle(lerpAngle(data[a + 3], data[b + 3], f)),
      pitch: lerpAngle(data[a + 4], data[b + 4], f),
      roll: lerpAngle(data[a + 5], data[b + 5], f),
    };
  }

  /** Race time at which the recorded run first reached progress p (interpolated). */
  function timeAtProgress(p) {
    if (p <= maxProg[0]) return 0;
    if (p >= maxProg[n - 1]) {
      const tLast = (n - 1) / hz;
      const span = (endProgress ?? NaN) - maxProg[n - 1];
      if (!(span > 0) || !(record.totalTime > tLast)) return tLast;
      return tLast + (record.totalTime - tLast) * Math.min(1, (p - maxProg[n - 1]) / span);
    }
    let lo = 0;
    let hi = n - 1; // maxProg[lo] < p <= maxProg[hi]
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (maxProg[mid] >= p) hi = mid;
      else lo = mid;
    }
    const f = (p - maxProg[lo]) / (maxProg[hi] - maxProg[lo]);
    return (lo + f) / hz;
  }

  return { record, sampleCount: n, poseAt, timeAtProgress };
}
