// Demo-run playback: pure logic, no DOM, three.js or Rapier.
//
// A DemoRecording (src/contracts.d.ts, DEMO RUNS) is a flat list of car poses
// sampled at sampleHz from GO. createReplay() wraps one in a transport: the
// playback position, speed steps, skips, pause and the end of the recording,
// plus what main.js needs to draw it without a simulation: the interpolated car
// pose, a smoothed speed derived from the poses, and (for stunt recordings) an
// eased chase-camera yaw that follows the direction of travel.

/** Playback speed steps. */
export const REPLAY_SPEEDS = [0.25, 0.5, 1, 2, 4];
/** Seconds moved by one skip. */
export const REPLAY_SKIP = 5;
/** Horizontal speed, m/s, above which the camera yaw follows the direction of travel. */
export const CAMERA_TRAVEL_SPEED = 4;
/** 1/s: how fast the camera yaw closes on its target. */
export const CAMERA_RATE = 5;
/** rad/s: the camera yaw never turns faster than this. */
export const CAMERA_MAX_RATE = 4;
/** s: time constant of the derived speed's smoothing (wall-clock time). */
export const SPEED_SMOOTH = 0.15;

const TWO_PI = Math.PI * 2;
const STRIDE = 6;

/** Wrap an angle to [-PI, PI). */
export const wrapAngle = (a) => a - TWO_PI * Math.floor((a + Math.PI) / TWO_PI);

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Number of whole samples in a recording. */
export function sampleCount(rec) {
  return rec && rec.samples ? Math.floor(rec.samples.length / STRIDE) : 0;
}

/** Seconds from the first sample to the last. */
export function recordingDuration(rec) {
  const n = sampleCount(rec);
  return n > 1 && rec.sampleHz > 0 ? (n - 1) / rec.sampleHz : 0;
}

/**
 * The car pose at time t (clamped to the recording), interpolated between the
 * two neighbouring samples; yaw, pitch and roll the shortest way round.
 */
export function samplePose(rec, t, out = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }) {
  const n = sampleCount(rec);
  if (n === 0) {
    out.x = out.y = out.z = out.yaw = out.pitch = out.roll = 0;
    return out;
  }
  const s = rec.samples;
  const u = clamp(Number.isFinite(t) ? t : 0, 0, recordingDuration(rec)) * rec.sampleHz;
  let i = Math.floor(u);
  let f = u - i;
  if (i >= n - 1) { i = n - 1; f = 0; }
  const a = i * STRIDE;
  const b = Math.min(i + 1, n - 1) * STRIDE;
  out.x = s[a] + (s[b] - s[a]) * f;
  out.y = s[a + 1] + (s[b + 1] - s[a + 1]) * f;
  out.z = s[a + 2] + (s[b + 2] - s[a + 2]) * f;
  out.yaw = wrapAngle(s[a + 3] + wrapAngle(s[b + 3] - s[a + 3]) * f);
  out.pitch = wrapAngle(s[a + 4] + wrapAngle(s[b + 4] - s[a + 4]) * f);
  out.roll = wrapAngle(s[a + 5] + wrapAngle(s[b + 5] - s[a + 5]) * f);
  return out;
}

/**
 * Velocity over the sample segment that contains t (the last segment at the
 * very end): speed (3D, m/s) and the horizontal components vx, vz.
 */
export function segmentVelocity(rec, t, out = { speed: 0, vx: 0, vz: 0 }) {
  const n = sampleCount(rec);
  if (n < 2) {
    out.speed = out.vx = out.vz = 0;
    return out;
  }
  const s = rec.samples;
  const u = clamp(Number.isFinite(t) ? t : 0, 0, recordingDuration(rec)) * rec.sampleHz;
  const i = Math.min(Math.floor(u), n - 2);
  const a = i * STRIDE, b = a + STRIDE;
  const hz = rec.sampleHz;
  const dx = (s[b] - s[a]) * hz, dy = (s[b + 1] - s[a + 1]) * hz, dz = (s[b + 2] - s[a + 2]) * hz;
  out.vx = dx;
  out.vz = dz;
  out.speed = Math.sqrt(dx * dx + dy * dy + dz * dz);
  return out;
}

/**
 * Playback state for one recording. Throws on a recording with no samples or
 * no sample rate.
 */
export function createReplay(rec) {
  if (!rec || !Array.isArray(rec.samples) || !(rec.sampleHz > 0) || sampleCount(rec) < 1) {
    throw new Error('Demo recording has no samples');
  }
  const duration = recordingDuration(rec);
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  const vel = { speed: 0, vx: 0, vz: 0 };
  let speedIndex = REPLAY_SPEEDS.indexOf(1);
  let cameraTarget = 0;

  const state = {
    recording: rec,
    kind: rec.kind,
    /** Seconds of recording, first sample to last. */
    duration,
    /** Playback position, seconds from GO. */
    time: 0,
    /** Playback speed multiplier, one of REPLAY_SPEEDS. */
    speed: 1,
    paused: false,
    /** Interpolated car pose at `time`. */
    pose,
    /** Derived car speed, m/s, smoothed. */
    speedMs: 0,
    /** Chase-camera yaw: the direction of travel when moving, eased. */
    cameraYaw: 0,

    /** True when the position is at the end of the recording. */
    get ended() { return state.time >= duration; },

    /** Advance by dt seconds of wall-clock time (times the speed, while playing). */
    advance(dt) {
      const d = Number.isFinite(dt) && dt > 0 ? dt : 0;
      if (!state.paused) {
        state.time += d * state.speed;
        if (state.time >= duration) {
          state.time = duration;
          state.paused = true;
        }
      }
      derive(d, false);
    },

    /** Pause, or resume; resuming at the end starts over from 0. */
    togglePause() {
      if (state.paused) {
        if (state.ended) seek(0);
        state.paused = false;
      } else {
        state.paused = true;
      }
    },

    /** Move by `seconds` (negative = back), clamped to the recording. Reaching the end pauses. */
    skip(seconds) {
      seek(state.time + (Number.isFinite(seconds) ? seconds : 0));
      if (state.ended) state.paused = true;
    },

    /** One speed step up (dir > 0) or down (dir < 0), held at the ends. */
    stepSpeed(dir) {
      speedIndex = clamp(speedIndex + (dir > 0 ? 1 : dir < 0 ? -1 : 0), 0, REPLAY_SPEEDS.length - 1);
      state.speed = REPLAY_SPEEDS[speedIndex];
    },

    /** Back to 0, playing. Keeps the speed. */
    restart() {
      seek(0);
      state.paused = false;
    },
  };

  /** Jump to t (clamped); the derived speed snaps, the camera yaw keeps easing. */
  function seek(t) {
    state.time = clamp(t, 0, duration);
    derive(0, true);
  }

  function derive(dt, snap) {
    samplePose(rec, state.time, pose);
    segmentVelocity(rec, state.time, vel);
    if (snap) state.speedMs = vel.speed;
    else state.speedMs += (vel.speed - state.speedMs) * (1 - Math.exp(-dt / SPEED_SMOOTH));
    if (Math.hypot(vel.vx, vel.vz) > CAMERA_TRAVEL_SPEED) cameraTarget = Math.atan2(vel.vx, vel.vz);
    const diff = wrapAngle(cameraTarget - state.cameraYaw);
    const maxTurn = CAMERA_MAX_RATE * dt;
    state.cameraYaw = wrapAngle(state.cameraYaw + clamp(diff * Math.min(1, CAMERA_RATE * dt), -maxTurn, maxTurn));
  }

  // Start: at 0, the camera behind the car's heading (or its travel, when already moving).
  samplePose(rec, 0, pose);
  segmentVelocity(rec, 0, vel);
  cameraTarget = Math.hypot(vel.vx, vel.vz) > CAMERA_TRAVEL_SPEED ? Math.atan2(vel.vx, vel.vz) : pose.yaw;
  state.cameraYaw = cameraTarget;
  state.speedMs = vel.speed;
  return state;
}
