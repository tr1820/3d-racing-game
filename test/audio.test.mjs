import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../src/audio/audio.js';
import {
  engineFromSpeed, gearFor, computeTargets, targetsForFrame, speedScaleOf, createTargets, UPSHIFT_SPEEDS, SKID_THRESHOLD,
} from '../src/audio/params.js';

const NAMES = ['countdown', 'go', 'checkpointAhead', 'checkpointBehind', 'lap', 'finish', 'record', 'land', 'medal', 'click'];
const frame = (o = {}) => ({ active: true, speed: 30, throttle: 1, slip: 0, surface: 'tarmac', grounded: true, ...o });

test('engine speed rises within a gear, drops at upshift, stays in range', () => {
  let gear = 0;
  let prev = engineFromSpeed(0, gear);
  assert.ok(prev.engineSpeed > 0 && prev.engineSpeed < 0.3);
  gear = prev.gear;
  let upshifts = 0;
  for (let v = 0.1; v <= 60; v += 0.1) {
    const r = engineFromSpeed(v, gear);
    assert.ok(r.engineSpeed >= 0 && r.engineSpeed <= 1, `range at ${v}`);
    if (r.gear === gear) assert.ok(r.engineSpeed >= prev.engineSpeed - 1e-9, `rise at ${v}`);
    else if (r.gear > gear) {
      upshifts++;
      assert.ok(r.engineSpeed < prev.engineSpeed - 0.1, `drop at ${v}`);
    }
    gear = r.gear;
    prev = r;
  }
  assert.equal(upshifts, 4);
  assert.equal(gear, 4);
});

test('gear does not hunt when speed wobbles around a shift point', () => {
  for (const shift of UPSHIFT_SPEEDS) {
    for (const start of [shift - 3, shift + 3]) {
      let g = gearFor(start, 0);
      let changes = 0;
      for (let i = 0; i < 100; i++) {
        const v = shift + (i % 2 ? 0.5 : -0.5);
        const ng = gearFor(v, g);
        if (ng !== g) changes++;
        g = ng;
      }
      assert.ok(changes <= 1, `shift ${shift} from ${start}: ${changes} changes`);
    }
  }
});

test('parameter mapping: throttle, inactive, skid, rumble', () => {
  const es = 0.6;
  const lo = computeTargets(frame({ throttle: 0 }), es);
  const hi = computeTargets(frame({ throttle: 1 }), es);
  assert.ok(hi.engineGain > lo.engineGain);
  assert.ok(hi.engineCutoff > lo.engineCutoff);
  assert.ok(lo.engineGain > 0);

  const off = computeTargets(frame({ active: false, slip: 1, surface: 'dirt' }), es);
  assert.equal(off.engineGain, 0);
  assert.equal(off.skidGain, 0);
  assert.equal(off.rumbleGain, 0);

  assert.equal(computeTargets(frame({ slip: SKID_THRESHOLD * 0.5 }), es).skidGain, 0);
  const s1 = computeTargets(frame({ slip: 0.4 }), es).skidGain;
  const s2 = computeTargets(frame({ slip: 0.9 }), es).skidGain;
  assert.ok(s1 > 0 && s2 > s1);
  const ice = computeTargets(frame({ slip: 0.9, surface: 'ice' }), es).skidGain;
  assert.ok(ice < s2);

  assert.equal(computeTargets(frame({ surface: 'tarmac' }), es).rumbleGain, 0);
  assert.ok(computeTargets(frame({ surface: 'dirt' }), es).rumbleGain > 0);
  assert.equal(computeTargets(frame({ surface: 'dirt', speed: 0 }), es).rumbleGain, 0);

  const grounded = computeTargets(frame(), es);
  const air = computeTargets(frame({ grounded: false }), es);
  assert.ok(air.engineFreq > grounded.engineFreq);
});

test('speedScale stretches the gears; scale 1 and missing are identical; odd values act as 1', () => {
  const st = () => ({ gear: 0, engineSpeed: 0 });
  const a = engineFromSpeed(90, 0, st(), 3);
  const b = engineFromSpeed(30, 0, st(), 1);
  assert.equal(a.gear, b.gear);
  assert.ok(Math.abs(a.engineSpeed - b.engineSpeed) < 1e-9);
  // five times the speed range still reaches fifth gear
  assert.equal(engineFromSpeed(250, 0, st(), 5).gear, 4);
  assert.equal(engineFromSpeed(30, 0, st(), 5).gear, 0);

  const base = targetsForFrame(frame({ speed: 40 }), 0, st(), createTargets());
  const one = targetsForFrame(frame({ speed: 40, speedScale: 1 }), 0, st(), createTargets());
  assert.deepEqual(one, base);
  assert.deepEqual(base, computeTargets(frame({ speed: 40 }), engineFromSpeed(40, 0).engineSpeed));
  for (const bad of [0, -2, NaN, 'x', null, undefined]) {
    assert.equal(speedScaleOf(bad), 1);
    assert.deepEqual(targetsForFrame(frame({ speed: 40, speedScale: bad }), 0, st(), createTargets()), base);
  }
  assert.equal(speedScaleOf(100), 5);
  assert.equal(speedScaleOf(0.1), 0.5);
});

test('everything is safe without an AudioContext', () => {
  assert.equal(globalThis.AudioContext, undefined);
  const a = createAudio();
  assert.deepEqual(Object.keys(a).sort(), ['play', 'setEnabled', 'setVolume', 'unlock', 'update']);
  assert.doesNotThrow(() => {
    a.update(frame());
    a.play('click');
    a.unlock();
    a.unlock();
    a.setEnabled(false);
    a.setVolume(0.5);
    a.update(frame());
    for (const n of NAMES) a.play(n);
    a.play('nope');
  });
});

function makeFake() {
  const log = { sources: 0, ctxCount: 0, resumes: 0, calls: [] };
  const param = (v = 0) => ({
    value: v,
    setValueAtTime(x, t) { log.calls.push(['set', x, t]); },
    linearRampToValueAtTime(x, t) { log.calls.push(['lin', x, t]); },
    exponentialRampToValueAtTime(x, t) { log.calls.push(['exp', x, t]); },
    setTargetAtTime(x, t, tc) { log.calls.push(['target', x, t, tc]); },
    cancelScheduledValues() {},
  });
  const node = () => ({ connect() {}, disconnect() {} });
  class FakeCtx {
    constructor() {
      log.ctxCount++;
      this.currentTime = 0;
      this.sampleRate = 8000;
      this.state = 'suspended';
      this.destination = node();
    }
    resume() { log.resumes++; this.state = 'running'; return Promise.resolve(); }
    createGain() { return { ...node(), gain: param(1) }; }
    createBiquadFilter() { return { ...node(), type: '', frequency: param(350), Q: param(1), gain: param(0) }; }
    createDynamicsCompressor() {
      return { ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() };
    }
    createOscillator() {
      log.sources++;
      return { ...node(), type: 'sine', frequency: param(440), detune: param(0), start() {}, stop() {} };
    }
    createBuffer(ch, len) {
      const d = new Float32Array(len);
      return { getChannelData: () => d, length: len };
    }
    createBufferSource() {
      log.sources++;
      return { ...node(), buffer: null, loop: false, start() {}, stop() {} };
    }
  }
  return { FakeCtx, log };
}

test('with a fake AudioContext: unlock, update, play schedule sources', () => {
  const { FakeCtx, log } = makeFake();
  globalThis.AudioContext = FakeCtx;
  try {
    const a = createAudio();
    assert.equal(log.ctxCount, 0, 'no context before unlock');
    a.update(frame());
    a.play('click');
    assert.equal(log.ctxCount, 0);
    a.unlock();
    a.unlock();
    assert.equal(log.ctxCount, 1);
    assert.ok(log.resumes >= 1);
    a.setVolume(0.6);
    a.update(frame({ slip: 0.7, surface: 'dirt' }));
    a.update(frame({ active: false }));
    for (const name of NAMES) {
      const before = log.sources;
      assert.doesNotThrow(() => a.play(name));
      assert.ok(log.sources > before, `${name} schedules a source`);
    }
    const before = log.sources;
    a.play('bogus');
    assert.equal(log.sources, before);
    a.setEnabled(false);
    a.play('click');
    a.update(frame());
    assert.equal(log.sources, before);
  } finally {
    delete globalThis.AudioContext;
  }
});
