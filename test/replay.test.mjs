import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createReplay, samplePose, segmentVelocity, recordingDuration, wrapAngle,
  REPLAY_SPEEDS, REPLAY_SKIP, CAMERA_TRAVEL_SPEED,
} from '../src/replay.js';

const near = (a, b, eps = 1e-9, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} ${a} vs ${b}`);

/** A recording from a list of [x, y, z, yaw, pitch, roll]. */
function rec(poses, sampleHz = 10, kind = 'race') {
  return { id: 'test', kind, totalTime: (poses.length - 1) / sampleHz, sampleHz, samples: poses.flat() };
}

/** Straight line along a heading at a constant speed, n samples. */
function straight(n, speed, heading = 0, sampleHz = 10, kind = 'stunt') {
  const poses = [];
  for (let i = 0; i < n; i++) {
    const d = (speed * i) / sampleHz;
    poses.push([Math.sin(heading) * d, 1, Math.cos(heading) * d, heading, 0, 0]);
  }
  return rec(poses, sampleHz, kind);
}

test('replay: duration runs from the first sample to the last', () => {
  assert.equal(recordingDuration(rec([[0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0]], 10)), 0.2);
  assert.equal(recordingDuration(rec([[0, 0, 0, 0, 0, 0]], 10)), 0);
});

test('replay: interpolation hits the samples exactly and blends between them', () => {
  const r = rec([[0, 0, 0, 0, 0, 0], [10, 2, -4, 1, 0.2, -0.2], [20, 4, -8, 2, 0.4, -0.4]], 10);
  const p0 = samplePose(r, 0);
  assert.deepEqual(p0, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 });
  const p1 = samplePose(r, 0.1);
  near(p1.x, 10); near(p1.y, 2); near(p1.z, -4); near(p1.yaw, 1); near(p1.pitch, 0.2); near(p1.roll, -0.2);
  const mid = samplePose(r, 0.025);
  near(mid.x, 2.5); near(mid.y, 0.5); near(mid.z, -1); near(mid.yaw, 0.25); near(mid.pitch, 0.05); near(mid.roll, -0.05);
  const last = samplePose(r, 0.2);
  near(last.x, 20); near(last.yaw, 2);
});

test('replay: angles blend the short way across +/- pi', () => {
  const a = Math.PI - 0.1, b = -Math.PI + 0.1;
  const r = rec([[0, 0, 0, a, a, b], [0, 0, 0, b, b, a]], 10);
  const mid = samplePose(r, 0.05);
  near(Math.abs(mid.yaw), Math.PI, 1e-9, 'yaw through pi, not through 0');
  near(Math.abs(mid.pitch), Math.PI, 1e-9);
  near(Math.abs(mid.roll), Math.PI, 1e-9);
  const q = samplePose(r, 0.025);
  near(q.yaw, Math.PI - 0.05, 1e-9);
  const q3 = samplePose(r, 0.075);
  near(q3.yaw, -Math.PI + 0.05, 1e-9);
});

test('replay: positions outside the recording clamp to its ends', () => {
  const r = rec([[1, 2, 3, 0.5, 0, 0], [5, 6, 7, 0.7, 0, 0]], 10);
  assert.equal(samplePose(r, -3).x, 1);
  assert.equal(samplePose(r, 99).x, 5);
  assert.equal(samplePose(r, NaN).x, 1);
  const rp = createReplay(r);
  rp.skip(-10);
  assert.equal(rp.time, 0);
  rp.skip(10);
  assert.equal(rp.time, rp.duration);
});

test('replay: advance moves by frame time times speed', () => {
  const rp = createReplay(straight(301, 10)); // 30 s
  assert.equal(rp.time, 0);
  assert.equal(rp.speed, 1);
  assert.equal(rp.paused, false);
  rp.advance(0.5);
  near(rp.time, 0.5);
  rp.stepSpeed(1);
  assert.equal(rp.speed, 2);
  rp.advance(0.5);
  near(rp.time, 1.5);
  near(rp.pose.z, 15, 1e-9);
});

test('replay: skip moves 5 s and clamps', () => {
  const rp = createReplay(straight(301, 10));
  rp.advance(2);
  rp.skip(REPLAY_SKIP);
  near(rp.time, 7);
  rp.skip(-REPLAY_SKIP);
  near(rp.time, 2);
  rp.skip(-REPLAY_SKIP);
  assert.equal(rp.time, 0);
  assert.equal(rp.paused, false, 'skipping back does not pause');
  rp.advance(28);
  rp.skip(REPLAY_SKIP);
  assert.equal(rp.time, 30);
  assert.equal(rp.paused, true, 'skipping onto the end pauses');
  assert.equal(rp.ended, true);
});

test('replay: speed steps through 0.25 .. 4 and holds at the limits', () => {
  const rp = createReplay(straight(11, 10));
  assert.deepEqual(REPLAY_SPEEDS, [0.25, 0.5, 1, 2, 4]);
  const up = [];
  for (let i = 0; i < 4; i++) { rp.stepSpeed(1); up.push(rp.speed); }
  assert.deepEqual(up, [2, 4, 4, 4]);
  const down = [];
  for (let i = 0; i < 6; i++) { rp.stepSpeed(-1); down.push(rp.speed); }
  assert.deepEqual(down, [2, 1, 0.5, 0.25, 0.25, 0.25]);
});

test('replay: pause holds the position, resume continues', () => {
  const rp = createReplay(straight(301, 10));
  rp.advance(1);
  rp.togglePause();
  assert.equal(rp.paused, true);
  rp.advance(5);
  near(rp.time, 1);
  rp.togglePause();
  assert.equal(rp.paused, false);
  rp.advance(1);
  near(rp.time, 2);
});

test('replay: stops at the end paused; resume and restart start over from 0', () => {
  const rp = createReplay(straight(31, 10)); // 3 s
  rp.advance(2);
  rp.advance(2);
  assert.equal(rp.time, 3);
  assert.equal(rp.paused, true);
  assert.equal(rp.ended, true);
  near(rp.pose.z, 30);
  rp.advance(1);
  assert.equal(rp.time, 3, 'stays at the end');
  rp.togglePause();
  assert.equal(rp.time, 0, 'resume at the end restarts');
  assert.equal(rp.paused, false);
  rp.advance(1);
  near(rp.time, 1);
  rp.togglePause();
  rp.stepSpeed(1);
  rp.restart();
  assert.equal(rp.time, 0);
  assert.equal(rp.paused, false, 'restart plays');
  assert.equal(rp.speed, 2, 'restart keeps the speed');
  // From the end, skipping back leaves it paused at the new position.
  rp.skip(10);
  rp.skip(-REPLAY_SKIP);
  assert.equal(rp.time, 0);
  assert.equal(rp.paused, true);
  assert.equal(rp.ended, false);
});

test('replay: derived speed on a straight constant-speed run', () => {
  const r = straight(301, 25, 0.7);
  near(segmentVelocity(r, 3.33).speed, 25, 1e-9);
  const rp = createReplay(r);
  near(rp.speedMs, 25, 1e-9);
  for (let i = 0; i < 120; i++) rp.advance(1 / 60);
  near(rp.speedMs, 25, 1e-9);
  rp.skip(REPLAY_SKIP);
  near(rp.speedMs, 25, 1e-9);
});

test('replay: derived speed is smoothed, not stepped', () => {
  // Parked for 2 s, then 20 m/s.
  const poses = [];
  for (let i = 0; i <= 20; i++) poses.push([0, 0, 0, 0, 0, 0]);
  for (let i = 1; i <= 40; i++) poses.push([0, 0, 2 * i, 0, 0, 0]);
  const rp = createReplay(rec(poses, 10));
  assert.equal(rp.speedMs, 0);
  rp.advance(2.05);
  assert.ok(rp.speedMs > 0 && rp.speedMs < 20, `eases toward the new speed (${rp.speedMs})`);
  for (let i = 0; i < 60; i++) rp.advance(1 / 60);
  near(rp.speedMs, 20, 1e-3);
});

test('replay: camera yaw follows the travel direction and holds when slow', () => {
  // Driving along +X (heading pi/2) with the car body facing 0, then parked.
  const poses = [];
  for (let i = 0; i <= 30; i++) poses.push([i, 0, 0, 0, 0, 0]); // 10 m/s along +X
  for (let i = 0; i <= 30; i++) poses.push([30, 0, 0, 0, 0, 0]); // stopped
  const rp = createReplay(rec(poses, 10, 'stunt'));
  near(rp.cameraYaw, Math.PI / 2, 1e-9, 'starts behind the travel direction');
  for (let i = 0; i < 150; i++) rp.advance(1 / 60);
  near(rp.cameraYaw, Math.PI / 2, 1e-9);
  rp.advance(1 / 60);
  // Now parked: holds the last travel direction rather than the body yaw.
  for (let i = 0; i < 120; i++) rp.advance(1 / 60);
  assert.ok(rp.speedMs < CAMERA_TRAVEL_SPEED);
  near(rp.cameraYaw, Math.PI / 2, 1e-9, 'holds when slow');
});

test('replay: camera yaw eases to a new direction without snapping', () => {
  // 10 m/s along +Z, then a sharp turn to -X.
  const poses = [];
  for (let i = 0; i <= 20; i++) poses.push([0, 0, i, 0, 0, 0]);
  for (let i = 1; i <= 40; i++) poses.push([-i, 0, 20, 0, 0, 0]);
  const rp = createReplay(rec(poses, 10, 'stunt'));
  near(rp.cameraYaw, 0, 1e-9);
  let prev = rp.cameraYaw;
  let maxStep = 0;
  for (let i = 0; i < 300; i++) {
    rp.advance(1 / 60);
    maxStep = Math.max(maxStep, Math.abs(wrapAngle(rp.cameraYaw - prev)));
    prev = rp.cameraYaw;
  }
  near(rp.cameraYaw, -Math.PI / 2, 1e-3, 'ends up behind the new direction');
  assert.ok(maxStep <= 4 / 60 + 1e-9, `never turns faster than 4 rad/s (${maxStep})`);
});

test('replay: rejects a recording with no samples', () => {
  assert.throws(() => createReplay({ id: 'x', kind: 'race', totalTime: 0, sampleHz: 10, samples: [] }));
  assert.throws(() => createReplay(null));
  assert.throws(() => createReplay({ samples: [0, 0, 0, 0, 0, 0], sampleHz: 0 }));
});
