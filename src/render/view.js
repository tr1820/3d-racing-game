import * as THREE from 'three';
import { createCarModel, createBlob, placeBlob, WHEEL_RADIUS } from './carMesh.js';
import { createChaseCamera } from './chaseCamera.js';
import { createGround, createGroundTexture } from './ground.js';
import { carShake, shakeIntensity } from './shake.js';
import { createContentSlot } from './contentSlot.js';
import { createFlyCamera, trackFlyLimits, worldFlyLimits, FLY_FOV } from './flyCamera.js';
import { applyViewDistance, RACE_FOG_NEAR, RACE_FOG_FAR, RACE_CAMERA_FAR } from './viewDistance.js';

const SKY = 0x8ec9f0;
const GHOST_OPACITY = 0.35;
const GHOST_FADE_NEAR = 2;
const GHOST_FADE_FAR = 8;
const WHEEL_DROOP = 0.06; // metres the wheels hang while airborne
const DROOP_K = 12;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** @returns {import('../contracts').View} */
export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  return createViewCore(renderer, createGroundTexture());
}

/**
 * The view on a given renderer. Split from createView so tests can drive it
 * with a stub renderer (needs setPixelRatio, shadowMap, capabilities, setSize, render).
 * @returns {import('../contracts').View}
 */
export function createViewCore(renderer, groundTexture) {
  renderer.shadowMap.enabled = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, RACE_FOG_NEAR, RACE_FOG_FAR);

  scene.add(new THREE.HemisphereLight(0xdcefff, 0x4d6b3c, 1.9));
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
  sun.position.set(-60, 120, 40);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, RACE_CAMERA_FAR);
  const chase = createChaseCamera(camera);

  const ground = createGround(groundTexture, renderer.capabilities.getMaxAnisotropy());
  scene.add(ground.mesh);

  const car = createCarModel();
  const blob = createBlob();
  scene.add(car.root, blob.root);
  const ghost = createCarModel({ ghost: true });
  ghost.root.visible = false;
  scene.add(ghost.root);

  const content = createContentSlot(scene);
  const fly = createFlyCamera();
  let mode = 'chase';
  let flyPlaced = false; // a fly pose was set or the fly camera has been entered
  let chaseSnap = false; // snap the chase camera behind the car on the next update
  const snapPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  const UP_NORMAL = { x: 0, y: 1, z: 0 };
  let carSpin = 0;
  let ghostSpin = 0;
  let roll = 0;
  let shakeTime = 0;
  let droop = 0;
  const blobOpacity = blob.material.opacity;
  const shake = { y: 0, roll: 0 };
  let ghostPrev = null; // reused, no per-frame allocation
  const ghostPrevPos = new THREE.Vector3();

  function spinWheels(model, angle) {
    for (const w of model.wheels) w.rotation.x = angle;
  }

  return {
    setTrack(track) {
      content.setTrack(track);
      fly.setLimits(trackFlyLimits(track));
      applyViewDistance(null, scene.fog, camera, ground);
    },

    setWorld(world) {
      content.setWorld(world);
      fly.setLimits(worldFlyLimits(world));
      applyViewDistance(world, scene.fog, camera, ground);
    },

    resetCamera(pose) {
      if (mode === 'fly') {
        chaseSnap = true; // the chase camera is placed when chase mode returns
        ground.follow(fly.x, fly.z);
      } else {
        chase.reset(pose);
        ground.follow(pose.x, pose.z);
      }
      ghostPrev = null;
    },

    setCameraMode(next) {
      const m = next === 'fly' ? 'fly' : 'chase';
      if (m === mode) return;
      mode = m;
      if (m === 'fly') {
        if (!flyPlaced) { fly.captureFrom(camera); flyPlaced = true; }
        camera.fov = FLY_FOV;
        camera.updateProjectionMatrix();
        fly.applyTo(camera);
        ground.follow(fly.x, fly.z);
      } else {
        chaseSnap = true;
        // The next switch to 'fly' starts from the chase camera again, unless setFlyPose places it first.
        flyPlaced = false;
      }
    },

    setFlyPose(pose) {
      fly.setPose(pose);
      flyPlaced = true;
      if (mode === 'fly') {
        fly.applyTo(camera);
        ground.follow(fly.x, fly.z);
      }
    },

    getFlyPose() {
      if (!flyPlaced && mode === 'chase') fly.captureFrom(camera);
      return fly.getPose();
    },

    updateFly(input, dt) {
      if (mode !== 'fly') return;
      fly.update(input, dt);
      fly.applyTo(camera);
      ground.follow(fly.x, fly.z);
    },

    update(frame) {
      const dt = clamp(frame.dt || 0, 0, 0.1);
      const p = frame.car;

      // car
      car.root.position.set(p.x, p.y, p.z);
      car.root.rotation.set(p.pitch, p.yaw, p.roll);
      // visual body roll: lean towards the outside of the corner
      const rollTarget = clamp(frame.steerAngle * frame.speed * 0.0035, -0.06, 0.06);
      roll += (rollTarget - roll) * (1 - Math.exp(-10 * dt));
      shakeTime += dt;
      const k = shakeIntensity(frame.surface || 'tarmac', frame.speed);
      if (k > 0) carShake(shake, shakeTime, k); else { shake.y = 0; shake.roll = 0; }
      car.tilt.position.y = shake.y;
      car.tilt.rotation.z = roll + shake.roll;
      for (const pv of car.frontPivots) pv.rotation.y = frame.steerAngle;
      carSpin = (carSpin + (frame.speed / WHEEL_RADIUS) * dt) % (Math.PI * 2);
      spinWheels(car, carSpin);

      // shadow on the ground, not at the car's height
      const grounded = frame.grounded !== false;
      const groundY = Number.isFinite(frame.groundY) ? frame.groundY : p.y;
      const stunt = content.kind === 'world' || typeof frame.cameraYaw === 'number';
      placeBlob(blob, p, grounded, groundY, blobOpacity, stunt ? (frame.groundNormal || UP_NORMAL) : null, stunt);

      // wheels hang a little while airborne
      droop += ((grounded ? 0 : WHEEL_DROOP) - droop) * (1 - Math.exp(-DROOP_K * dt));
      for (const w of car.wheels) w.parent.position.y = WHEEL_RADIUS - droop;

      // ghost
      const g = frame.ghost;
      if (g) {
        ghost.root.position.set(g.x, g.y, g.z);
        ghost.root.rotation.set(g.pitch, g.yaw, g.roll);
        if (ghostPrev && dt > 0) {
          const v = ghostPrevPos.set(g.x, g.y, g.z).distanceTo(ghostPrev) / dt;
          ghostSpin = (ghostSpin + (Math.min(v, 80) / WHEEL_RADIUS) * dt) % (Math.PI * 2);
          spinWheels(ghost, ghostSpin);
        }
        if (!ghostPrev) ghostPrev = new THREE.Vector3();
        ghostPrev.set(g.x, g.y, g.z);
        const dx = g.x - p.x, dy = g.y - p.y, dz = g.z - p.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const t = clamp((d - GHOST_FADE_NEAR) / (GHOST_FADE_FAR - GHOST_FADE_NEAR), 0, 1);
        const fade = t * t * (3 - 2 * t);
        ghost.material.opacity = GHOST_OPACITY * fade;
        ghost.root.visible = fade > 0.01;
      } else {
        ghost.root.visible = false;
        ghostPrev = null;
      }

      content.setHighlight(frame.nextCheckpointIndex);
      content.tick(dt);
      if (mode === 'fly') return; // the fly camera and the ground follow it are moved by updateFly
      ground.follow(p.x, p.z);
      if (chaseSnap) {
        chaseSnap = false;
        snapPose.x = p.x; snapPose.y = p.y; snapPose.z = p.z; snapPose.pitch = p.pitch;
        snapPose.yaw = typeof frame.cameraYaw === 'number' ? frame.cameraYaw : p.yaw;
        chase.reset(snapPose);
        return;
      }
      chase.update(p, frame.speed, dt, k, frame.grounded === false, frame.cameraYaw, frame.cameraBoom);
    },

    render() {
      renderer.render(scene, camera);
    },

    resize(width, height) {
      renderer.setSize(width, height);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    },
  };
}
