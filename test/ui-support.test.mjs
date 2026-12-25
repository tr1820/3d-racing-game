import test from 'node:test';
import assert from 'node:assert/strict';
import { formatTime, formatDelta, formatClock } from '../src/format.js';
import { computeFly, KEY_LOOK_RATE, MOUSE_LOOK_SCALE, MAX_LOOK_GAP } from '../src/input.js';
import { createRecordStore, createProgressStore, createStuntRecordStore } from '../src/storage.js';
import { createSettingsStore } from '../src/settings.js';
import { positionToPower, powerToPosition, stepPower, formatTimeToTop, POS_MAX } from '../src/ui/slider-scale.js';
import { SIM_VERSION } from '../src/sim/constants.js';

function fakeStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    _m: m,
  };
}
const rec = (over = {}) => ({
  trackId: 't1', trackVersion: 1, simVersion: SIM_VERSION, totalTime: 65.5, splits: [65.5], lapTimes: [65.5],
  sampleHz: 30, samples: [0, 0, 0, 0, 0, 0, 0], date: '2026-01-01T00:00:00Z', ...over,
});

test('formatTime', () => {
  assert.equal(formatTime(83.4567), '1:23.457');
  assert.equal(formatTime(23.4), '23.400');
  assert.equal(formatTime(0), '0.000');
  assert.equal(formatTime(60), '1:00.000');
  assert.equal(formatTime(59.9994), '59.999');
  assert.equal(formatTime(59.9996), '1:00.000');
  assert.equal(formatTime(605.0), '10:05.000');
  assert.equal(formatTime(null), '--');
  assert.equal(formatTime(undefined), '--');
});

test('formatDelta', () => {
  assert.equal(formatDelta(0.3214), '+0.321');
  assert.equal(formatDelta(-1.2), '-1.200');
  assert.equal(formatDelta(0), '+0.000');
  assert.equal(formatDelta(-0.0001), '+0.000');
  assert.equal(formatDelta(12.3456), '+12.346');
  assert.equal(formatDelta(null), '--');
  assert.equal(formatDelta(undefined), '--');
});

test('store round trip, bestTime, clear', () => {
  const s = createRecordStore(fakeStorage());
  assert.equal(s.load('t1', 1), null);
  assert.equal(s.bestTime('t1', 1), null);
  s.save(rec());
  assert.deepEqual(s.load('t1', 1), rec());
  assert.equal(s.bestTime('t1', 1), 65.5);
  s.save(rec({ totalTime: 60 }));
  assert.equal(s.bestTime('t1', 1), 60);
  s.clear('t1');
  assert.equal(s.load('t1', 1), null);
});

test('store version mismatch and corrupt JSON', () => {
  const fs = fakeStorage();
  const s = createRecordStore(fs);
  s.save(rec());
  assert.equal(s.load('t1', 2), null);
  assert.equal(s.bestTime('t1', 2), null);
  fs.setItem('ghostlap.record.t1', '{not json');
  assert.equal(s.load('t1', 1), null);
  fs.setItem('ghostlap.record.t1', 'null');
  assert.equal(s.load('t1', 1), null);
});

test('store never throws on broken storage', () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    const bad = {
      getItem() { throw new Error('x'); },
      setItem() { throw new Error('full'); },
      removeItem() { throw new Error('x'); },
    };
    const s = createRecordStore(bad);
    assert.doesNotThrow(() => s.save(rec()));
    assert.equal(s.load('t1', 1), null);
    assert.doesNotThrow(() => s.clear('t1'));
    const none = createRecordStore(null);
    assert.doesNotThrow(() => none.save(rec()));
    assert.equal(none.load('t1', 1), null);
  } finally {
    console.warn = warn;
  }
});

test('store ignores records with a different or missing simVersion', () => {
  const fs = fakeStorage();
  const s = createRecordStore(fs);
  s.save(rec({ simVersion: SIM_VERSION + 1 }));
  assert.equal(s.load('t1', 1), null);
  assert.equal(s.bestTime('t1', 1), null);
  const old = rec();
  delete old.simVersion;
  s.save(old);
  assert.equal(s.load('t1', 1), null);
  assert.equal(s.bestTime('t1', 1), null);
  s.save(rec());
  assert.equal(s.load('t1', 1).simVersion, SIM_VERSION);
  assert.equal(s.bestTime('t1', 1), 65.5);
});

test('settings defaults, merge and clamp', () => {
  const s = createSettingsStore(fakeStorage());
  assert.deepEqual(s.get(), { soundEnabled: true, volume: 0.6, waitForReady: false, unlockAll: false, carPower: 1, carTopSpeed: 1, carGripAssist: true });
  assert.deepEqual(s.set({ volume: 0.3 }), { soundEnabled: true, volume: 0.3, waitForReady: false, unlockAll: false, carPower: 1, carTopSpeed: 1, carGripAssist: true });
  assert.equal(s.set({ soundEnabled: false }).volume, 0.3);
  assert.equal(s.set({ volume: 5 }).volume, 1);
  assert.equal(s.set({ volume: -2 }).volume, 0);
  assert.equal(s.set({ volume: 'abc' }).volume, 0);
  assert.equal(s.set({ volume: NaN }).volume, 0);
  assert.equal(s.set({ waitForReady: 1 }).waitForReady, true);
  const copy = s.get();
  copy.volume = 0.99;
  assert.equal(s.get().volume, 0);
});

test('settings persist and drop unknown keys', () => {
  const fs = fakeStorage();
  createSettingsStore(fs).set({ volume: 0.25, waitForReady: true, bogus: 1 });
  const again = createSettingsStore(fs).get();
  assert.deepEqual(again, { soundEnabled: true, volume: 0.25, waitForReady: true, unlockAll: false, carPower: 1, carTopSpeed: 1, carGripAssist: true });
  fs.setItem('ghostlap.settings', JSON.stringify({ volume: 2, extra: 'x', soundEnabled: false }));
  const loaded = createSettingsStore(fs).get();
  assert.deepEqual(loaded, { soundEnabled: false, volume: 1, waitForReady: false, unlockAll: false, carPower: 1, carTopSpeed: 1, carGripAssist: true });
  assert.equal('extra' in loaded, false);
});

test('settings survive corrupt JSON and broken storage', () => {
  const defaults = { soundEnabled: true, volume: 0.6, waitForReady: false, unlockAll: false, carPower: 1, carTopSpeed: 1, carGripAssist: true };
  const fs = fakeStorage();
  fs.setItem('ghostlap.settings', '{nope');
  assert.deepEqual(createSettingsStore(fs).get(), defaults);
  fs.setItem('ghostlap.settings', '42');
  assert.deepEqual(createSettingsStore(fs).get(), defaults);
  const badGet = { getItem() { throw new Error('x'); }, setItem() {} };
  assert.deepEqual(createSettingsStore(badGet).get(), defaults);
  const badSet = { getItem: () => null, setItem() { throw new Error('full'); } };
  const s = createSettingsStore(badSet);
  assert.doesNotThrow(() => s.set({ volume: 0.1 }));
  assert.equal(s.get().volume, 0.1);
  assert.deepEqual(createSettingsStore(null).get(), defaults);
});

test('settings unlockAll default, set and persistence', () => {
  const fs = fakeStorage();
  const s = createSettingsStore(fs);
  assert.equal(s.get().unlockAll, false);
  assert.equal(s.set({ unlockAll: true }).unlockAll, true);
  assert.equal(createSettingsStore(fs).get().unlockAll, true);
  assert.equal(s.set({ unlockAll: 0 }).unlockAll, false);
  assert.equal(s.set({ volume: 0.2 }).unlockAll, false);
  assert.equal(createSettingsStore(fs).get().unlockAll, false);
});

test('settings car power and top speed: defaults, clamp, snap, junk, persistence', () => {
  const fs = fakeStorage();
  const s = createSettingsStore(fs);
  assert.equal(s.get().carPower, 1);
  assert.equal(s.get().carTopSpeed, 1);
  assert.equal(s.set({ carPower: 0.1 }).carPower, 0.5);
  assert.equal(s.set({ carPower: 9 }).carPower, 9);
  assert.equal(s.set({ carPower: 25 }).carPower, 25);
  assert.equal(s.set({ carPower: 40 }).carPower, 25);
  assert.equal(s.set({ carPower: 12.3 }).carPower, 12.25);
  assert.equal(s.set({ carTopSpeed: 9 }).carTopSpeed, 5);
  assert.equal(s.set({ carTopSpeed: 1.3 }).carTopSpeed, 1.25);
  assert.equal(s.set({ carTopSpeed: '2' }).carTopSpeed, 2);
  assert.equal(s.set({ carTopSpeed: NaN }).carTopSpeed, 1);
  assert.equal(s.set({ carPower: 'fast' }).carPower, 1);
  assert.equal(s.set({ carPower: '' }).carPower, 1);
  assert.equal(s.set({ carPower: Infinity }).carPower, 1);
  const r = s.set({ carPower: 3, carTopSpeed: 2.5 });
  assert.equal(r.carPower, 3);
  assert.equal(r.carTopSpeed, 2.5);
  assert.equal(s.set({ volume: 0.2 }).carPower, 3);
  const again = createSettingsStore(fs).get();
  assert.equal(again.carPower, 3);
  assert.equal(again.carTopSpeed, 2.5);
  fs.setItem('ghostlap.settings', JSON.stringify({ carPower: 99, carTopSpeed: 'x' }));
  const bad = createSettingsStore(fs).get();
  assert.equal(bad.carPower, 25);
  assert.equal(bad.carTopSpeed, 1);
});

test('settings stored by an older version load with car defaults', () => {
  const fs = fakeStorage();
  fs.setItem('ghostlap.settings', JSON.stringify({ soundEnabled: false, volume: 0.4, waitForReady: true, unlockAll: true }));
  assert.deepEqual(createSettingsStore(fs).get(),
    { soundEnabled: false, volume: 0.4, waitForReady: true, unlockAll: true, carPower: 1, carTopSpeed: 1, carGripAssist: true });
});

test('settings carGripAssist: default, persistence, coercion, older stored object', () => {
  const fs = fakeStorage();
  const s = createSettingsStore(fs);
  assert.equal(s.get().carGripAssist, true);
  assert.equal(s.set({ carGripAssist: false }).carGripAssist, false);
  assert.equal(createSettingsStore(fs).get().carGripAssist, false);
  assert.equal(s.set({ volume: 0.2 }).carGripAssist, false);
  assert.equal(s.set({ carGripAssist: 1 }).carGripAssist, true);
  assert.equal(s.set({ carGripAssist: 0 }).carGripAssist, false);
  assert.equal(s.set({ carGripAssist: 'yes' }).carGripAssist, true);
  assert.equal(s.set({ carGripAssist: null }).carGripAssist, true); // null keeps the current value
  fs.setItem('ghostlap.settings', JSON.stringify({ soundEnabled: false, carPower: 3, carTopSpeed: 2 }));
  assert.equal(createSettingsStore(fs).get().carGripAssist, true);
});

test('acceleration slider scale', () => {
  assert.equal(positionToPower(0), 0.5);
  assert.equal(positionToPower(POS_MAX), 25);
  assert.equal(positionToPower(POS_MAX / 2), 5);
  assert.equal(powerToPosition(0.5), 0);
  assert.equal(powerToPosition(25), POS_MAX);
  assert.equal(powerToPosition(5), POS_MAX / 2);
  assert.equal(positionToPower(-50), 0.5);
  assert.equal(positionToPower(5000), 25);
  let prev = -Infinity;
  for (let p = 0; p <= POS_MAX; p++) {
    const v = positionToPower(p);
    assert.ok(v >= prev, `monotonic at ${p}`);
    assert.equal(v % 0.25, 0);
    prev = v;
  }
  let prevPos = -1;
  for (let v = 0.5; v <= 25; v += 0.25) {
    const pos = powerToPosition(v);
    assert.equal(positionToPower(pos), v, `round trip ${v}`);
    assert.ok(pos > prevPos);
    prevPos = pos;
  }
});

test('acceleration slider keyboard steps', () => {
  assert.equal(stepPower(1, 1), 1.25);
  assert.equal(stepPower(1, -1), 0.75);
  assert.equal(stepPower(4.75, 1), 5);
  assert.equal(stepPower(5, 1), 6);
  assert.equal(stepPower(5, -1), 4.75);
  assert.equal(stepPower(6, -1), 5);
  assert.equal(stepPower(25, 1), 25);
  assert.equal(stepPower(0.5, -1), 0.5);
});

test('time to top speed text', () => {
  assert.equal(formatTimeToTop(12.9), 'about 13 s');
  assert.equal(formatTimeToTop(99), 'about 99 s');
  assert.equal(formatTimeToTop(150), 'about 2.5 min');
  assert.equal(formatTimeToTop(645), 'about 11 min');
});

test('progress store round trip and clear', () => {
  const fs = fakeStorage();
  const p = createProgressStore(fs);
  assert.equal(p.getMedal('a'), null);
  assert.equal(p.awardMedal('a', 'silver'), 'silver');
  assert.equal(p.getMedal('a'), 'silver');
  assert.equal(createProgressStore(fs).getMedal('a'), 'silver');
  assert.equal(p.getMedal('b'), null);
  p.clear();
  assert.equal(p.getMedal('a'), null);
  assert.equal(createProgressStore(fs).getMedal('a'), null);
});

test('awardMedal keeps the better medal in both directions', () => {
  const p = createProgressStore(fakeStorage());
  assert.equal(p.awardMedal('a', 'bronze'), 'bronze');
  assert.equal(p.awardMedal('a', 'gold'), 'gold');
  assert.equal(p.awardMedal('a', 'silver'), 'gold');
  assert.equal(p.awardMedal('a', 'bronze'), 'gold');
  assert.equal(p.getMedal('a'), 'gold');
  assert.equal(p.awardMedal('b', 'silver'), 'silver');
  assert.equal(p.awardMedal('b', 'bronze'), 'silver');
  assert.equal(p.awardMedal('b', 'gold'), 'gold');
  assert.equal(p.getMedal('a'), 'gold');
});

test('awardMedal null is a no-op', () => {
  const fs = fakeStorage();
  const p = createProgressStore(fs);
  assert.equal(p.awardMedal('a', null), null);
  assert.equal(fs._m.size, 0);
  p.awardMedal('a', 'silver');
  assert.equal(p.awardMedal('a', null), 'silver');
  assert.equal(p.getMedal('a'), 'silver');
});

test('progress store ignores invalid values and survives corrupt or broken storage', () => {
  const fs = fakeStorage();
  fs.setItem('ghostlap.progress', JSON.stringify({ a: 'platinum', b: 3, c: 'gold', d: null }));
  const p = createProgressStore(fs);
  assert.equal(p.getMedal('a'), null);
  assert.equal(p.getMedal('b'), null);
  assert.equal(p.getMedal('c'), 'gold');
  assert.equal(p.awardMedal('a', 'bronze'), 'bronze');
  assert.equal(p.getMedal('c'), 'gold');
  for (const raw of ['{nope', 'null', '42', '[1]', '"x"']) {
    fs.setItem('ghostlap.progress', raw);
    assert.equal(p.getMedal('a'), null);
    assert.equal(p.awardMedal('a', 'silver'), 'silver');
  }
  const warn = console.warn;
  console.warn = () => {};
  try {
    const bad = {
      getItem() { throw new Error('x'); },
      setItem() { throw new Error('full'); },
      removeItem() { throw new Error('x'); },
    };
    const b = createProgressStore(bad);
    assert.equal(b.getMedal('a'), null);
    assert.doesNotThrow(() => b.awardMedal('a', 'gold'));
    assert.doesNotThrow(() => b.clear());
    const none = createProgressStore(null);
    assert.equal(none.awardMedal('a', 'gold'), 'gold');
    assert.equal(none.getMedal('a'), null);
    assert.doesNotThrow(() => none.clear());
  } finally {
    console.warn = warn;
  }
});

const srec = (over = {}) => ({
  worldId: 'w1', worldVersion: 2, simVersion: 7, time: 31.25, date: '2026-01-01T00:00:00Z',
  run: { worldId: 'w1', worldVersion: 2, simVersion: 7, timed: true, inputs: [10, 1, 0, 0, 0], time: 31.25 }, ...over,
});

test('stunt record store round trip and clear', () => {
  const s = createStuntRecordStore(fakeStorage());
  assert.equal(s.load('w1', 2, 7), null);
  s.save(srec());
  assert.deepEqual(s.load('w1', 2, 7), srec());
  assert.equal(s.load('w2', 2, 7), null);
  s.save(srec({ time: 30 }));
  assert.equal(s.load('w1', 2, 7).time, 30);
  s.clear('w1');
  assert.equal(s.load('w1', 2, 7), null);
});

test('stunt record store version mismatches, corrupt and wrong-shaped values', () => {
  const fs = fakeStorage();
  const s = createStuntRecordStore(fs);
  s.save(srec());
  assert.equal(s.load('w1', 3, 7), null);
  assert.equal(s.load('w1', 2, 8), null);
  for (const raw of ['{nope', 'null', '42', '[1]', '"x"', '{}', JSON.stringify({ ...srec(), time: 'fast' }),
    JSON.stringify({ ...srec(), run: null }), JSON.stringify({ ...srec(), run: { inputs: 'x' } })]) {
    fs.setItem('ghostlap.stunt.w1', raw);
    assert.equal(s.load('w1', 2, 7), null, raw);
  }
});

test('stunt record store never throws on broken storage', () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    const bad = {
      getItem() { throw new Error('x'); },
      setItem() { throw new Error('full'); },
      removeItem() { throw new Error('x'); },
    };
    const s = createStuntRecordStore(bad);
    assert.doesNotThrow(() => s.save(srec()));
    assert.equal(s.load('w1', 2, 7), null);
    assert.doesNotThrow(() => s.clear('w1'));
    const none = createStuntRecordStore(null);
    assert.doesNotThrow(() => none.save(srec()));
    assert.equal(none.load('w1', 2, 7), null);
    assert.doesNotThrow(() => none.clear('w1'));
  } finally {
    console.warn = warn;
  }
});

test('stunt record store leaves race record keys alone', () => {
  const fs = fakeStorage();
  const race = createRecordStore(fs);
  const stunt = createStuntRecordStore(fs);
  race.save(rec({ trackId: 'w1' }));
  stunt.save(srec());
  assert.equal(race.bestTime('w1', 1), 65.5);
  assert.equal(stunt.load('w1', 2, 7).time, 31.25);
  stunt.clear('w1');
  assert.equal(race.bestTime('w1', 1), 65.5);
  race.clear('w1');
  stunt.save(srec());
  assert.equal(stunt.load('w1', 2, 7).time, 31.25);
  assert.deepEqual([...fs._m.keys()], ['ghostlap.stunt.w1']);
});

test('formatClock', () => {
  assert.equal(formatClock(42.13), '0:42.1');
  assert.equal(formatClock(96.4), '1:36.4');
  assert.equal(formatClock(0), '0:00.0');
  assert.equal(formatClock(5), '0:05.0');
  assert.equal(formatClock(59.96), '1:00.0');
  assert.equal(formatClock(59.94), '0:59.9');
  assert.equal(formatClock(754.5), '12:34.5');
  assert.equal(formatClock(-3), '0:00.0');
  assert.equal(formatClock(null), '--');
  assert.equal(formatClock(undefined), '--');
  assert.equal(formatClock(NaN), '--');
  assert.equal(formatClock(Infinity), '--');
});

const fly = (codes, dt = 0, dx = 0, dy = 0) => computeFly(new Set(codes), dt, dx, dy);

test('fly input: keys map to axes', () => {
  const idle = fly([]);
  assert.deepEqual(idle, { forward: 0, strafe: 0, lift: 0, yaw: 0, pitch: 0, fast: false });
  assert.equal(fly(['KeyW']).forward, 1);
  assert.equal(fly(['KeyS']).forward, -1);
  assert.equal(fly(['KeyD']).strafe, 1);
  assert.equal(fly(['KeyA']).strafe, -1);
  assert.equal(fly(['Space']).lift, 1);
  assert.equal(fly(['KeyE']).lift, 1);
  assert.equal(fly(['KeyC']).lift, -1);
  assert.equal(fly(['KeyQ']).lift, -1);
  assert.equal(fly(['Space', 'KeyE']).lift, 1);
  assert.equal(fly(['KeyC', 'KeyQ']).lift, -1);
});

test('fly input: opposite keys cancel, shift sets fast', () => {
  assert.equal(fly(['KeyW', 'KeyS']).forward, 0);
  assert.equal(fly(['KeyA', 'KeyD']).strafe, 0);
  assert.equal(fly(['Space', 'KeyC']).lift, 0);
  assert.equal(fly(['KeyE', 'KeyQ']).lift, 0);
  assert.equal(fly(['ShiftLeft']).fast, true);
  assert.equal(fly(['ShiftRight']).fast, true);
  assert.equal(fly(['KeyW']).fast, false);
});

test('fly input: arrow keys look in proportion to elapsed time, with the gap clamp', () => {
  const dt = 0.05;
  assert.ok(Math.abs(fly(['ArrowLeft'], dt).yaw - KEY_LOOK_RATE * dt) < 1e-12);
  assert.ok(Math.abs(fly(['ArrowRight'], dt).yaw + KEY_LOOK_RATE * dt) < 1e-12);
  assert.ok(Math.abs(fly(['ArrowUp'], dt).pitch - KEY_LOOK_RATE * dt) < 1e-12);
  assert.ok(Math.abs(fly(['ArrowDown'], dt).pitch + KEY_LOOK_RATE * dt) < 1e-12);
  assert.ok(Math.abs(fly(['ArrowLeft'], 0.025).yaw * 2 - fly(['ArrowLeft'], 0.05).yaw) < 1e-12);
  assert.equal(fly(['ArrowLeft', 'ArrowRight'], dt).yaw, 0);
  assert.equal(fly(['ArrowUp', 'ArrowDown'], dt).pitch, 0);
  assert.equal(fly(['ArrowLeft'], 0).yaw, 0);
  assert.equal(fly(['ArrowLeft'], 5).yaw, KEY_LOOK_RATE * MAX_LOOK_GAP);
  assert.equal(fly(['ArrowUp'], -1).pitch, 0);
  assert.equal(fly(['ArrowUp'], NaN).pitch, 0);
  assert.equal(fly([], dt).yaw, 0);
});

test('fly input: mouse deltas have the right signs and scale', () => {
  assert.ok(Math.abs(fly([], 0, 100, 0).yaw + 100 * MOUSE_LOOK_SCALE) < 1e-12);
  assert.ok(fly([], 0, 10, 0).yaw < 0); // right turns right
  assert.ok(fly([], 0, -10, 0).yaw > 0);
  assert.ok(fly([], 0, 0, -10).pitch > 0); // up looks up
  assert.ok(fly([], 0, 0, 10).pitch < 0);
  assert.equal(MOUSE_LOOK_SCALE, 0.0022);
  const both = fly(['ArrowLeft'], 0.05, 10, 0);
  assert.ok(Math.abs(both.yaw - (KEY_LOOK_RATE * 0.05 - 10 * MOUSE_LOOK_SCALE)) < 1e-12);
});

test('createInput readFly clears look deltas, onKey skips repeats', async () => {
  const handlers = {};
  const doc = {
    pointerLockElement: null,
    addEventListener(t, f) { handlers['doc' + t] = f; },
    removeEventListener(t) { delete handlers['doc' + t]; },
    exitPointerLock() { this.pointerLockElement = null; },
  };
  const target = {
    addEventListener(t, f) { handlers['target' + t] = f; },
    removeEventListener(t) { delete handlers['target' + t]; },
    requestPointerLock() { doc.pointerLockElement = target; },
  };
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  globalThis.window = { addEventListener(t, f) { handlers['win' + t] = f; } };
  globalThis.document = doc;
  try {
    const { createInput } = await import('../src/input.js');
    const input = createInput();
    const keys = [];
    const pauses = [];
    input.onKey((c) => keys.push(c));
    input.on('pause', () => pauses.push(1));
    const ev = (code, repeat = false) => ({ code, repeat, preventDefault() {} });
    handlers.winkeydown(ev('KeyP'));
    handlers.winkeydown(ev('KeyP', true));
    handlers.winkeydown(ev('KeyW'));
    assert.deepEqual(keys, ['KeyP', 'KeyW']);
    assert.equal(pauses.length, 1);
    assert.equal(input.readFly().forward, 1);
    handlers.winblur();
    assert.equal(input.readFly().forward, 0);

    assert.equal(input.mouseCaptured, false);
    input.setMouseLook(true, target);
    handlers.docmousemove({ movementX: 50, movementY: 0 });
    assert.equal(input.readFly().yaw, 0); // not captured yet: ignored
    handlers.targetclick();
    assert.equal(input.mouseCaptured, true);
    handlers.docmousemove({ movementX: 50, movementY: -20 });
    const first = input.readFly();
    assert.ok(Math.abs(first.yaw + 50 * MOUSE_LOOK_SCALE) < 1e-12);
    assert.ok(Math.abs(first.pitch - 20 * MOUSE_LOOK_SCALE) < 1e-12);
    const second = input.readFly();
    assert.equal(second.yaw, 0);
    assert.equal(second.pitch, 0);
    input.setMouseLook(false);
    assert.equal(input.mouseCaptured, false);
    assert.equal(doc.pointerLockElement, null);
    assert.equal(handlers.docmousemove, undefined);
    assert.equal(handlers.targetclick, undefined);
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
  }
});
