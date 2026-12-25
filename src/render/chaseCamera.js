import { cameraShake } from './shake.js';

export const BACK = 8.5;
export const UP = 3.3;
export const LOOK_AHEAD = 8;
const LOOK_UP = 1.0;
export const YAW_K = 6.5; // yaw follow rate, 1/s
const FOV_K = 3;
const FOV_MIN = 60;
const FOV_MAX = 78;
const FOV_SPEED = 55;
export const MIN_CAMERA_HEIGHT = 1.0;
export const HEIGHT_K = 6; // height follow rate on the ground, 1/s
export const HEIGHT_K_AIR = 1.8; // looser while airborne, so a jump reads as a jump
const PITCH_K = 4; // pitch follow rate, 1/s
const PITCH_K_AIR = 1.5;
const PITCH_FOLLOW = 0.5; // fraction of the car's pitch the view follows
const PITCH_LIMIT = 0.6;
export const STUNT_PITCH_IGNORE = (35 * Math.PI) / 180; // stunt mode: steeper than this, the view ignores car pitch

// stunt mode: boom shortening and vertical-speed framing
export const BOOM_TAU_IN = 0.03; // s; pulled in ~95% within 0.1 s
export const BOOM_TAU_OUT = 0.2; // s; eased back ~95% within 0.6 s
export const VY_TAU = 0.25; // s; smoothing of the estimated vertical speed
export const VY_DEAD = 4; // m/s; slower than this changes nothing
export const VY_FULL = 20; // m/s; full effect from here
export const FALL_RAISE = 5; // m the camera rises over the car at full fall
export const FALL_LOOK_DROP = 12; // m the look target sinks at full fall
export const CLIMB_LOWER = 0.8; // m the camera drops at full climb
export const CLIMB_LOOK_RISE = 5; // m the look target rises at full climb
const HEIGHT_K_FAST = 8; // stunt: height follow rate at full vertical speed, so a fall does not leave the camera far above

const clampP = (v) => (v < -PITCH_LIMIT ? -PITCH_LIMIT : v > PITCH_LIMIT ? PITCH_LIMIT : v);

function shortestAngle(d) {
  d = (d + Math.PI) % (2 * Math.PI);
  if (d < 0) d += 2 * Math.PI;
  return d - Math.PI;
}

/** Third-person chase camera driving a THREE.PerspectiveCamera. No allocation per update. */
export function createChaseCamera(camera) {
  let yaw = 0;
  let fov = FOV_MIN;
  let ready = false;
  let time = 0;
  let camY = 0; // smoothed target height
  let pitchS = 0; // smoothed car pitch
  let boomS = 1; // smoothed cameraBoom (stunt)
  let vyS = 0; // smoothed vertical speed (stunt)
  let prevY = 0;
  let vTilt = 0; // -1 falling .. +1 climbing
  const shake = { x: 0, y: 0 };

  function place(pose, k) {
    const raise = vTilt < 0 ? -vTilt * FALL_RAISE : -vTilt * CLIMB_LOWER;
    const lookShift = vTilt < 0 ? vTilt * FALL_LOOK_DROP : vTilt * CLIMB_LOOK_RISE;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    if (k > 0) cameraShake(shake, time, k); else { shake.x = 0; shake.y = 0; }
    camera.position.set(
      pose.x - fx * BACK * boomS + shake.x,
      Math.max(MIN_CAMERA_HEIGHT, camY + (UP + raise) * boomS) + shake.y,
      pose.z - fz * BACK * boomS,
    );
    // pitch > 0 is nose down, so a descent looks lower
    const lookY = camY + LOOK_UP - Math.sin(pitchS * PITCH_FOLLOW) * LOOK_AHEAD + lookShift;
    camera.lookAt(pose.x + fx * LOOK_AHEAD, lookY, pose.z + fz * LOOK_AHEAD);
  }

  function setFov(v) {
    if (Math.abs(camera.fov - v) > 0.01) {
      camera.fov = v;
      camera.updateProjectionMatrix();
    }
  }

  return {
    reset(pose) {
      yaw = pose.yaw;
      camY = pose.y || 0;
      pitchS = clampP(pose.pitch || 0);
      boomS = 1;
      vyS = 0;
      vTilt = 0;
      prevY = pose.y || 0;
      fov = FOV_MIN;
      ready = true;
      setFov(fov);
      place(pose);
    },
    /**
     * shakeK: 0..1 rough-ground intensity (see shake.js).
     * cameraYaw: stunt mode only; the yaw to sit behind instead of pose.yaw.
     * Also switches on pitch-ignoring while airborne or pitched past 35 degrees.
     * cameraBoom: stunt only, 0..1 fraction of the usual distance that is clear.
     * In stunt mode the view also frames drops and climbs from the car's vertical speed.
     */
    update(pose, speed, dt, shakeK = 0, airborne = false, cameraYaw = undefined, cameraBoom = 1) {
      time += dt;
      if (!ready) { this.reset(pose); return; }
      const stunt = typeof cameraYaw === 'number' && Number.isFinite(cameraYaw);
      let heightK = airborne ? HEIGHT_K_AIR : HEIGHT_K;
      if (stunt) {
        const y = pose.y || 0;
        if (dt > 0) {
          const raw = (y - prevY) / dt;
          if (Math.abs(raw) < 150) vyS += (raw - vyS) * (1 - Math.exp(-dt / VY_TAU)); // bigger jumps are teleports
          else vyS = 0;
        }
        prevY = y;
        const a = (Math.abs(vyS) - VY_DEAD) / (VY_FULL - VY_DEAD);
        const m = a <= 0 ? 0 : a >= 1 ? 1 : a * a * (3 - 2 * a);
        vTilt = vyS < 0 ? -m : m;
        heightK += (HEIGHT_K_FAST - heightK) * m;
        const target = cameraBoom >= 0 ? (cameraBoom > 1 ? 1 : cameraBoom) : 1; // NaN and negatives: clear
        boomS += (target - boomS) * (1 - Math.exp(-dt / (target < boomS ? BOOM_TAU_IN : BOOM_TAU_OUT)));
      }
      camY += ((pose.y || 0) - camY) * (1 - Math.exp(-heightK * dt));
      let pitchT = pose.pitch || 0;
      if (stunt && (airborne || !(Math.abs(pitchT) <= STUNT_PITCH_IGNORE))) pitchT = 0;
      pitchS += (clampP(pitchT) - pitchS) * (1 - Math.exp(-(airborne ? PITCH_K_AIR : PITCH_K) * dt));
      yaw += shortestAngle((stunt ? cameraYaw : pose.yaw) - yaw) * (1 - Math.exp(-YAW_K * dt));
      const t = Math.min(1, Math.abs(speed) / FOV_SPEED);
      const target = FOV_MIN + (FOV_MAX - FOV_MIN) * t;
      fov += (target - fov) * (1 - Math.exp(-FOV_K * dt));
      setFov(fov);
      place(pose, shakeK);
    },
    get yaw() { return yaw; },
  };
}
