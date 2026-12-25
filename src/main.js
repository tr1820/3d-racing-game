// Ghost Lap: game loop and screen flow. Wires sim, view, UI, input, audio, settings and storage.
//
// Screens: 'menu' -> 'racing' <-> 'paused' -> 'results' -> ('racing' | 'menu').
// The sim advances in fixed ticks of DT from an accumulator; rendering
// interpolates the car and ghost between the last two ticks.
//
// Two modes share the screens and the loop: race mode (session) and stunt mode
// (stunt, on Rapier: free roam, or a timed run from the spawn to a finish box).
// In stunt mode 'racing' means driving; only a timed run has a results screen.
// src/stunt/session.js (and with it Rapier) is reached only through a dynamic
// import() the first time a stunt world is started.
//
// Two more modes need no session and no physics engine: 'explore' (a free
// camera over a track or world, the car parked at the start) and 'replay'
// (playing back a built-in demo recording, see src/replay.js). Both use the
// 'racing' screen for "in progress" and the same pause overlay.

import { DT, TICK_HZ, SIM_VERSION } from './sim/constants.js';
import { createTrack } from './sim/track.js';
import { TRACKS } from './sim/tracks/index.js';
import { createSession } from './sim/session.js';
import { createView } from './render/view.js';
import { createUI } from './ui/ui.js';
import { createInput } from './input.js';
import { createRecordStore, createProgressStore, createStuntRecordStore } from './storage.js';
import { createSettingsStore } from './settings.js';
import { createAudio } from './audio/audio.js';
import { surfaceOf } from './sim/surfaces.js';
import { medalFor, nextMedal } from './sim/medals.js';
import { WORLDS } from './stunt/worlds/index.js';
import { createStuntWorld } from './stunt/world.js';
import { STUNT_SIM_VERSION } from './stunt/constants.js'; // plain data, no Rapier
import { normalizeTuning, isStandardTuning, tuningFromSettings, gripOf } from './sim/tuning.js';
import { DEMOS } from './demos/index.js'; // small metadata; recordings load on demand
import { createReplay, REPLAY_SKIP } from './replay.js';

/** Sim ticks to keep showing the car after the finish before the results appear (~2 s). */
const FINISH_HOLD_TICKS = 2 * TICK_HZ;
/** Smallest touchdown speed, m/s, that plays the 'land' thud; small hops stay quiet. */
const LAND_SOUND_MIN_IMPACT = 3;
/** Stunt mode: smallest collision speed, m/s, that plays the 'land' thud. */
const IMPACT_SOUND_MIN_SPEED = 5;
/** Largest wall-clock frame time fed to the accumulator, seconds. */
const MAX_FRAME = 0.1;
/** Explore: the free camera starts this far behind and above the start, metres. */
const EXPLORE_BACK = 18;
const EXPLORE_UP = 9;

const TWO_PI = Math.PI * 2;
/** Wrap an angle to [-PI, PI). */
const wrapAngle = (a) => a - TWO_PI * Math.floor((a + Math.PI) / TWO_PI);

const newPose = () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 });

function copyPose(dst, src) {
  dst.x = src.x; dst.y = src.y; dst.z = src.z;
  dst.yaw = src.yaw; dst.pitch = src.pitch; dst.roll = src.roll;
  return dst;
}

function copyCarPose(dst, car) {
  dst.x = car.pos.x; dst.y = car.pos.y; dst.z = car.pos.z;
  dst.yaw = car.yaw; dst.pitch = car.pitch; dst.roll = car.roll;
  return dst;
}

/** out = a..b at fraction f, angles the shortest way round. */
function lerpPose(out, a, b, f) {
  out.x = a.x + (b.x - a.x) * f;
  out.y = a.y + (b.y - a.y) * f;
  out.z = a.z + (b.z - a.z) * f;
  out.yaw = a.yaw + wrapAngle(b.yaw - a.yaw) * f;
  out.pitch = a.pitch + wrapAngle(b.pitch - a.pitch) * f;
  out.roll = a.roll + wrapAngle(b.roll - a.roll) * f;
  return out;
}

/** A multiplier without trailing zeros: 2, 2.5, 0.75. */
const fmtMult = (n) => String(Number(n.toFixed(2)));

/** HudState.customCar: null for the standard car, else "Custom car · power ×2 · speed ×3", plus " · grip assist" when it adds grip. */
function customCarLabel(t) {
  if (isStandardTuning(t)) return null;
  const grip = gripOf(t) !== 1 ? ' · grip assist' : '';
  return `Custom car · power ×${fmtMult(t.power)} · speed ×${fmtMult(t.topSpeed)}${grip}`;
}

/** "Lap 2 · Checkpoint 1" for an intermediate, "Lap 2" for the finish line. */
function splitLabel(track, lap, cpIndex) {
  return track.checkpoints[cpIndex].isFinish ? `Lap ${lap}` : `Lap ${lap} · Checkpoint ${cpIndex + 1}`;
}

// ───────────────────────────── boot ─────────────────────────────

const tracks = TRACKS.map(createTrack);
const trackById = new Map(tracks.map((t) => [t.id, t]));
const worlds = WORLDS.map(createStuntWorld);
const worldById = new Map(worlds.map((w) => [w.id, w]));

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
const uiRoot = /** @type {HTMLElement} */ (document.getElementById('ui'));
const view = createView(canvas);
const store = createRecordStore();
const progress = createProgressStore();
const stuntRecords = createStuntRecordStore();
const settings = createSettingsStore();
const audio = createAudio();

// The AudioContext may only start from a user gesture. Keep both listeners:
// unlock is safe to repeat and also resumes a context the browser suspended.
const unlockAudio = () => audio.unlock();
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

const input = createInput();
const ui = createUI(uiRoot, {
  onStart(trackId) {
    if (screen !== 'menu' || busy()) return;
    const t = trackById.get(trackId);
    if (t && isUnlocked(t)) startRace(t, menuTuning());
  },
  onStartStunt(worldId, timed) {
    if (screen !== 'menu' || busy()) return;
    const w = worldById.get(worldId);
    if (w) startStunt(w, !!timed, menuTuning());
  },
  onExplore(kind, id) {
    if (screen !== 'menu' || busy()) return;
    const target = kind === 'stunt' ? worldById.get(id) : trackById.get(id);
    if (target) startExplore(kind === 'stunt' ? 'stunt' : 'race', target);
  },
  onWatchDemo(kind, id) {
    if (screen !== 'menu' || busy()) return;
    const k = kind === 'stunt' ? 'stunt' : 'race';
    const target = k === 'stunt' ? worldById.get(id) : trackById.get(id);
    if (target) startReplay(k, target);
  },
  onClearStuntRecord(worldId) {
    stuntRecords.clear(worldId);
    ui.setWorlds(menuWorlds());
  },
  onResume() {
    if (screen === 'paused') resume();
  },
  onRestart() {
    restart();
  },
  onQuit() {
    if (screen === 'paused' || screen === 'results') goToMenu();
  },
  onClearRecord(trackId) {
    store.clear(trackId);
    if (screen === 'menu') showMenu();
  },
  onSettingsChange(patch) {
    const before = settings.get().unlockAll;
    const s = settings.set(patch);
    applySettings(s);
    if (s.unlockAll !== before && screen === 'menu') showMenu();
  },
});

/**
 * Push settings to the UI controls and the audio. waitForReady is read when a
 * session is created; carPower / carTopSpeed when one is started from the menu
 * (menuTuning), so changing them never affects a running session.
 */
function applySettings(s) {
  ui.setSettings(s);
  audio.setEnabled(s.soundEnabled);
  audio.setVolume(s.volume);
}
applySettings(settings.get());
ui.setWorlds(menuWorlds());

// UI click sound: one delegated listener for every button in the overlays.
uiRoot.addEventListener('click', (e) => {
  const t = e.target;
  if (t instanceof Element && t.closest('button')) audio.play('click');
});

/** @type {'menu' | 'racing' | 'paused' | 'results'} */
let screen = 'menu';
/** @type {import('./contracts').Track | null} */
let viewTrack = null;
/** @type {import('./contracts').Track} */
let track = tracks[0];
/** @type {import('./contracts').Session | null} */
let session = null;
/** @type {import('./contracts').StuntSession | null} */
let stunt = null;
/** Which session is running; null on the menu (and while stunt physics loads). */
/** @type {'race' | 'stunt' | null} */
let mode = null;
/** Stunt timed run: the stored record this attempt is up against, reloaded at every (re)spawn. */
/** @type {import('./contracts').StuntRecord | null} */
let stuntBest = null;
/**
 * Car strength of the current attempt (CarTuning, normalised), read from the
 * settings when a session is started from the menu and kept for its restarts.
 */
let tuning = normalizeTuning(null);
/** The attempt counts (records, ghost, medals, unlocks) only with the standard car. */
let ranked = true;
/** HudState.customCar for the current attempt. */
let customCar = /** @type {string | null} */ (null);
/** A stunt start is waiting for the physics engine. */
let stuntLoading = false;
/** A demo recording is loading. */
let demoLoading = false;
/** Explore and replay: the track or world on show and its kind. */
let viewKind = /** @type {'race' | 'stunt'} */ ('race');
/** @type {import('./contracts').StuntWorld | null} */
let viewWorld = null;
/** Explore: ground height and surface under the parked car. */
let parkedGroundY = 0;
/** Replay: the playback state (src/replay.js), its HUD label, the free camera and the track-query hint. */
/** @type {ReturnType<typeof createReplay> | null} */
let replay = null;
let replayLabel = '';
let replayFree = false;
let replayHint = /** @type {number | undefined} */ (undefined);
let replaySurface = 'tarmac';
/** @type {Promise<typeof import('./stunt/session.js')> | null} */
let stuntModule = null;
/** Called with the running session of either mode. */
/** @type {((s: any) => import('./contracts').CarInput) | null} */
let inputOverride = null;
/** In 'ready': the accelerator has been seen released since the session was created. */
let throttleReleased = false;
/** Surface under the car parked on the menu grid. */
let menuSurface = 'tarmac';

let acc = 0;
let lastNow = -1;
/** Ticks stepped since the finish, or -1 before it. */
let finishTicks = -1;
/** @type {import('./contracts').ResultsData | null} */
let pendingResults = null;

// Poses: before and after the last sim tick, and the interpolated one rendered.
const prevCar = newPose();
const currCar = newPose();
const drawCar = newPose();
const prevGhost = newPose();
const currGhost = newPose();
const drawGhost = newPose();
let hasPrevGhost = false;
let hasCurrGhost = false;

// Reused per-frame objects.
const frame = {
  car: drawCar,
  ghost: /** @type {import('./contracts').Pose | null} */ (null),
  speed: 0,
  steerAngle: 0,
  slip: 0,
  surface: 'tarmac',
  grounded: true,
  groundY: 0,
  cameraYaw: /** @type {number | undefined} */ (undefined),
  // Stunt mode only (race mode leaves the defaults): how much of the camera
  // boom is clear of blocks, and the normal of the surface under the car.
  cameraBoom: 1,
  groundNormal: /** @type {import('./contracts').Vec3 | undefined} */ (undefined),
  nextCheckpointIndex: 0,
  phase: /** @type {import('./contracts').Phase} */ ('countdown'),
  dt: 0,
};
const hud = {
  speedKmh: 0,
  time: 0,
  lap: 1,
  totalLaps: 1,
  bestTime: /** @type {number | null} */ (null),
  liveDelta: /** @type {number | null} */ (null),
  phase: /** @type {import('./contracts').Phase} */ ('countdown'),
  countdown: 0,
  wrongWay: false,
  missedCheckpoint: false,
  surface: /** @type {string | null} */ (null),
  mode: /** @type {'race' | 'stunt' | 'explore' | 'replay'} */ ('race'),
  altitude: /** @type {number | undefined} */ (0),
  timed: false,
  customCar: /** @type {string | null} */ (null),
  explore: { mouseCaptured: false },
  replay: { label: '', time: 0, duration: 0, speed: 1, paused: false, freeCamera: false },
};
const audioFrame = {
  active: false,
  speed: 0,
  throttle: 0,
  slip: 0,
  surface: 'tarmac',
  grounded: true,
  speedScale: 1,
};

function resize() {
  view.resize(window.innerWidth, window.innerHeight);
}
resize();
window.addEventListener('resize', resize);

input.on('confirm', () => {
  // On the racing screen Enter only starts a 'ready' session; the branch is
  // chosen before ui.confirm() runs, so the Enter that starts or restarts a
  // race cannot also start its countdown.
  if (screen === 'racing') {
    if (session && session.phase === 'ready') session.start();
  } else {
    ui.confirm();
  }
});
input.on('pause', () => {
  if (screen === 'racing') pause();
  else if (screen === 'paused') resume();
});
input.on('restart', () => restart());
input.onKey(onReplayKey);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'racing') pause();
});

// ──────────────────────────── screens ────────────────────────────

/**
 * A track is unlocked when it is the first one, the track before it has any
 * medal, or the unlockAll setting is on.
 */
function isUnlocked(t) {
  const i = tracks.indexOf(t);
  if (i <= 0) return i === 0;
  return settings.get().unlockAll || progress.getMedal(tracks[i - 1].id) != null;
}

function menuTracks() {
  return tracks.map((t, i) => {
    const locked = !isUnlocked(t);
    return {
      id: t.id,
      name: t.name,
      laps: t.laps,
      lengthM: t.length,
      bestTime: store.bestTime(t.id, t.version),
      medals: t.medals,
      medal: progress.getMedal(t.id),
      locked,
      lockedHint: locked && i > 0 ? `Earn a bronze medal on ${tracks[i - 1].name} to unlock` : null,
      demoTime: demoTimeOf('race', t),
    };
  });
}

/** The tuning a session started from the menu now would use. */
function menuTuning() {
  // Power, top speed and (with the grip assist on) the extra grip that goes with the top speed.
  return tuningFromSettings(settings.get());
}

/** Fix the car strength for a new attempt started from the menu. */
function setAttemptTuning(t) {
  tuning = normalizeTuning(t);
  ranked = isStandardTuning(tuning);
  customCar = customCarLabel(tuning);
}

/** Progress-store key of a stunt world's medal. */
function stuntMedalKey(w) {
  return 'stunt:' + w.id;
}

/** The stored best timed run of a world, or null. */
function loadStuntRecord(w) {
  return w.finish ? stuntRecords.load(w.id, w.version, STUNT_SIM_VERSION) : null;
}

function menuWorlds() {
  return worlds.map((w) => {
    let timed = null;
    if (w.finish) {
      const rec = loadStuntRecord(w);
      timed = { medals: w.medals, medal: progress.getMedal(stuntMedalKey(w)), bestTime: rec ? rec.time : null };
    }
    // A layout made by someone else carries a credit line; show it with the description.
    const description = w.credit ? `${w.description} ${w.credit}.` : w.description;
    return { id: w.id, name: w.name, description, blockCount: w.blocks.length, timed, demoTime: demoTimeOf('stunt', w) };
  });
}

/** Nothing else may start while the physics engine or a demo is loading. */
function busy() {
  return stuntLoading || demoLoading;
}

/** The built-in demo of a track or world when it matches the current map and sim versions, else null. */
function currentDemo(kind, target) {
  const d = Object.prototype.hasOwnProperty.call(DEMOS, target.id) ? DEMOS[target.id] : null;
  if (!d || d.kind !== kind || typeof d.load !== 'function') return null;
  const simVersion = kind === 'stunt' ? STUNT_SIM_VERSION : SIM_VERSION;
  return d.mapVersion === target.version && d.simVersion === simVersion && Number.isFinite(d.totalTime) ? d : null;
}

/** MenuTrack.demoTime / MenuWorld.demoTime. */
function demoTimeOf(kind, target) {
  const d = currentDemo(kind, target);
  return d ? d.totalTime : null;
}

/** Show the menu with fresh track and world data. */
function showMenu() {
  ui.setWorlds(menuWorlds());
  ui.showMenu(menuTracks());
}

function showTrack(t) {
  if (viewTrack !== t) {
    view.setTrack(t);
    viewTrack = t;
  }
  track = t;
}

/** Menu with the current track behind it and the car parked on the grid. */
function goToMenu() {
  if (stunt) {
    stunt.dispose();
    stunt = null;
  }
  // Explore and replay: back to the chase camera, no mouse look.
  view.setCameraMode('chase');
  input.setMouseLook(false);
  replay = null;
  replayFree = false;
  viewWorld = null;
  mode = null;
  session = null;
  pendingResults = null;
  finishTicks = -1;
  acc = 0;
  showTrack(track);
  copyPose(prevCar, track.start);
  copyPose(currCar, track.start);
  hasPrevGhost = hasCurrGhost = false;
  view.resetCamera(track.start);
  menuSurface = track.query(track.start.x, track.start.z).surface;
  screen = 'menu';
  showMenu();
}

/** Start (or restart) a race. A given tuning starts a new attempt from the menu; restarts keep the current one. */
function startRace(t, newTuning) {
  if (newTuning) setAttemptTuning(newTuning);
  showTrack(t);
  // Unranked (custom car): no ghost, no split deltas, no live delta.
  const best = ranked ? store.load(t.id, t.version) : null;
  session = createSession(t, best, { waitForReady: settings.get().waitForReady, tuning: { ...tuning } });
  mode = 'race';
  throttleReleased = false;
  pendingResults = null;
  finishTicks = -1;
  acc = 0;
  copyCarPose(currCar, session.car);
  copyPose(prevCar, currCar);
  snapshotGhost(currGhost);
  hasPrevGhost = hasCurrGhost;
  if (hasCurrGhost) copyPose(prevGhost, currGhost);
  view.resetCamera(currCar);
  screen = 'racing';
  ui.showHud();
}

function restart() {
  if (mode === 'explore') return; // nothing to restart
  if (mode === 'replay') {
    if (screen === 'racing' || screen === 'paused') {
      replay.restart();
      snapReplayCamera();
      if (screen === 'paused') {
        screen = 'racing';
        ui.showHud();
        if (replayFree) input.setMouseLook(true, canvas);
      }
    }
    return;
  }
  if (mode === 'stunt') {
    if (screen === 'racing' || screen === 'paused' || screen === 'results') {
      stunt.respawn();
      beginStuntAttempt();
      snapStunt();
      screen = 'racing';
      ui.showHud();
    }
    return;
  }
  if (screen === 'racing' || screen === 'paused' || screen === 'results') startRace(track);
}

/** The stunt session module, imported and its physics initialised once. A failed load can be retried. */
function loadStuntModule() {
  if (!stuntModule) {
    stuntModule = import('./stunt/session.js').then(async (m) => {
      await m.loadPhysics();
      return m;
    });
    stuntModule.catch(() => { stuntModule = null; });
  }
  return stuntModule;
}

async function startStunt(world, timed, newTuning) {
  setAttemptTuning(newTuning);
  stuntLoading = true;
  ui.showLoading('Loading physics…');
  try {
    const m = await loadStuntModule();
    ui.showLoading(null);
    view.setWorld(world);
    viewTrack = null; // the world replaced the track; goToMenu rebuilds it
    stunt = m.createStuntSession(world, { timed, tuning: { ...tuning } });
  } catch (err) {
    console.error('Stunt mode failed to start:', err);
    stuntLoading = false;
    ui.showLoading(null);
    goToMenu();
    ui.flashMessage('Could not load stunt mode. Please try again.');
    return;
  }
  stuntLoading = false;
  mode = 'stunt';
  session = null;
  hasPrevGhost = hasCurrGhost = false;
  beginStuntAttempt();
  snapStunt();
  screen = 'racing';
  ui.showHud();
}

/** A fresh stunt attempt: no pending results, and (timed) the best time to beat reloaded. */
function beginStuntAttempt() {
  pendingResults = null;
  finishTicks = -1;
  stuntBest = stunt.timed && ranked ? loadStuntRecord(stunt.world) : null;
}

/** Settle on the stunt car's current pose: clear the accumulator and interpolation, snap the camera. */
function snapStunt() {
  acc = 0;
  // Drop stale events; a timed (re)spawn queues the first countdown beep, which still plays.
  const events = stunt.drainEvents();
  for (let i = 0; i < events.length; i++) if (events[i].type === 'countdown') audio.play('countdown');
  const car = stunt.car;
  copyCarPose(currCar, car);
  copyPose(prevCar, currCar);
  copyPose(drawCar, currCar);
  view.resetCamera({ ...currCar, yaw: car.cameraYaw });
}

function pause() {
  screen = 'paused';
  input.setMouseLook(false);
  ui.showPause();
}

function resume() {
  // Drop accumulated time and settle on the latest tick so nothing lurches.
  acc = 0;
  copyPose(prevCar, currCar);
  if (hasCurrGhost) copyPose(prevGhost, currGhost);
  hasPrevGhost = hasCurrGhost;
  lastNow = -1;
  screen = 'racing';
  ui.showHud();
  if (mode === 'explore' || (mode === 'replay' && replayFree)) {
    input.setMouseLook(true, canvas);
    input.readFly(); // drop look input gathered before the pause
  }
}

// ──────────────────────── explore and replay ────────────────────────

/**
 * Show a track or world for explore or replay: no session and no physics
 * engine, only the resolved track or world (a stunt world is plain data).
 */
function showMap(kind, target) {
  viewKind = kind;
  if (kind === 'stunt') {
    view.setWorld(target);
    viewTrack = null; // the world replaced the track; goToMenu rebuilds it
    viewWorld = target;
  } else {
    showTrack(target);
    viewWorld = null;
  }
  session = null;
  pendingResults = null;
  finishTicks = -1;
  acc = 0;
  hasPrevGhost = hasCurrGhost = false;
}

/** Fly around a track or world with the car parked at its start. */
function startExplore(kind, target) {
  showMap(kind, target);
  const start = kind === 'stunt' ? target.spawn : target.start;
  copyPose(prevCar, start);
  copyPose(currCar, start);
  copyPose(drawCar, start);
  parkedGroundY = start.y;
  menuSurface = kind === 'stunt' ? 'tarmac' : target.query(start.x, start.z).surface;
  mode = 'explore';
  view.resetCamera(start);
  view.setCameraMode('fly');
  // Behind and above the start, looking at it.
  const sy = Math.sin(start.yaw), cy = Math.cos(start.yaw);
  view.setFlyPose({
    x: start.x - sy * EXPLORE_BACK,
    y: start.y + EXPLORE_UP,
    z: start.z - cy * EXPLORE_BACK,
    yaw: start.yaw,
    pitch: -Math.atan2(EXPLORE_UP, EXPLORE_BACK),
  });
  input.setMouseLook(true, canvas);
  input.readFly(); // start with no stale look input
  lastNow = -1;
  screen = 'racing';
  ui.showHud();
}

/** Load the demo recording of a track or world and play it. Stays on the menu when there is none or it fails to load. */
async function startReplay(kind, target) {
  const demo = currentDemo(kind, target);
  if (!demo) {
    ui.flashMessage('There is no demo run for this map yet.');
    return;
  }
  demoLoading = true;
  ui.showLoading('Loading demo…');
  let rp;
  try {
    const rec = await demo.load();
    if (!rec || rec.kind !== kind) throw new Error('Demo recording does not match the map');
    rp = createReplay(rec);
  } catch (err) {
    console.error('Demo run failed to load:', err);
    demoLoading = false;
    ui.showLoading(null);
    ui.flashMessage('Could not load the demo run. Please try again.');
    return;
  }
  demoLoading = false;
  ui.showLoading(null);
  if (screen !== 'menu') return;
  showMap(kind, target);
  replay = rp;
  // demo.note says how an unusual run was made, e.g. "tool-assisted · custom car power ×25, speed ×5".
  replayLabel = `Demo run · ${target.name}${demo.note ? ` · ${demo.note}` : ''}`;
  replayFree = false;
  replayHint = undefined;
  mode = 'replay';
  view.setCameraMode('chase');
  input.setMouseLook(false);
  snapReplayCamera();
  lastNow = -1;
  screen = 'racing';
  ui.showHud();
}

/** After a jump in the replay: put the car at the new position and the chase camera straight behind it. */
function snapReplayCamera() {
  replayHint = undefined;
  copyPose(drawCar, replay.pose);
  view.resetCamera(viewKind === 'stunt' ? { ...replay.pose, yaw: replay.cameraYaw } : replay.pose);
}

/** Replay shortcuts (input.onKey). Space and the arrows belong to the free camera while it is on. */
function onReplayKey(code) {
  if (mode !== 'replay' || screen !== 'racing' || !replay) return;
  const car = !replayFree; // the car camera: Space and the arrows also control playback
  switch (code) {
    case 'Space': if (car) replay.togglePause(); break;
    case 'KeyK': replay.togglePause(); break;
    case 'ArrowLeft': if (car) skipReplay(-REPLAY_SKIP); break;
    case 'KeyJ': skipReplay(-REPLAY_SKIP); break;
    case 'ArrowRight': if (car) skipReplay(REPLAY_SKIP); break;
    case 'KeyL': skipReplay(REPLAY_SKIP); break;
    case 'ArrowDown': if (car) replay.stepSpeed(-1); break;
    case 'Comma': replay.stepSpeed(-1); break;
    case 'ArrowUp': if (car) replay.stepSpeed(1); break;
    case 'Period': replay.stepSpeed(1); break;
    case 'KeyF': setReplayFreeCamera(!replayFree); break;
    default: break;
  }
}

function skipReplay(seconds) {
  replay.skip(seconds);
  snapReplayCamera();
}

/** The free camera in a replay: on starts from where the chase camera is. */
function setReplayFreeCamera(on) {
  replayFree = on;
  if (on) {
    view.setCameraMode('fly');
    input.setMouseLook(true, canvas);
    input.readFly();
  } else {
    view.setCameraMode('chase');
    input.setMouseLook(false);
  }
}

// ───────────────────────────── sim ─────────────────────────────

/** Copy the session's ghost pose into out; sets hasCurrGhost when target is currGhost. */
function snapshotGhost(out) {
  const g = session ? session.ghostPose() : null;
  if (g) copyPose(out, g);
  if (out === currGhost) hasCurrGhost = !!g;
  return !!g;
}

/** Input for this tick: the dev-hook override when set, otherwise the keyboard. */
function readInput() {
  return inputOverride ? inputOverride(mode === 'stunt' ? stunt : session) : input.read();
}

/** In 'ready', a fresh press of the accelerator (released since the session began, then pressed) starts the countdown. */
function checkReadyThrottle() {
  if (readInput().throttle > 0) {
    if (throttleReleased) session.start();
  } else {
    throttleReleased = true;
  }
}

function stepSim(dtWall) {
  acc += dtWall;
  const n = Math.floor(acc / DT);
  if (n <= 0) return;
  acc -= n * DT;
  for (let i = 0; i < n; i++) {
    if (i === n - 1) {
      // Keep the pose from before the last tick for interpolation.
      copyCarPose(prevCar, session.car);
      hasPrevGhost = snapshotGhost(prevGhost);
    }
    session.step(readInput());
    if (finishTicks >= 0) finishTicks++;
    else if (session.phase === 'finished') finishTicks = 0;
  }
  copyCarPose(currCar, session.car);
  snapshotGhost(currGhost);
}

function stepStunt(dtWall) {
  acc += dtWall;
  const n = Math.floor(acc / DT);
  if (n <= 0) return;
  acc -= n * DT;
  for (let i = 0; i < n; i++) {
    if (i === n - 1) copyCarPose(prevCar, stunt.car);
    stunt.step(readInput());
    if (finishTicks >= 0) finishTicks++;
    else if (stunt.phase === 'finished') finishTicks = 0;
  }
  copyCarPose(currCar, stunt.car);
}

function handleStuntEvents() {
  const events = stunt.drainEvents();
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.type === 'land') {
      if (ev.impact >= LAND_SOUND_MIN_IMPACT) audio.play('land');
    } else if (ev.type === 'impact') {
      if (ev.speed >= IMPACT_SOUND_MIN_SPEED) audio.play('land');
    } else if (ev.type === 'countdown') {
      audio.play('countdown');
    } else if (ev.type === 'go') {
      ui.flashMessage('GO!');
      audio.play('go');
    } else if (ev.type === 'finish') {
      onStuntFinish(ev.time);
    }
  }
}

/** A timed stunt run reached the finish box: record, medal, and the results shown after the hold. */
function onStuntFinish(time) {
  const w = stunt.world;
  if (!ranked) {
    // Custom car: the time is shown but not recorded; no medal.
    pendingResults = {
      trackName: w.name,
      totalTime: time,
      previousBestTime: null,
      isNewBest: false,
      medal: null,
      medals: w.medals,
      nextMedal: null,
      unlockedTrackName: null,
      unranked: true,
      rows: [],
    };
    if (finishTicks < 0) finishTicks = 0;
    audio.play('finish');
    return;
  }
  const medal = medalFor(time, w.medals);
  const previous = loadStuntRecord(w);
  const isNewBest = !previous || time < previous.time;
  if (isNewBest) {
    stuntRecords.save({
      worldId: w.id,
      worldVersion: w.version,
      simVersion: STUNT_SIM_VERSION,
      time,
      date: new Date().toISOString(),
      run: stunt.exportRun(),
    });
  }
  progress.awardMedal(stuntMedalKey(w), medal);
  ui.setWorlds(menuWorlds());
  pendingResults = {
    trackName: w.name,
    totalTime: time,
    previousBestTime: previous ? previous.time : null,
    isNewBest,
    medal,
    medals: w.medals,
    nextMedal: nextMedal(time, w.medals),
    unlockedTrackName: null,
    rows: [],
  };
  if (finishTicks < 0) finishTicks = 0;
  audio.play(isNewBest ? 'record' : 'finish');
}

function handleEvents() {
  const events = session.drainEvents();
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.type === 'countdown') {
      audio.play('countdown');
    } else if (ev.type === 'go') {
      ui.flashMessage('GO!');
      audio.play('go');
    } else if (ev.type === 'checkpoint') {
      ui.flashSplit({ label: splitLabel(track, ev.lap, ev.index), time: ev.time, delta: ev.delta });
      if (!ev.isFinish) audio.play(ev.delta == null || ev.delta <= 0 ? 'checkpointAhead' : 'checkpointBehind');
      else if (ev.lap < session.totalLaps) audio.play('lap');
      // The final crossing is voiced by the 'finish' event.
    } else if (ev.type === 'land') {
      if (ev.impact >= LAND_SOUND_MIN_IMPACT) audio.play('land');
    } else if (ev.type === 'finish') {
      onFinish(ev.result);
      audio.play(pendingResults.isNewBest ? 'record' : 'finish');
    }
  }
}

function onFinish(result) {
  const C = track.checkpoints.length;
  if (!ranked) {
    // Custom car: times only. No record, medal or unlock; no best to compare with.
    pendingResults = {
      trackName: track.name,
      totalTime: result.totalTime,
      previousBestTime: null,
      isNewBest: false,
      medal: null,
      medals: track.medals,
      nextMedal: null,
      unlockedTrackName: null,
      unranked: true,
      rows: result.splits.map((time, i) => ({
        label: splitLabel(track, Math.floor(i / C) + 1, i % C),
        time,
        bestTime: null,
        delta: null,
      })),
    };
    if (finishTicks < 0) finishTicks = 0;
    return;
  }
  if (result.isNewBest) store.save(result.record);
  const prevSplits = result.previousBest ? result.previousBest.splits : null;
  const rows = result.splits.map((time, i) => {
    const bestTime = prevSplits && typeof prevSplits[i] === 'number' ? prevSplits[i] : null;
    return {
      label: splitLabel(track, Math.floor(i / C) + 1, i % C),
      time,
      bestTime,
      delta: bestTime != null ? time - bestTime : null,
    };
  });
  // Medal for this run; the progress store keeps the best ever. Awarded whether or not this is a new best time.
  const medal = medalFor(result.totalTime, track.medals);
  const idx = tracks.indexOf(track);
  const next = idx >= 0 && idx + 1 < tracks.length ? tracks[idx + 1] : null;
  const nextWasLocked = next ? !isUnlocked(next) : false;
  progress.awardMedal(track.id, medal);
  const unlockedTrackName = next && nextWasLocked && isUnlocked(next) ? next.name : null;
  pendingResults = {
    trackName: track.name,
    totalTime: result.totalTime,
    previousBestTime: result.previousBest?.totalTime ?? null,
    isNewBest: result.isNewBest,
    medal,
    medals: track.medals,
    nextMedal: nextMedal(result.totalTime, track.medals),
    unlockedTrackName,
    rows,
  };
  if (finishTicks < 0) finishTicks = 0;
}

// ───────────────────────────── loop ─────────────────────────────

function tick(now) {
  requestAnimationFrame(tick);
  const dtWall = lastNow < 0 ? 0 : Math.min(MAX_FRAME, Math.max(0, (now - lastNow) / 1000));
  lastNow = now;

  if (session) {
    if (screen === 'racing') {
      if (session.phase === 'ready') checkReadyThrottle();
      stepSim(dtWall);
    }
    handleEvents();
    if (screen === 'racing' && pendingResults && finishTicks >= FINISH_HOLD_TICKS) {
      screen = 'results';
      ui.showResults(pendingResults);
      if (pendingResults.medal) audio.play('medal');
    }
  } else if (stunt) {
    if (screen === 'racing') stepStunt(dtWall);
    handleStuntEvents();
    if (screen === 'racing' && pendingResults && finishTicks >= FINISH_HOLD_TICKS) {
      screen = 'results';
      ui.showResults(pendingResults);
      if (pendingResults.medal) audio.play('medal');
    }
  } else if (mode === 'replay') {
    replay.advance(screen === 'racing' ? dtWall : 0);
  }
  // The free camera moves only while the HUD is up (explore, or a replay's free camera).
  if (screen === 'racing' && (mode === 'explore' || (mode === 'replay' && replayFree))) {
    view.updateFly(input.readFly(), dtWall);
  }

  if (mode === 'replay') {
    copyPose(drawCar, replay.pose);
  } else {
    const alpha = session || stunt ? acc / DT : 0;
    lerpPose(drawCar, prevCar, currCar, alpha);
  }
  if (hasCurrGhost) {
    if (hasPrevGhost) lerpPose(drawGhost, prevGhost, currGhost, alpha);
    else copyPose(drawGhost, currGhost);
    frame.ghost = drawGhost;
  } else {
    frame.ghost = null;
  }

  if (session) {
    const car = session.car;
    const phase = session.phase;
    if (screen !== 'results') {
      hud.speedKmh = Math.abs(car.speed) * 3.6;
      hud.time = session.time;
      hud.lap = session.lap;
      hud.totalLaps = session.totalLaps;
      hud.bestTime = session.best?.totalTime ?? null;
      hud.liveDelta = phase === 'racing' ? session.liveDelta : null;
      hud.phase = phase;
      hud.countdown = session.countdown;
      hud.wrongWay = session.wrongWay;
      hud.missedCheckpoint = session.missedCheckpoint;
      hud.surface = surfaceOf(car.surface).name;
      hud.mode = 'race';
      hud.altitude = 0;
      hud.timed = false;
      hud.customCar = customCar;
      ui.updateHud(hud);
    }
    frame.speed = car.speed;
    frame.steerAngle = car.steerAngle;
    frame.slip = car.slip;
    frame.surface = car.surface;
    // Straight from the latest tick: the shadow's ground and whether the car is airborne.
    frame.grounded = car.grounded;
    frame.groundY = track.query(car.pos.x, car.pos.z, car.s).height;
    frame.cameraYaw = undefined;
    frame.cameraBoom = 1;
    frame.groundNormal = undefined;
    frame.nextCheckpointIndex = session.nextCheckpoint.index;
    frame.phase = phase;

    // Continuous sound only on the racing screen: grid, countdown, race and the roll-out after the finish.
    audioFrame.active = screen === 'racing';
    audioFrame.speed = car.speed;
    audioFrame.throttle = car.throttle;
    audioFrame.slip = car.slip;
    audioFrame.surface = car.surface;
    audioFrame.grounded = car.grounded;
    audioFrame.speedScale = tuning.topSpeed;
  } else if (stunt) {
    const car = stunt.car;
    const timed = stunt.timed;
    hud.speedKmh = Math.abs(car.speed) * 3.6;
    hud.time = timed ? stunt.time : 0;
    hud.lap = 1;
    hud.totalLaps = 1;
    hud.bestTime = timed && stuntBest ? stuntBest.time : null;
    hud.liveDelta = null;
    hud.phase = timed ? (stunt.phase === 'running' ? 'racing' : stunt.phase) : 'racing';
    hud.countdown = timed ? stunt.countdown : 0;
    hud.timed = timed;
    hud.wrongWay = false;
    hud.missedCheckpoint = false;
    hud.surface = null;
    hud.mode = 'stunt';
    hud.altitude = car.pos.y;
    hud.customCar = customCar;
    ui.updateHud(hud);

    frame.speed = car.speed;
    frame.steerAngle = car.steerAngle;
    frame.slip = car.slip;
    frame.surface = 'tarmac';
    frame.grounded = car.grounded;
    frame.groundY = car.groundY;
    frame.cameraYaw = car.cameraYaw;
    frame.cameraBoom = car.cameraBoom ?? 1;
    frame.groundNormal = car.groundNormal;
    frame.nextCheckpointIndex = -1;
    frame.phase = 'racing';

    audioFrame.active = screen === 'racing';
    audioFrame.speed = car.speed;
    audioFrame.throttle = car.throttle;
    audioFrame.slip = car.slip;
    audioFrame.surface = 'tarmac';
    audioFrame.grounded = car.grounded;
    audioFrame.speedScale = tuning.topSpeed;
  } else if (mode === 'explore') {
    const fly = view.getFlyPose();
    hud.speedKmh = 0;
    hud.mode = 'explore';
    hud.altitude = fly.y;
    hud.explore.mouseCaptured = input.mouseCaptured;
    hud.customCar = null;
    ui.updateHud(hud);

    frame.speed = 0;
    frame.steerAngle = 0;
    frame.slip = 0;
    frame.surface = menuSurface;
    frame.grounded = true;
    frame.groundY = parkedGroundY;
    frame.cameraYaw = undefined;
    frame.cameraBoom = 1;
    frame.groundNormal = undefined;
    frame.nextCheckpointIndex = viewKind === 'race' ? 0 : -1;
    frame.phase = 'countdown';

    audioFrame.active = false;
    audioFrame.speed = 0;
    audioFrame.throttle = 0;
    audioFrame.slip = 0;
    audioFrame.surface = menuSurface;
    audioFrame.grounded = true;
    audioFrame.speedScale = 1;
  } else if (mode === 'replay') {
    const p = replay.pose;
    const stuntReplay = viewKind === 'stunt';
    if (stuntReplay) {
      frame.groundY = p.y; // no ground query in a world: the shadow sits under the car
      replaySurface = 'tarmac';
    } else {
      const q = track.query(p.x, p.z, replayHint);
      replayHint = q.s;
      frame.groundY = q.height;
      replaySurface = q.surface;
    }
    const r = hud.replay;
    r.label = replayLabel;
    r.time = replay.time;
    r.duration = replay.duration;
    r.speed = replay.speed;
    r.paused = replay.paused;
    r.freeCamera = replayFree;
    hud.speedKmh = replay.speedMs * 3.6;
    hud.mode = 'replay';
    hud.altitude = stuntReplay ? p.y : undefined;
    hud.customCar = null;
    ui.updateHud(hud);

    frame.speed = replay.speedMs;
    frame.steerAngle = 0;
    frame.slip = 0;
    frame.surface = replaySurface;
    frame.grounded = true;
    frame.cameraYaw = stuntReplay ? replay.cameraYaw : undefined;
    frame.cameraBoom = 1;
    frame.groundNormal = undefined;
    frame.nextCheckpointIndex = -1;
    frame.phase = 'racing';

    // The engine follows the replayed car only while it plays at normal speed.
    audioFrame.active = screen === 'racing' && !replay.paused && replay.speed === 1;
    audioFrame.speed = replay.speedMs;
    audioFrame.throttle = 0.5;
    audioFrame.slip = 0;
    audioFrame.surface = 'tarmac';
    audioFrame.grounded = true;
    audioFrame.speedScale = 1;
  } else {
    frame.speed = 0;
    frame.steerAngle = 0;
    frame.slip = 0;
    frame.surface = menuSurface;
    frame.grounded = true;
    frame.groundY = track.start.y;
    frame.cameraYaw = undefined;
    frame.cameraBoom = 1;
    frame.groundNormal = undefined;
    frame.nextCheckpointIndex = 0;
    frame.phase = 'countdown';

    audioFrame.active = false;
    audioFrame.speed = 0;
    audioFrame.throttle = 0;
    audioFrame.slip = 0;
    audioFrame.surface = menuSurface;
    audioFrame.grounded = true;
    audioFrame.speedScale = 1;
  }
  frame.dt = dtWall;
  view.update(frame);
  view.render();
  audio.update(audioFrame);
}

goToMenu();
requestAnimationFrame(tick);

// ─────────────────────────── dev hook ───────────────────────────

if (import.meta.env.DEV) {
  window.__ghostlap = {
    get session() { return session; },
    get screen() { return screen; },
    get mode() { return mode; },
    get stunt() { return stunt; },
    /** The current demo playback state (src/replay.js), or null. */
    get replay() { return replay; },
    demos: DEMOS,
    /** CarTuning of the running session, or the one the menu would use now. */
    get tuning() { return session || stunt ? { ...tuning } : menuTuning(); },
    tracks,
    worlds,
    store,
    stuntRecords,
    progress,
    audio,
    settings,
    setInputOverride(fn) { inputOverride = typeof fn === 'function' ? fn : null; },
    /** The current stunt attempt as a StuntRun (e.g. to save as a new medal reference), or null. */
    exportRun() { return stunt ? stunt.exportRun() : null; },
  };
}
