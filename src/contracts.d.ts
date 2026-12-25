/**
 * Cross-module contracts. This file is the source of truth for every interface
 * that crosses a module boundary. It is documentation with types: nothing
 * imports it at runtime. Only the orchestrator changes it.
 *
 * CONVENTIONS
 * - Units: metres, seconds, radians. Y is up. The grass plain is y = 0.
 * - yaw is rotation about +Y. yaw = 0 faces +Z.
 *     forward = ( sin yaw, 0, cos yaw)
 *     right   = (-cos yaw, 0, sin yaw)     (the car's right-hand side)
 *   Turning LEFT increases yaw.
 * - A Pose maps straight onto a three.js Object3D whose model faces +Z:
 *     obj.rotation.order = 'YXZ'; obj.rotation.set(pose.pitch, pose.yaw, pose.roll)
 *   Pose x/y/z is the point on the ground under the centre of the car.
 * - All sim objects are plain objects and numbers. No three.js types in src/sim.
 * - Track distance s, lateral offsets and Track.length are measured in plan view
 *   (the xz plane), also where the road climbs or is banked.
 * - With the rotation order above, pitch > 0 is nose DOWN and roll > 0 lowers the
 *   car's right side. On the ground the sim sets pitch and roll so the car's up
 *   axis equals the surface normal.
 * - The grass plain is y = 0 and nothing is below it: every road height is >= 0.
 */

export interface Vec3 { x: number; y: number; z: number }

export interface Pose {
  x: number; y: number; z: number;
  yaw: number; pitch: number; roll: number;
}

// ───────────────────────────── input ─────────────────────────────

export interface CarInput {
  /** 0..1 */
  throttle: number;
  /** 0..1. Brakes while moving forward; reverses once nearly stopped. */
  brake: number;
  /** -1 = full left, +1 = full right. Raw and unsmoothed; the sim smooths it. */
  steer: number;
  handbrake: boolean;
}

/**
 * Player-selected car strength, as multipliers of the standard car. Chosen in
 * the menu before a race or stunt session and fixed for that session.
 *
 * src/sim/tuning.js (plain data, pure functions):
 *   STANDARD_TUNING,
 *   POWER_RANGE { min: 0.5, max: 25, step: 0.25 }, TOP_SPEED_RANGE { min: 0.5, max: 5, step: 0.25 },
 *   GRIP_RANGE { min: 0.5, max: 25 }, TUNING_RANGE (old name for TOP_SPEED_RANGE),
 *   STANDARD_TOP_SPEED_MS, STANDARD_TOP_SPEED_KMH,
 *   normalizeTuning(t): CarTuning, isStandardTuning(t): boolean, gripOf(t): number,
 *   assistGrip(topSpeed): number           grip the assist gives: max(1, topSpeed) squared
 *   tuningFromSettings(settings): CarTuning  power, topSpeed and grip from the menu's settings
 *   timeToTopSpeed(power, topSpeed, mode?): number  rough seconds to 90% of top speed, for the
 *                                            menu; mode 'race' (default) or 'stunt'
 *
 * With the standard tuning both simulations must behave exactly as they did
 * before tuning existed. Records, ghosts, medals and unlocks only count for
 * the standard car; main.js enforces that, not the simulations.
 */
export interface CarTuning {
  /** Acceleration: drive force and engine power. Time to reach a given speed scales roughly with 1 / power. */
  power: number;
  /** Top speed on level tarmac: standard top speed times this. */
  topSpeed: number;
  /**
   * Tyre grip: multiplies sideways grip and braking force on every surface.
   * 1 = standard; a missing value means 1. With grip = topSpeed squared a car
   * takes the same corner at its higher top speed without sliding and stops
   * from top speed in about the standard car's distance. A high grip must
   * never by itself roll the car over or make it twitchy: steering response
   * stays smooth and the car stays on its wheels in a flat corner.
   * normalizeTuning leaves the field out when it is 1; read it with gripOf(t).
   */
  grip?: number;
}

/** src/input.js — export function createInput(): Input */
export interface Input {
  /** Current state of the driving keys. W/Up, S/Down, A/Left, D/Right, Space. */
  read(): CarInput;
  /** 'pause' fires on Escape or P, 'restart' on R, 'confirm' on Enter. */
  on(action: 'pause' | 'restart' | 'confirm', cb: () => void): void;
  /**
   * Fly-camera controls, for explore mode and the free camera in replays.
   * Movement keys are read as held state; look deltas (mouse while captured,
   * plus the arrow keys) accumulate between calls and are cleared by the call.
   */
  readFly(): FlyInput;
  /**
   * Turn mouse look on or off. While on, a click on `target` captures the
   * pointer (Pointer Lock) and mouse movement feeds readFly(); the browser's
   * own Escape releases it. Turning it off releases the pointer.
   */
  setMouseLook(enabled: boolean, target?: HTMLElement): void;
  /** Every key press (no auto-repeat), by KeyboardEvent.code, for mode-specific shortcuts that main.js interprets. */
  onKey(cb: (code: string) => void): void;
  /** True while this module holds the pointer lock for mouse look. */
  readonly mouseCaptured: boolean;
}

export interface FlyInput {
  /** -1..1. W forward, S back, along the view direction. */
  forward: number;
  /** -1..1. D right, A left. */
  strafe: number;
  /** -1..1. Space or E up, C or Q down, along the world's vertical. */
  lift: number;
  /** Look change since the last read, radians. yaw > 0 turns left; pitch > 0 looks up. */
  yaw: number;
  pitch: number;
  /** Shift held: move much faster. */
  fast: boolean;
}

/** Where a free camera is and where it looks. yaw as for a Pose (0 looks along +Z); pitch > 0 looks up. */
export interface FlyPose { x: number; y: number; z: number; yaw: number; pitch: number }

// ───────────────────────────── track ─────────────────────────────

/** Built in: 'tarmac', 'grass', 'dirt', 'sand', 'ice'. Any key of SURFACES is valid. */
export type SurfaceId = string;

/**
 * src/sim/surfaces.js
 *   export const SURFACES: Record<SurfaceId, SurfaceDef>
 *   export function surfaceOf(id: SurfaceId): SurfaceDef      falls back to tarmac for an unknown id
 * Plain data, shared by the sim (physics), the view (colour, shake) and the audio (rumble).
 * All multipliers are relative to tarmac = 1.
 */
export interface SurfaceDef {
  id: SurfaceId;
  /** Label for the HUD, e.g. "Ice". */
  name: string;
  /** Sideways tyre grip. */
  grip: number;
  /** How much drive force reaches the ground. */
  traction: number;
  /** Braking force. */
  braking: number;
  /** Multiplier on aerodynamic-style drag; models soft ground that soaks up speed. */
  dragMul: number;
  /** Constant deceleration while rolling, m/s². */
  rollingDecel: number;
  /** 0..1. How readily the car slides and how slowly a slide recovers. 0 = tarmac, 1 = ice. */
  looseness: number;
  /** 0..1. Bumpiness, for visual shake and rumble sound. No effect on physics. */
  roughness: number;
  /** Road colour, 0xRRGGBB. */
  color: number;
}

/** Track data file. src/sim/tracks/index.js — export const TRACKS: TrackDef[] */
export interface TrackDef {
  id: string;
  name: string;
  /** Bump when geometry changes; old records are then ignored. */
  version: number;
  laps: number;
  /** Default full road width, metres. */
  width: number;
  /**
   * Closed loop of control points, in driving order.
   * y: road centre height in metres, >= 0, default 0; interpolated smoothly.
   * bank: cross slope in radians, default 0; interpolated smoothly. bank > 0
   *   lowers the RIGHT edge and raises the left (banked for a right-hand
   *   corner); bank < 0 is banked for a left-hand corner.
   * width is reserved for a later iteration.
   */
  points: Array<{ x: number; z: number; y?: number; width?: number; bank?: number }>;
  /** Intermediate checkpoints as fractions of lap length, ascending, each in (0, 1). */
  checkpoints: number[];
  /** Distance behind the start line where the car sits on the grid. Default 8. */
  startOffset?: number;
  /**
   * Road surface by stretch, as fractions of lap length covering [from, to).
   * to < from wraps past the start line. Road not listed is 'tarmac'. A later
   * entry overrides an earlier one. Off the road is always 'grass'.
   */
  surfaces?: Array<{ from: number; to: number; surface: SurfaceId }>;
  /**
   * Jump ramps: wedges that sit on the road across its full width. `at` is the
   * lip as a fraction of lap length; the wedge rises in a straight line from
   * the road at (lip - length metres) to `height` metres above the road at the
   * lip, then ends in a vertical drop.
   */
  ramps?: Array<{ at: number; length: number; height: number }>;
  /** Horizontal metres per metre of drop for the grass banks beside raised road. Default 1.5. */
  embankmentSlope?: number;
  /** Target race times in seconds. Normally left out: createTrack then derives them from the geometry. */
  medals?: Medals;
}

export interface TrackSample {
  /** Distance along the centreline from the start line, 0 <= s < length. */
  s: number;
  /** Point on the centreline. */
  pos: Vec3;
  /** Unit vector in the driving direction. */
  tangent: Vec3;
  /** Unit vector to the right of the driving direction. */
  right: Vec3;
  /** Half of the road width at this point. */
  halfWidth: number;
  /** Road surface at this point. */
  surface: SurfaceId;
  /** Rise per plan-view metre along the track (dy/ds) at the centreline, ramps excluded. */
  slope: number;
  /** Cross slope in radians, sign as in TrackDef.points. */
  bank: number;
  /** Plan-view curvature, 1/m. Positive = the road turns left. */
  curvature: number;
}

/** A jump ramp resolved to track distances. Wraps past the start line when sStart > sLip. */
export interface Ramp {
  sStart: number;
  sLip: number;
  /** Height above the road at the lip. */
  height: number;
}

export interface Checkpoint extends TrackSample {
  /** Position in Track.checkpoints. */
  index: number;
  /** True only for the last entry, the start/finish line (s = 0). */
  isFinish: boolean;
}

export interface SurfaceQuery {
  /** Nearest centreline distance, 0 <= s < length. */
  s: number;
  /** Signed distance from the centreline; positive is right of the driving direction. */
  lateral: number;
  /**
   * Ground height under the point: the banked road (plus any ramp) when
   * onTrack; beside the road, the grass bank that falls from the road edge to
   * y = 0 at embankmentSlope; 0 beyond that.
   */
  height: number;
  /** Unit ground normal. */
  normal: Vec3;
  /** True when |lateral| <= halfWidth at s. */
  onTrack: boolean;
  /** The road's surface at s when onTrack, otherwise 'grass'. */
  surface: SurfaceId;
}

/** src/sim/track.js — export function createTrack(def: TrackDef): Track */
export interface Track {
  def: TrackDef;
  id: string;
  name: string;
  version: number;
  laps: number;
  /** Lap length along the centreline, metres. */
  length: number;
  /** Centreline resampled at about 1 m spacing, ascending s. The loop closes from the last sample back to the first; the first is not repeated. */
  samples: TrackSample[];
  /** Checkpoints of one lap in driving order: the intermediates, then the finish line last. */
  checkpoints: Checkpoint[];
  /** Grid slot: on the centreline, startOffset metres before the line, facing along the track. */
  start: Pose;
  /** Jump ramps, in driving order. Empty when the track has none. */
  ramps: Ramp[];
  embankmentSlope: number;
  /** Highest road centre height on the track. 0 for a flat track. */
  maxHeight: number;
  /** Target times for the whole race (all laps, standing start). */
  medals: Medals;
  /** Interpolated centreline sample; s wraps modulo length. */
  sampleAt(s: number): TrackSample;
  /**
   * World position of the ground at track coordinates (s, lateral): the banked
   * road inside the edges, the grass bank outside them, y = 0 beyond the bank.
   * Ramps are NOT included (the view draws them as separate wedges from
   * `ramps`). x and z are the plan-view point; y is the height. This is the
   * same surface query() reports, minus ramps.
   */
  surfaceAt(s: number, lateral: number): Vec3;
  /**
   * Surface under world point (x, z). With hintS (the previous result's s) the
   * search is local, so it stays cheap and unambiguous where the track passes
   * close to itself. Falls back to a global search when the local result is far
   * from the road.
   */
  query(x: number, z: number, hintS?: number): SurfaceQuery;
}

// ────────────────────────────── car ──────────────────────────────

/**
 * src/sim/car.js
 *   export const CAR                       tunable parameters
 *   export function createCar(track, tuning?): CarState   placed on track.start, at rest
 *   export function resetCar(car, track, tuning?): void   keeps the car's tuning when none is given
 *   export function stepCar(car, input, track, dt): void   mutates car
 */
export interface CarState {
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  pitch: number;
  roll: number;
  yawRate: number;
  /** Front wheel angle after smoothing, radians. Positive = steering left. */
  steerAngle: number;
  /** Signed speed along the car's forward axis, m/s. */
  speed: number;
  grounded: boolean;
  onTrack: boolean;
  /** Track progress of the car, from Track.query, 0 <= s < length. */
  s: number;
  lateral: number;
  /** 0..1, how far the tyres are past their grip limit. For effects and sound. */
  slip: number;
  /** Surface under the car, from Track.query. */
  surface: SurfaceId;
  /** Throttle and brake actually applied this tick, 0..1. For sound and effects. */
  throttle: number;
  brake: number;
  /** Seconds since the car left the ground; 0 while grounded. */
  airTime: number;
  /** Car strength for this attempt. Standard unless the session was created with opts.tuning. */
  tuning: CarTuning;
}

// ─────────────────────────── records, ghost ───────────────────────────

export interface RaceRecord {
  trackId: string;
  trackVersion: number;
  /** SIM_VERSION from src/sim/constants.js when the run was driven. */
  simVersion: number;
  /** Race time, seconds. */
  totalTime: number;
  /** Race time at each checkpoint crossing in race order. Length = laps * checkpoints.length. The last equals totalTime. */
  splits: number[];
  lapTimes: number[];
  sampleHz: number;
  /** Flat array, GHOST_STRIDE numbers per sample: x, y, z, yaw, pitch, roll, progress. Sample i is at race time i / sampleHz. */
  samples: number[];
  /** ISO date string. */
  date: string;
}

/**
 * src/storage.js — export function createRecordStore(storage = globalThis.localStorage): RecordStore
 * Keeps the single best record per track. A record whose trackVersion differs from the one asked for,
 * or whose simVersion differs from SIM_VERSION, is treated as absent.
 */
export interface RecordStore {
  load(trackId: string, trackVersion: number): RaceRecord | null;
  save(record: RaceRecord): void;
  clear(trackId: string): void;
  bestTime(trackId: string, trackVersion: number): number | null;
}

// ───────────────────────────── medals ─────────────────────────────

export type Medal = 'gold' | 'silver' | 'bronze';

/** Race times in seconds to beat for each medal; gold < silver < bronze. */
export interface Medals { gold: number; silver: number; bronze: number }

/**
 * src/sim/medals.js
 *   export function medalFor(time: number, medals: Medals): Medal | null
 *   export function betterMedal(a: Medal | null, b: Medal | null): Medal | null
 *   export function nextMedal(time: number, medals: Medals): { medal: Medal; time: number } | null
 *       the next medal up from this time and its target; null once gold is earned
 */

/**
 * src/storage.js — export function createProgressStore(storage = globalThis.localStorage): ProgressStore
 * Best medal earned per track. Kept apart from records so it survives track
 * and sim version changes. Never throws.
 */
export interface ProgressStore {
  getMedal(trackId: string): Medal | null;
  /** Keeps the better of the stored and the given medal; returns the result. */
  awardMedal(trackId: string, medal: Medal | null): Medal | null;
  clear(): void;
}

// ───────────────────────────── session ─────────────────────────────

/** 'ready' occurs only when the session was created with waitForReady: the car waits on the grid until start() is called. */
export type Phase = 'ready' | 'countdown' | 'racing' | 'finished';

export interface RaceResult {
  totalTime: number;
  splits: number[];
  lapTimes: number[];
  /** The record this run was raced against. */
  previousBest: RaceRecord | null;
  /** True when there was no previous best or this run beat it. */
  isNewBest: boolean;
  /** This run as a record. The caller saves it when isNewBest. */
  record: RaceRecord;
}

export type SessionEvent =
  | { type: 'countdown'; n: number }                 // 3, 2, 1
  | { type: 'go' }
  | {
      type: 'checkpoint';
      /** Index in Track.checkpoints. */
      index: number;
      /** 1-based lap this crossing belongs to. */
      lap: number;
      /** Index into RaceRecord.splits. */
      splitIndex: number;
      /** Race time of the crossing, interpolated within the tick. */
      time: number;
      /** time minus the best record's split; null with no best. */
      delta: number | null;
      isFinish: boolean;
      /** Set when isFinish: the time of the lap just completed. */
      lapTime?: number;
    }
  | {
      type: 'land';
      /** Downward speed into the ground at touchdown, m/s. */
      impact: number;
      /** How long the car was in the air, seconds. Only flights of 0.15 s or more are reported. */
      airTime: number;
    }
  | { type: 'finish'; result: RaceResult };

/**
 * src/sim/session.js —
 *   export function createSession(track: Track, best: RaceRecord | null,
 *       opts?: { waitForReady?: boolean; tuning?: CarTuning }): Session
 *
 * opts.tuning is the car strength for this attempt (default: standard). It is
 * normalised with normalizeTuning and exposed as car.tuning.
 *
 * With waitForReady the session begins in phase 'ready': step() holds the car on
 * the grid and nothing is timed or recorded until start() is called, which
 * begins the countdown and queues the first 'countdown' event. Without it the
 * session begins in 'countdown' as before.
 *
 * One race attempt: countdown, standing start, track.laps laps, finish. Owns the
 * car, the timing, the ghost recorder and the ghost player. Does no storage.
 * The clock starts at GO. Checkpoints count only when crossed in order.
 */
export interface Session {
  track: Track;
  car: CarState;
  phase: Phase;
  /** Seconds until GO. Positive only during the countdown. */
  countdown: number;
  /** Race time. 0 during the countdown; the exact total once finished. */
  time: number;
  /** 1-based current lap, clamped to totalLaps. */
  lap: number;
  totalLaps: number;
  /** Metres driven along the track since the start line, cumulative over laps. Negative on the grid. */
  progress: number;
  /** The checkpoint the car must cross next. */
  nextCheckpoint: Checkpoint;
  /** Driving against the track direction for more than a moment. */
  wrongWay: boolean;
  /** The car is past the next checkpoint without having crossed it and must go back. */
  missedCheckpoint: boolean;
  /** Race time minus the best run's time at the same progress. Negative = ahead. null with no best. */
  liveDelta: number | null;
  best: RaceRecord | null;
  result: RaceResult | null;
  /** Advance one fixed tick of DT. Input is ignored before GO and after the finish. */
  step(input: CarInput): void;
  /** Leave 'ready' and begin the countdown. Does nothing in any other phase. */
  start(): void;
  /** Best run's pose at the current race time. null with no best. Holds the final pose after the ghost finishes. */
  ghostPose(): Pose | null;
  /** Events since the last call, oldest first. */
  drainEvents(): SessionEvent[];
}

// ────────────────────────────── view ──────────────────────────────

export interface ViewFrame {
  car: Pose;
  ghost: Pose | null;
  /** Car forward speed, m/s. */
  speed: number;
  steerAngle: number;
  slip: number;
  /** Surface under the car. */
  surface: SurfaceId;
  /** False while the car is in the air. */
  grounded: boolean;
  /** Height of the ground directly under the car (equals car.y when grounded). For the shadow. */
  groundY: number;
  /**
   * Direction (a yaw) the chase camera should sit behind. Race mode leaves it
   * out and the camera follows car.yaw. Stunt mode supplies it so the camera
   * stays steady while the car rolls or tumbles.
   */
  cameraYaw?: number;
  /** Stunt mode: StuntCarState.cameraBoom. The camera pulls in to this fraction of its usual distance so blocks do not hide the car. Default 1. */
  cameraBoom?: number;
  /** Stunt mode: StuntCarState.groundNormal, to lay the shadow on sloping surfaces. Default (0, 1, 0). */
  groundNormal?: Vec3;
  /** Index in Track.checkpoints of the gate to highlight. */
  nextCheckpointIndex: number;
  phase: Phase;
  /** Seconds since the previous rendered frame. */
  dt: number;
}

/** src/render/view.js — export function createView(canvas: HTMLCanvasElement): View */
export interface View {
  /** Build road, gates and scenery for a track, replacing any previous track or stunt world. */
  setTrack(track: Track): void;
  /** Build the blocks of a stunt world, replacing any previous track or stunt world. */
  setWorld(world: StuntWorld): void;
  /** Snap the chase camera behind the car, with no easing. Call at race start. */
  resetCamera(car: Pose): void;
  /** Place car, ghost and camera for this frame. */
  update(frame: ViewFrame): void;
  render(): void;
  resize(width: number, height: number): void;
  /**
   * 'chase' (default): the camera follows the car as described by each
   * ViewFrame. 'fly': a free camera that ignores the car and is moved only by
   * setFlyPose and updateFly; update(frame) still places the car, ghost,
   * shadow and markers.
   */
  setCameraMode(mode: 'chase' | 'fly'): void;
  /** Place the free camera. */
  setFlyPose(pose: FlyPose): void;
  getFlyPose(): FlyPose;
  /**
   * Move the free camera for one frame. Speed is about 25 m/s, about 150 m/s
   * with `fast`. It stays at least half a metre above the plain and inside a
   * generous box around the current track or world. Pitch is limited to just
   * short of straight up and down.
   */
  updateFly(input: FlyInput, dt: number): void;
}

// ─────────────────────────────── ui ───────────────────────────────

export interface UIHandlers {
  onStart(trackId: string): void;
  /** Start a stunt world (the Stunt tab's Start button): free roam, or the timed run when `timed` is true. */
  onStartStunt(worldId: string, timed: boolean): void;
  /** Clear the best timed-run record of a stunt world. */
  onClearStuntRecord(worldId: string): void;
  /** Fly around a race track or stunt world with a free camera (the "Explore" button). */
  onExplore(kind: 'race' | 'stunt', id: string): void;
  /** Watch the built-in demo run of a race track or stunt world (the "Watch demo" button). */
  onWatchDemo(kind: 'race' | 'stunt', id: string): void;
  onResume(): void;
  onRestart(): void;
  onQuit(): void;
  onClearRecord(trackId: string): void;
  /** The player changed one or more settings in the menu or pause overlay. */
  onSettingsChange(patch: Partial<Settings>): void;
}

export interface MenuTrack {
  id: string;
  name: string;
  laps: number;
  lengthM: number;
  bestTime: number | null;
  /** Target times for this track. */
  medals: Medals;
  /** Best medal earned on this track so far. */
  medal: Medal | null;
  /** Locked tracks are shown but cannot be selected or started. */
  locked: boolean;
  /** Why it is locked, e.g. "Earn a bronze medal on Quarry Run to unlock". null when not locked. */
  lockedHint: string | null;
  /** Time of the built-in demo run, seconds; null when there is none. Shown with a "Watch demo" button. Locked tracks can still be explored and watched. */
  demoTime: number | null;
}

export interface HudState {
  speedKmh: number;
  time: number;
  lap: number;
  totalLaps: number;
  bestTime: number | null;
  liveDelta: number | null;
  phase: Phase;
  countdown: number;
  wrongWay: boolean;
  missedCheckpoint: boolean;
  /** Name of the surface under the car, e.g. "Ice"; null hides the label. */
  surface: string | null;
  /**
   * Default 'race'. In 'stunt' the HUD shows speed, the altitude and a small
   * "R  back to start" hint, and hides lap, race time, best time, live delta,
   * countdown, and the wrong-way and missed-checkpoint banners.
   */
  mode?: 'race' | 'stunt' | 'explore' | 'replay';
  /**
   * mode 'explore' (free camera, no driving): the HUD shows only the camera's
   * height (`altitude`), its speed setting if useful, and a controls hint:
   * "W A S D move · Space / C up and down · mouse or arrows look · Shift fast · Esc menu",
   * plus "Click to look around with the mouse" until `explore.mouseCaptured` is true.
   */
  explore?: { mouseCaptured: boolean };
  /**
   * mode 'replay' (watching a recorded run): the HUD shows `replay.label`,
   * the position as "0:42.1 / 1:36.4" with a thin progress bar, the playback
   * speed when it is not 1, a "Paused" mark, the car's speed read-out
   * (`speedKmh`) and height in stunt worlds (`altitude`), and a controls hint:
   * "Space pause · ← → skip 5 s · ↑ ↓ speed · F free camera · R restart · Esc menu".
   * No lap counter, race clock, best time, delta, countdown or banners.
   */
  replay?: {
    /** e.g. "Demo run · Meadow Loop". */
    label: string;
    /** Seconds from GO. */
    time: number;
    duration: number;
    /** Playback speed multiplier: 0.25, 0.5, 1, 2, 4. */
    speed: number;
    paused: boolean;
    /** True while the free camera is in use. */
    freeCamera: boolean;
  };
  /** Stunt mode: height of the car above the plain, metres. */
  altitude?: number;
  /**
   * Stunt mode only. True during a timed run: the HUD then also shows the run
   * clock (`time`), the best time (`bestTime`) and the countdown number, as in
   * race mode, but still no lap counter or live delta.
   */
  timed?: boolean;
  /**
   * Both modes. Short label for a non-standard car, e.g. "Custom car · power ×2 · speed ×3".
   * Shown small near the speed read-out; null or missing hides it.
   */
  customCar?: string | null;
}

export interface SplitFlash {
  /** For example "Lap 2 · Checkpoint 1" or "Lap 2". */
  label: string;
  time: number;
  delta: number | null;
}

export interface ResultsData {
  trackName: string;
  totalTime: number;
  previousBestTime: number | null;
  isNewBest: boolean;
  /** Medal earned by this run; null when slower than bronze. */
  medal: Medal | null;
  medals: Medals;
  /** The next medal up and its target time; null once gold is earned. */
  nextMedal: { medal: Medal; time: number } | null;
  /** Name of a track this run has just unlocked; null otherwise. */
  unlockedTrackName: string | null;
  /**
   * True when the run used a non-standard car: the time is shown but was not
   * recorded. The screen then says so in place of "NEW RECORD" and the medal
   * lines (medal and nextMedal are null, isNewBest false).
   */
  unranked?: boolean;
  /** Split rows. Empty for a stunt timed run: the table is then left out. */
  rows: Array<{ label: string; time: number; bestTime: number | null; delta: number | null }>;
}

/** src/ui/ui.js — export function createUI(root: HTMLElement, handlers: UIHandlers): UI */
export interface UI {
  readonly screen: 'menu' | 'hud' | 'pause' | 'results';
  showMenu(tracks: MenuTrack[]): void;
  /** Show the in-race HUD and hide every overlay. */
  showHud(): void;
  /** Pause overlay on top of the HUD: Resume, Restart, Quit to menu. */
  showPause(): void;
  /** Results overlay: Retry (onRestart) and Menu (onQuit). */
  showResults(data: ResultsData): void;
  /** Called every rendered frame while racing. Must be cheap. */
  updateHud(state: HudState): void;
  /** Checkpoint popup that fades out by itself. */
  flashSplit(split: SplitFlash): void;
  /** Short centre-screen message such as "GO!" that fades out by itself. */
  flashMessage(text: string): void;
  /** Activate the focused or default button of the current screen (Enter key). */
  confirm(): void;
  /** Current settings, for the controls in the menu and the pause overlay. Call at boot and after every change. */
  setSettings(settings: Settings): void;
  /**
   * Stunt worlds for the menu. Once called with a non-empty list the menu has
   * two tabs, Race and Stunt; the Stunt tab lists the worlds and its Start
   * button calls handlers.onStartStunt. May be called before showMenu.
   */
  setWorlds(worlds: MenuWorld[]): void;
  /** Full-screen "loading" overlay with this text; null hides it. Used while the physics engine loads. */
  showLoading(text: string | null): void;
}

export interface MenuWorld {
  id: string;
  name: string;
  /** One line shown on the card. */
  description: string;
  blockCount: number;
  /** The world's timed run: targets, best medal earned and best time. null when the world has no timed run. */
  timed: { medals: Medals; medal: Medal | null; bestTime: number | null } | null;
  /** Time of the built-in demo run, seconds; null when there is none. */
  demoTime: number | null;
}

// ───────────────────────────── settings ─────────────────────────────

export interface Settings {
  soundEnabled: boolean;
  /** Master volume, 0..1. */
  volume: number;
  /** Hold on the grid until the player starts the countdown. */
  waitForReady: boolean;
  /** Make every track selectable regardless of medals. */
  unlockAll: boolean;
  /** CarTuning.power chosen in the menu. Default 1. Kept within POWER_RANGE. */
  carPower: number;
  /** CarTuning.topSpeed chosen in the menu. Default 1. Kept within TOP_SPEED_RANGE. */
  carTopSpeed: number;
  /**
   * Grip assist. Default true. On: tyre grip and brakes grow with the chosen
   * top speed (assistGrip), so a fast car does not slide. Off: standard grip
   * whatever the speed, so a fast car slides. No effect on the standard car.
   */
  carGripAssist: boolean;
}

/**
 * src/settings.js — export function createSettingsStore(storage = globalThis.localStorage): SettingsStore
 * Defaults: soundEnabled true, volume 0.6, waitForReady false, unlockAll false. Never throws.
 */
export interface SettingsStore {
  get(): Settings;
  /** Merge, clamp, persist, and return the new settings. */
  set(patch: Partial<Settings>): Settings;
}

// ────────────────────────────── audio ──────────────────────────────

export interface AudioFrame {
  /** False silences the continuous sounds (menu, pause, results). */
  active: boolean;
  /** Car forward speed, m/s. */
  speed: number;
  /** 0..1 */
  throttle: number;
  /** 0..1 */
  slip: number;
  surface: SurfaceId;
  grounded: boolean;
  /**
   * CarTuning.topSpeed of the car being driven, default 1. The engine sound's
   * faked gears stretch by this factor so a faster car still climbs through
   * all its gears instead of sitting at the top of the last one.
   */
  speedScale?: number;
}

export type SoundName =
  | 'countdown'        // one beep for each of 3, 2, 1
  | 'go'               // higher, longer
  | 'checkpointAhead'  // split faster than the best, or no best yet
  | 'checkpointBehind' // split slower than the best
  | 'lap'              // crossing the line with laps to go
  | 'finish'
  | 'record'           // finished with a new best
  | 'land'             // touchdown after a jump: a short low thud
  | 'medal'            // a medal earned on the results screen
  | 'click';           // UI

/**
 * src/audio/audio.js — export function createAudio(): Audio
 * Everything is synthesised with the Web Audio API. No audio files.
 */
export interface Audio {
  /** Create or resume the AudioContext. Call from a user gesture (click or key press). Safe to call repeatedly. */
  unlock(): void;
  setEnabled(enabled: boolean): void;
  setVolume(volume: number): void;
  /** Continuous sounds (engine, skid, surface rumble). Call every rendered frame. */
  update(frame: AudioFrame): void;
  /** One-shot sound. Silent when disabled or not yet unlocked. */
  play(name: SoundName): void;
}

// ═══════════════════════════ STUNT MODE ═══════════════════════════
//
// A second mode beside race mode: a rigid-body car in a block-built world.
// It shares input, audio, UI, settings, the car model and the chase camera
// with race mode, and has its own simulation under src/stunt/ on the Rapier
// physics engine. Same units and axes as race mode. The grass plain y = 0 is
// solid ground everywhere.
//
// Module split (matters for bundle size):
//   src/stunt/worlds/index.js   export const WORLDS: StuntWorldDef[]      plain data
//   src/stunt/world.js          export function createStuntWorld(def): StuntWorld
//                               pure: no Rapier, no three.js. Used by the menu, the view and tests.
//   src/stunt/constants.js      export const STUNT_SIM_VERSION: number     plain data; bump when
//                               stunt physics changes in a way that affects run times
//   src/stunt/replay.js         export function replayRun(world: StuntWorld, run: StuntRun):
//                                 { finished: boolean; time: number | null; ticks: number }
//                               Re-drives a recorded run in a fresh session. Imports session.js,
//                               so it is on the Rapier side of the split.
//   src/stunt/session.js        export async function loadPhysics(): Promise<void>
//                               export function createStuntSession(world: StuntWorld,
//                                   opts?: { timed?: boolean; tuning?: CarTuning }): StuntSession
//                               opts.tuning is the car strength (default standard), recorded in exportRun().
//                               The only file tree that imports Rapier. main.js reaches it
//                               only through a dynamic import(), so Rapier is never loaded
//                               at startup. createStuntSession needs loadPhysics resolved.

/** 'box': a cuboid. 'ramp': a wedge. 'cylinder': axis along local y. */
export type BlockShape = 'box' | 'ramp' | 'cylinder';

export interface BlockDef {
  shape: BlockShape;
  /** Centre of the piece's bounding box, metres. */
  pos: [number, number, number];
  /**
   * Full size of the bounding box along local x, y, z, metres.
   * ramp: the sloping top face rises from the bottom edge at local -z to the
   *   top edge at local +z; the +z face is vertical; the bottom is flat.
   *   Driving in local +z climbs it.
   * cylinder: diameter size[0] (size[2] is ignored), height size[1].
   */
  size: [number, number, number];
  /** Euler angles in DEGREES about x, y, z, applied in the same YXZ order as a Pose. Default [0, 0, 0]. */
  rot?: [number, number, number];
  /**
   * Rotation as a unit quaternion [x, y, z, w], for imported or generated
   * worlds whose orientations are not convenient as Euler angles. When given
   * it is used instead of rot.
   */
  quat?: [number, number, number, number];
  /** 0xRRGGBB. Default: the world's defaultColor. */
  color?: number;
  /** Surface friction. Default is the session's choice for ordinary blocks. */
  friction?: number;
  /**
   * Makes the block a launchpad or a bouncy wall. A car that lands on it or
   * hits it square leaves at about `bounce` times its closing speed (values
   * above 1 add energy). A car must always be able to DRIVE ONTO a low bouncy
   * block from the ground, at any speed and from any side: the block's low
   * edges are climbed like a kerb, never bounced off. Driven onto, a pad is an
   * ordinary surface: the car can cross it, steer, brake, stop and park on it.
   * Only a landing bounces: a wheel touching down while the car closes on the
   * pad faster than STUNT_CAR.padLandingSpeed (4 m/s, a fall of about 0.8 m).
   * A single rebound is capped at STUNT_CAR.bounceMaxOut (42 m/s). A side
   * face bounces only where the block stands more than STUNT_CAR.kerbHeight
   * (0.7 m) above the surface the wheels are on; anything lower is a kerb.
   * Keep pads low: at most about 0.1 m where pads have gaps between them, and
   * always under the car's 0.3 m ground clearance.
   */
  bounce?: number;
  /**
   * Makes the block a launch pad: a car that drives or lands onto its top is
   * thrown with this velocity, in m/s, given in the block's LOCAL axes so it
   * turns with the block (local +y is out of the top face). The car's own
   * velocity is replaced, not added to, so the flight is the same whatever
   * speed the car arrived at, and its spin is cleared. It fires once per
   * arrival: the car must leave the pad before it can fire again. A launch
   * pad does not also bounce. Unlike `bounce`, it acts on a car that simply
   * drives onto it.
   *
   * As implemented: only a wheel on the pad's top face fires it (sides,
   * underside and the car's body do nothing). It re-arms once no wheel has
   * been on its top for STUNT_CAR.launchRearm (0.5 s), so a pad that throws
   * the car straight up for longer than that fires again on each landing. A
   * car spawned on a pad is not launched until it drives off and back on.
   * For up to half a second after launch the car is turned to face the
   * launch's horizontal direction, upright and level, with air control
   * suspended; and an accelerator held through the launch does not pitch the
   * car until it has been released once.
   */
  launch?: [number, number, number];
  /**
   * Repeat rule, so large structures stay compact. Each entry multiplies the
   * piece: `count` copies, copy i offset by i * step (world axes). Entries
   * nest, so two entries make a grid and three a lattice.
   */
  repeat?: Array<{ count: number; step: [number, number, number] }>;
}

export interface StuntWorldDef {
  id: string;
  name: string;
  description: string;
  version: number;
  /** Where the car starts, at rest: the point on the surface under the car's centre, and its heading. */
  spawn: { x: number; y: number; z: number; yaw: number };
  defaultColor?: number;
  blocks: BlockDef[];
  /**
   * Optional timed run: get from the spawn into this oriented box as fast as
   * possible. pos is the box centre, size its full extents, rot as for blocks.
   * It is a trigger, not a solid.
   */
  finish?: {
    pos: [number, number, number];
    size: [number, number, number];
    rot?: [number, number, number];
    /** Used instead of rot when given, as for blocks. */
    quat?: [number, number, number, number];
  };
  /** Optional credit line for a layout made by someone else, e.g. "Layout by <name>, used with permission". Shown on the menu card. */
  credit?: string;
  /** Target times for the timed run, seconds. Required when finish is present. */
  medals?: Medals;
}

/** One resolved piece: repeats expanded, rotation as a quaternion. */
export interface Block {
  /** Index in StuntWorld.blocks. */
  index: number;
  shape: BlockShape;
  pos: Vec3;
  /** [x, y, z, w] */
  quat: [number, number, number, number];
  size: Vec3;
  color: number;
  /** undefined = session default. */
  friction?: number;
  bounce?: number;
  /** Launch-pad velocity in WORLD axes (BlockDef.launch turned by the block's rotation), or undefined. */
  launch?: Vec3;
}

export interface StuntWorld {
  def: StuntWorldDef;
  id: string;
  name: string;
  description: string;
  version: number;
  spawn: Pose;
  blocks: Block[];
  /** Axis-aligned bounds of all blocks. */
  bounds: { min: Vec3; max: Vec3 };
  /** The timed run's finish trigger; null when the world has no timed run. */
  finish: { pos: Vec3; quat: [number, number, number, number]; size: Vec3 } | null;
  /** Target times for the timed run; null when the world has none. */
  medals: Medals | null;
  /** StuntWorldDef.credit, or null. */
  credit: string | null;
}

/**
 * A recorded attempt: the inputs of every tick since the last (re)spawn.
 * Because the simulation is deterministic, replaying them in the same world
 * and sim version reproduces the attempt exactly.
 */
export interface StuntRun {
  worldId: string;
  worldVersion: number;
  /** STUNT_SIM_VERSION from src/stunt/constants.js. */
  simVersion: number;
  timed: boolean;
  /** Car strength the run was driven with. Missing in older runs means standard. Replays use it. */
  tuning?: CarTuning;
  /**
   * Run-length encoded inputs, five numbers per entry:
   * count, throttle, brake, steer, handbrake (0 or 1). `count` consecutive
   * ticks used that input. In a timed run the countdown ticks are included.
   */
  inputs: number[];
  /** Finish time of a completed timed run, seconds; otherwise null. */
  time: number | null;
}

/** Best timed run of a world. */
export interface StuntRecord {
  worldId: string;
  worldVersion: number;
  simVersion: number;
  time: number;
  /** ISO date string. */
  date: string;
  run: StuntRun;
}

/**
 * src/storage.js — export function createStuntRecordStore(storage = globalThis.localStorage): StuntRecordStore
 * One best record per world. A record whose worldVersion or simVersion differs from the ones asked for is treated as absent. Never throws.
 */
export interface StuntRecordStore {
  load(worldId: string, worldVersion: number, simVersion: number): StuntRecord | null;
  save(record: StuntRecord): void;
  clear(worldId: string): void;
}

export interface StuntCarState {
  /** As a Pose: the point under the car's centre at ride height (it lines up with the car model's origin), and yaw, pitch, roll converted from the body's orientation. */
  pos: Vec3;
  yaw: number;
  pitch: number;
  roll: number;
  vel: Vec3;
  /** Signed speed along the car's forward axis, m/s. */
  speed: number;
  steerAngle: number;
  /** Applied this tick, 0..1. */
  throttle: number;
  brake: number;
  /** 0..1, how much the tyres are sliding. */
  slip: number;
  /** Wheels touching something, 0..4. */
  wheelsOnGround: number;
  /** True when at least one wheel touches. */
  grounded: boolean;
  /** Seconds since the last wheel left the ground; 0 while grounded. */
  airTime: number;
  /** Height of whatever is directly below the car (a block top or the plain). For the shadow. */
  groundY: number;
  /** Unit normal of that surface, from the same downward ray. (0, 1, 0) over the plain. */
  groundNormal: Vec3;
  /**
   * 0..1: how much of the standard camera boom is clear of blocks. The boom
   * runs from a point 1 m above the car to the camera's rest position, 8.5 m
   * behind the car (opposite cameraYaw) and 3.3 m above it. 1 = nothing in the
   * way; 0.4 = something blocks the line 40% of the way along. The plain does
   * not count.
   */
  cameraBoom: number;
  /** Yaw the chase camera should sit behind: the direction of travel when moving, else the car's heading; smoothed, never flips when the car rolls. */
  cameraYaw: number;
  /** The car is resting on its roof or side. */
  flipped: boolean;
}

export type StuntEvent =
  /** The body hit something hard. speed = closing speed, m/s. Only above a small threshold. */
  | { type: 'impact'; speed: number }
  /** Wheels touched down after a flight of 0.15 s or more. */
  | { type: 'land'; impact: number; airTime: number }
  /** Timed runs only: 3, 2, 1, then go, then finish with the run time. */
  | { type: 'countdown'; n: number }
  | { type: 'go' }
  | { type: 'finish'; time: number };

/** 'free' for free roam. A timed run goes 'countdown' -> 'running' -> 'finished'. */
export type StuntPhase = 'free' | 'countdown' | 'running' | 'finished';

/**
 * Free roam in one world. Fixed ticks of DT, deterministic: the same inputs
 * from the same start give the same motion.
 */
export interface StuntSession {
  world: StuntWorld;
  car: StuntCarState;
  /** True when created with opts.timed in a world that has a finish. */
  timed: boolean;
  phase: StuntPhase;
  /** Timed runs: seconds until GO, positive only during the countdown. */
  countdown: number;
  /**
   * Free roam: seconds since the last (re)spawn. Timed run: the run clock,
   * 0 during the countdown, counting from GO, and once finished the exact
   * time at which the car entered the finish box (interpolated within the tick).
   */
  time: number;
  /** Timed runs: set when the car reaches the finish box. */
  result: { time: number } | null;
  /**
   * Advance one fixed tick of DT. In a timed run the car is held at the spawn
   * during the countdown, and after the finish the input is ignored and the
   * car is braked.
   */
  step(input: CarInput): void;
  /** Put the car back on the spawn point, upright and at rest. A timed run starts over with a new countdown. */
  respawn(): void;
  /** The attempt since the last (re)spawn, as replayable inputs. */
  exportRun(): StuntRun;
  /** Events since the last call, oldest first. */
  drainEvents(): StuntEvent[];
  /** Free the physics world. The session must not be used afterwards. */
  dispose(): void;
}

// ═══════════════════════════ DEMO RUNS ═══════════════════════════
//
// One recorded complete run per race track and per stunt world, shipped with
// the game and watchable from the menu. They are produced by scripts, not by
// hand: the test autopilot on race tracks and the scripted reference runs in
// stunt worlds, both with the standard car. A recording is a list of car
// poses, so playback needs no simulation and no physics engine and looks the
// same in every browser.
//
//   tools/make-demos.mjs        regenerates every recording (a Node script, run by hand)
//   src/demos/index.js          export const DEMOS: Record<string, DemoInfo>   small, loaded at startup
//   src/demos/<id>.json         one DemoRecording per map, loaded on demand through DemoInfo.load()

export interface DemoInfo {
  /** Track id or world id. */
  id: string;
  kind: 'race' | 'stunt';
  /** Time of the run, seconds: the race time, or the stunt timed-run time. */
  totalTime: number;
  /** Track or world version, and SIM_VERSION or STUNT_SIM_VERSION, the run was made with. */
  mapVersion: number;
  simVersion: number;
  /**
   * How the run was made, when it is not the usual scripted drive in the
   * standard car: for example "tool-assisted · custom car power ×25, speed ×5,
   * grip assist". Shown with the replay's label. Absent for ordinary demos.
   */
  note?: string;
  /** Loads the recording (a dynamic import, so it is not in the startup bundle). */
  load(): Promise<DemoRecording>;
}

export interface DemoRecording {
  id: string;
  kind: 'race' | 'stunt';
  totalTime: number;
  sampleHz: number;
  /**
   * Flat array, six numbers per sample: x, y, z, yaw, pitch, roll. Sample i is
   * at i / sampleHz seconds from GO. The recording runs from GO to about two
   * seconds after the finish, so `samples.length / 6 / sampleHz` is a little
   * more than totalTime.
   */
  samples: number[];
}

/**
 * src/format.js
 *   export function formatTime(seconds): string     "1:23.456", or "23.456" under a minute
 *   export function formatDelta(seconds): string    "+0.321" / "-1.204"
 */
