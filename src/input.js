/** Keyboard state, mouse look and action events. */

const THROTTLE = ['KeyW', 'ArrowUp'];
const BRAKE = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const HANDBRAKE = ['Space'];

const ACTION_KEYS = {
  Escape: 'pause',
  KeyP: 'pause',
  KeyR: 'restart',
  Enter: 'confirm',
};

const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

/** Arrow-key look speed, rad/s. */
export const KEY_LOOK_RATE = 1.6;
/** Mouse look, rad per pixel. */
export const MOUSE_LOOK_SCALE = 0.0022;
/** Longest elapsed time one read may count for arrow-key look, s. */
export const MAX_LOOK_GAP = 0.1;

const has = (held, code) => (held.has(code) ? 1 : 0);

/**
 * Pure: turn held keys, elapsed time and accumulated mouse pixels into a FlyInput.
 * held: Set of KeyboardEvent.code. dt: seconds since the last read (clamped to
 * MAX_LOOK_GAP). mouseDx/mouseDy: pixels moved since the last read.
 */
export function computeFly(held, dt, mouseDx = 0, mouseDy = 0) {
  const gap = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), MAX_LOOK_GAP) : 0;
  const turn = has(held, 'ArrowLeft') - has(held, 'ArrowRight');
  const tilt = has(held, 'ArrowUp') - has(held, 'ArrowDown');
  return {
    forward: has(held, 'KeyW') - has(held, 'KeyS'),
    strafe: has(held, 'KeyD') - has(held, 'KeyA'),
    lift: Math.max(has(held, 'Space'), has(held, 'KeyE')) - Math.max(has(held, 'KeyC'), has(held, 'KeyQ')),
    yaw: turn * KEY_LOOK_RATE * gap - mouseDx * MOUSE_LOOK_SCALE,
    pitch: tilt * KEY_LOOK_RATE * gap - mouseDy * MOUSE_LOOK_SCALE,
    fast: held.has('ShiftLeft') || held.has('ShiftRight'),
  };
}

export function createInput() {
  const held = new Set();
  const listeners = { pause: [], restart: [], confirm: [] };
  const keyListeners = [];

  const anyHeld = (codes) => codes.some((c) => held.has(c));

  // Mouse look state.
  let lookEnabled = false;
  let lookTarget = null;
  let mouseDx = 0;
  let mouseDy = 0;
  let lastFlyRead = null;
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  const captured = () => lookTarget != null && document.pointerLockElement === lookTarget;

  function onKeyDown(e) {
    if (PREVENT.has(e.code)) e.preventDefault();
    held.add(e.code);
    if (e.repeat) return;
    const action = ACTION_KEYS[e.code];
    if (action) {
      for (const cb of listeners[action]) cb();
    }
    for (const cb of keyListeners) cb(e.code);
  }

  function onKeyUp(e) {
    if (PREVENT.has(e.code)) e.preventDefault();
    held.delete(e.code);
  }

  function onBlur() {
    held.clear();
  }

  function onTargetClick() {
    if (lookEnabled && lookTarget && !captured() && typeof lookTarget.requestPointerLock === 'function') {
      try {
        const p = lookTarget.requestPointerLock();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch { /* not allowed right now */ }
    }
  }

  function onMouseMove(e) {
    if (!captured()) return;
    mouseDx += e.movementX || 0;
    mouseDy += e.movementY || 0;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return {
    read() {
      const left = anyHeld(LEFT);
      const right = anyHeld(RIGHT);
      return {
        throttle: anyHeld(THROTTLE) ? 1 : 0,
        brake: anyHeld(BRAKE) ? 1 : 0,
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        handbrake: anyHeld(HANDBRAKE),
      };
    },
    on(action, cb) {
      if (listeners[action]) listeners[action].push(cb);
    },
    readFly() {
      const t = now();
      const dt = lastFlyRead == null ? 0 : (t - lastFlyRead) / 1000;
      lastFlyRead = t;
      const out = computeFly(held, dt, mouseDx, mouseDy);
      mouseDx = 0;
      mouseDy = 0;
      return out;
    },
    setMouseLook(enabled, target) {
      const on = !!enabled;
      const nextTarget = on ? (target || lookTarget) : lookTarget;
      if (lookEnabled && lookTarget && (!on || nextTarget !== lookTarget)) {
        lookTarget.removeEventListener('click', onTargetClick);
      }
      if (lookEnabled && !on) {
        document.removeEventListener('mousemove', onMouseMove);
        if (captured() && typeof document.exitPointerLock === 'function') document.exitPointerLock();
      }
      if (on) {
        if (!lookEnabled) document.addEventListener('mousemove', onMouseMove);
        if (nextTarget && (!lookEnabled || nextTarget !== lookTarget)) {
          nextTarget.addEventListener('click', onTargetClick);
        }
        lookTarget = nextTarget;
      }
      if (!on) {
        mouseDx = 0;
        mouseDy = 0;
      }
      lookEnabled = on;
    },
    get mouseCaptured() {
      return captured();
    },
    onKey(cb) {
      if (typeof cb === 'function') keyListeners.push(cb);
    },
  };
}
