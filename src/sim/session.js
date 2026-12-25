// One race attempt: optional ready wait, countdown, standing start, track.laps laps, finish.
// Owns the car, timing, ghost recorder and ghost player. No storage, no DOM.

import { DT, TICK_HZ, COUNTDOWN_SECONDS, GHOST_SAMPLE_TICKS, GHOST_SAMPLE_HZ, SIM_VERSION } from './constants.js';
import { createCar, stepCar, takeLanding } from './car.js';
import { createGhostRecorder, createGhostPlayer } from './ghost.js';
import { normalizeTuning } from './tuning.js';

/**
 * A change in car.s larger than this in one tick is a re-anchor, not driving.
 * Metres. A tuned car faster than JUMP_THRESHOLD / (2 DT) = 300 m/s (for
 * example falling off a jump at full speed) gets twice its travel per tick.
 */
const JUMP_THRESHOLD = 5;
/** Speed against the track direction that counts as going the wrong way, m/s. */
const WRONG_WAY_SPEED = 1;
/** Seconds of going the wrong way before wrongWay is raised. */
const WRONG_WAY_DELAY = 1;
/** Shortest flight, in seconds, reported with a 'land' event. */
const LAND_MIN_AIR = 0.15;
/** Ticks of countdown. */
const COUNTDOWN_TICKS = Math.round(COUNTDOWN_SECONDS * TICK_HZ);

const IDLE = { throttle: 0, brake: 0, steer: 0, handbrake: false };

export function createSession(track, best, opts = {}) {
  const waitForReady = !!(opts && opts.waitForReady);
  const car = createCar(track, normalizeTuning(opts && opts.tuning));
  const L = track.length;
  const cps = track.checkpoints;
  const C = cps.length;
  const laps = track.laps;
  const totalSplits = laps * C;
  const startOffset = track.def.startOffset ?? 8;

  const player = best ? createGhostPlayer(best, laps * L) : null;
  const recorder = createGhostRecorder();
  const events = [];

  let countdownTicks = 0;
  let raceTicks = 0;
  let splitIdx = 0; // index into splits of the next checkpoint to cross
  let lastLapEnd = 0;
  let wrongTimer = 0;
  let lastS = car.s;
  const splits = [];
  const lapTimes = [];

  const targetOf = (k) => {
    const lap = Math.floor(k / C);
    const cp = cps[k % C];
    return cp.isFinish ? (lap + 1) * L : lap * L + cp.s;
  };

  const session = {
    track,
    car,
    phase: waitForReady ? 'ready' : 'countdown',
    countdown: waitForReady ? 0 : COUNTDOWN_SECONDS,
    time: 0,
    lap: 1,
    totalLaps: laps,
    progress: -startOffset,
    nextCheckpoint: cps[0],
    wrongWay: false,
    missedCheckpoint: false,
    liveDelta: best ? 0 : null,
    best: best || null,
    result: null,
    step,
    start,
    ghostPose,
    drainEvents,
  };

  if (!waitForReady) events.push({ type: 'countdown', n: COUNTDOWN_SECONDS });

  /** Leave 'ready' and begin the countdown. Does nothing in any other phase. */
  function start() {
    if (session.phase !== 'ready') return;
    session.phase = 'countdown';
    session.countdown = COUNTDOWN_SECONDS;
    events.push({ type: 'countdown', n: COUNTDOWN_SECONDS });
  }

  function recordSample() {
    const p = car.pos;
    recorder.push({ x: p.x, y: p.y, z: p.z, yaw: car.yaw, pitch: car.pitch, roll: car.roll }, session.progress);
  }

  function finish(totalTime) {
    // Close the ghost with one sample at the first sample time at or after the
    // finish, extrapolated from this tick, so the replay reaches the line.
    if (raceTicks % GHOST_SAMPLE_TICKS !== 0) {
      const ahead = (GHOST_SAMPLE_TICKS - (raceTicks % GHOST_SAMPLE_TICKS)) * DT;
      const p = car.pos;
      const v = car.vel;
      recorder.push(
        { x: p.x + v.x * ahead, y: p.y, z: p.z + v.z * ahead, yaw: car.yaw + car.yawRate * ahead, pitch: car.pitch, roll: car.roll },
        session.progress + Math.max(0, car.speed) * ahead,
      );
    } else {
      recordSample();
    }
    session.phase = 'finished';
    session.time = totalTime;
    const record = {
      trackId: track.id,
      trackVersion: track.version,
      simVersion: SIM_VERSION,
      totalTime,
      splits: splits.slice(),
      lapTimes: lapTimes.slice(),
      sampleHz: GHOST_SAMPLE_HZ,
      samples: recorder.samples.slice(),
      date: new Date().toISOString(),
    };
    const isNewBest = !best || totalTime < best.totalTime;
    session.result = {
      totalTime,
      splits: record.splits.slice(),
      lapTimes: record.lapTimes.slice(),
      previousBest: best || null,
      isNewBest,
      record,
    };
    if (best) session.liveDelta = totalTime - best.totalTime;
    session.wrongWay = false;
    session.missedCheckpoint = false;
    events.push({ type: 'finish', result: session.result });
  }

  function stepCountdown() {
    countdownTicks++;
    const remaining = COUNTDOWN_TICKS - countdownTicks;
    session.countdown = remaining / TICK_HZ;
    if (remaining > 0) {
      if (remaining % TICK_HZ === 0) events.push({ type: 'countdown', n: remaining / TICK_HZ });
      return;
    }
    session.countdown = 0;
    session.phase = 'racing';
    events.push({ type: 'go' });
    recordSample(); // sample 0 at race time 0
  }

  /** Queue a 'land' event when the car touched down after a real flight. */
  function noteLanding() {
    const l = takeLanding(car);
    if (l && l.airTime >= LAND_MIN_AIR - 1e-9) events.push({ type: 'land', impact: l.impact, airTime: l.airTime });
  }

  function stepRacing(input) {
    stepCar(car, input, track, DT);
    raceTicks++;
    noteLanding();

    // Progress: wrapped change of s.
    let ds = car.s - lastS;
    if (ds > L / 2) ds -= L;
    else if (ds < -L / 2) ds += L;
    lastS = car.s;
    const prev = session.progress;
    const now = prev + ds;
    session.progress = now;
    const travel = Math.hypot(car.vel.x, car.vel.y, car.vel.z) * DT;
    const jumped = Math.abs(ds) > Math.max(JUMP_THRESHOLD, 2 * travel || 0);

    // Checkpoints, in order, only when crossed by driving forward.
    while (!jumped && splitIdx < totalSplits) {
      const target = targetOf(splitIdx);
      if (!(prev < target && now >= target)) break;
      const f = (target - prev) / (now - prev);
      const time = (raceTicks - 1 + f) * DT;
      const cp = cps[splitIdx % C];
      const lapNo = Math.floor(splitIdx / C) + 1;
      splits.push(time);
      const ev = {
        type: 'checkpoint',
        index: cp.index,
        lap: lapNo,
        splitIndex: splitIdx,
        time,
        delta: best && best.splits[splitIdx] !== undefined ? time - best.splits[splitIdx] : null,
        isFinish: cp.isFinish,
      };
      if (cp.isFinish) {
        ev.lapTime = time - lastLapEnd;
        lapTimes.push(ev.lapTime);
        lastLapEnd = time;
      }
      events.push(ev);
      splitIdx++;
      if (splitIdx >= totalSplits) {
        finish(time);
        return;
      }
    }

    session.time = raceTicks * DT;
    session.nextCheckpoint = cps[splitIdx % C];
    session.lap = Math.min(laps, Math.floor(splitIdx / C) + 1);
    session.missedCheckpoint = now >= targetOf(splitIdx);

    // Wrong way: moving against the track direction for a while.
    const tan = track.sampleAt(car.s).tangent;
    const along = car.vel.x * tan.x + car.vel.z * tan.z;
    wrongTimer = along < -WRONG_WAY_SPEED ? wrongTimer + DT : 0;
    session.wrongWay = wrongTimer > WRONG_WAY_DELAY;

    if (player) session.liveDelta = session.time - player.timeAtProgress(now);

    if (raceTicks % GHOST_SAMPLE_TICKS === 0) recordSample();
  }

  function stepFinished() {
    const brake = car.speed > 0.3 ? 1 : 0;
    stepCar(car, { ...IDLE, brake }, track, DT);
    noteLanding();
    // The automatic stop is not the player's input: report nothing applied.
    car.throttle = 0;
    car.brake = 0;
    lastS = car.s;
  }

  function step(input) {
    if (session.phase === 'ready') return; // held on the grid, untimed, nothing recorded
    if (session.phase === 'countdown') stepCountdown();
    else if (session.phase === 'racing') stepRacing(input || IDLE);
    else stepFinished();
  }

  function ghostPose() {
    if (!player) return null;
    return player.poseAt(session.time);
  }

  function drainEvents() {
    return events.splice(0, events.length);
  }

  return session;
}
