/**
 * Web Audio synthesis for Ghost Lap. No audio files. See Audio in src/contracts.d.ts.
 * Pure logic lives in ./params.js.
 */
import { targetsForFrame, createTargets } from './params.js';

// One-shot sound definitions. Notes: [startOffset s, frequency Hz, duration s].
const SOUNDS = {
  countdown: { type: 'square', gain: 0.22, notes: [[0, 660, 0.14]] },
  go: { type: 'square', gain: 0.22, notes: [[0, 1320, 0.42]] },
  checkpointAhead: { type: 'triangle', gain: 0.3, notes: [[0, 988, 0.1], [0.09, 1480, 0.22]] },
  checkpointBehind: { type: 'sine', gain: 0.3, notes: [[0, 440, 0.12], [0.1, 330, 0.26]] },
  lap: { type: 'triangle', gain: 0.3, notes: [[0, 523, 0.1], [0.09, 659, 0.1], [0.18, 784, 0.24]] },
  finish: {
    type: 'square', gain: 0.18,
    notes: [[0, 523, 0.12], [0.12, 659, 0.12], [0.24, 784, 0.12], [0.36, 659, 0.1], [0.46, 1047, 0.5]],
  },
  record: {
    type: 'triangle', gain: 0.28,
    notes: [[0, 523, 0.11], [0.11, 659, 0.11], [0.22, 784, 0.11], [0.33, 1047, 0.11], [0.44, 784, 0.1], [0.54, 1047, 0.12], [0.66, 1319, 0.8]],
  },
  // Bright ascending arpeggio (G5 C6 E6 G6) with a quiet sine shimmer an octave up.
  medal: {
    type: 'triangle', gain: 0.24,
    notes: [
      [0, 784, 0.09], [0.08, 1047, 0.09], [0.16, 1319, 0.09], [0.24, 1568, 0.5],
      [0.16, 2637, 0.12, 0.35, 'sine'], [0.24, 3136, 0.5, 0.3, 'sine'], [0.3, 3136, 0.4, 0.2, 'sine'],
    ],
  },
  click: { type: 'sine', gain: 0.12, notes: [[0, 1800, 0.03]] },
};

// Touchdown thud: a downward sine sweep plus a short low-passed noise burst (~0.18 s).
const LAND = { dur: 0.18, f0: 110, f1: 45, gain: 0.5, noiseGain: 0.35, noiseCutoff: 300 };

const TC = 0.04; // parameter smoothing time constant, s
const FADE_TC = 0.05; // master/active fade: ~0.2 s to silence

export function createAudio() {
  let ctx = null;
  let enabled = true;
  let volume = 1;
  let gear = 0;
  const engineState = { gear: 0, engineSpeed: 0.18 };
  const targets = createTargets();
  let n = null; // nodes

  function build() {
    const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctor) return false;
    ctx = new Ctor();
    n = {};
    n.master = ctx.createGain();
    n.master.gain.value = 0;
    n.comp = ctx.createDynamicsCompressor();
    n.comp.threshold && (n.comp.threshold.value = -14);
    n.comp.ratio && (n.comp.ratio.value = 6);
    n.master.connect(n.comp);
    n.comp.connect(ctx.destination);

    // Engine: saw + detuned square + sub saw -> lowpass -> gain.
    n.engGain = ctx.createGain();
    n.engGain.gain.value = 0;
    n.engFilter = ctx.createBiquadFilter();
    n.engFilter.type = 'lowpass';
    n.engFilter.frequency.value = 400;
    n.engFilter.Q.value = 2;
    n.engFilter.connect(n.engGain);
    n.engGain.connect(n.master);
    n.oscs = [];
    const specs = [['sawtooth', 1, 0, 0.5], ['square', 1, 9, 0.25], ['sawtooth', 0.5, -5, 0.5]];
    for (let i = 0; i < specs.length; i++) {
      const o = ctx.createOscillator();
      o.type = specs[i][0];
      o.detune.value = specs[i][2];
      o.frequency.value = 32;
      const g = ctx.createGain();
      g.gain.value = specs[i][3];
      o.connect(g);
      g.connect(n.engFilter);
      o.start();
      n.oscs.push({ osc: o, ratio: specs[i][1] });
    }

    // Shared noise buffer.
    const len = Math.max(1, Math.floor(ctx.sampleRate * 2));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    n.skidSrc = ctx.createBufferSource();
    n.skidSrc.buffer = buf;
    n.skidSrc.loop = true;
    n.skidFilter = ctx.createBiquadFilter();
    n.skidFilter.type = 'bandpass';
    n.skidFilter.frequency.value = 1500;
    n.skidGain = ctx.createGain();
    n.skidGain.gain.value = 0;
    n.skidSrc.connect(n.skidFilter);
    n.skidFilter.connect(n.skidGain);
    n.skidGain.connect(n.master);
    n.skidSrc.start(0, 0.3);

    n.rumbleSrc = ctx.createBufferSource();
    n.rumbleSrc.buffer = buf;
    n.rumbleSrc.loop = true;
    n.rumbleFilter = ctx.createBiquadFilter();
    n.rumbleFilter.type = 'lowpass';
    n.rumbleFilter.frequency.value = 150;
    n.rumbleGain = ctx.createGain();
    n.rumbleGain.gain.value = 0;
    n.rumbleSrc.connect(n.rumbleFilter);
    n.rumbleFilter.connect(n.rumbleGain);
    n.rumbleGain.connect(n.master);
    n.rumbleSrc.start(0, 1.1);
    n.noiseBuf = buf;
    return true;
  }

  function applyMaster() {
    if (!ctx) return;
    n.master.gain.setTargetAtTime(enabled ? volume : 0, ctx.currentTime, enabled ? 0.03 : 0.04);
  }

  function safe(fn) {
    try { fn(); } catch (e) { /* audio must never break the game */ }
  }

  return {
    unlock() {
      safe(() => {
        if (!ctx) {
          if (!build()) { ctx = null; n = null; return; }
          applyMaster();
        }
        if (ctx.state === 'suspended' && ctx.resume) {
          const p = ctx.resume();
          if (p && p.catch) p.catch(() => {});
        }
      });
    },

    setEnabled(e) {
      enabled = !!e;
      safe(applyMaster);
    },

    setVolume(v) {
      volume = Math.min(1, Math.max(0, Number(v) || 0));
      safe(applyMaster);
    },

    update(frame) {
      if (!ctx || !enabled || !frame) return;
      safe(() => {
        const t = ctx.currentTime;
        targetsForFrame(frame, gear, engineState, targets);
        gear = engineState.gear;
        const tc = frame.active ? TC : FADE_TC;
        for (let i = 0; i < n.oscs.length; i++) {
          n.oscs[i].osc.frequency.setTargetAtTime(targets.engineFreq * n.oscs[i].ratio, t, 0.03);
        }
        n.engFilter.frequency.setTargetAtTime(targets.engineCutoff, t, tc);
        n.engGain.gain.setTargetAtTime(targets.engineGain, t, tc);
        n.skidGain.gain.setTargetAtTime(targets.skidGain, t, frame.active ? 0.03 : FADE_TC);
        n.skidFilter.frequency.setTargetAtTime(targets.skidFreq, t, 0.06);
        n.skidFilter.Q.setTargetAtTime(targets.skidQ, t, 0.06);
        n.rumbleGain.gain.setTargetAtTime(targets.rumbleGain, t, frame.active ? 0.12 : FADE_TC);
        n.rumbleFilter.frequency.setTargetAtTime(targets.rumbleCutoff, t, 0.1);
      });
    },

    play(name) {
      if (!ctx || !enabled) return;
      if (name === 'land') {
        safe(() => {
          const start = ctx.currentTime + 0.005;
          const end = start + LAND.dur;
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(LAND.f0, start);
          osc.frequency.exponentialRampToValueAtTime(LAND.f1, end);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, start);
          g.gain.exponentialRampToValueAtTime(LAND.gain, start + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0001, end);
          osc.connect(g);
          g.connect(n.master);
          osc.start(start);
          osc.stop(end + 0.03);
          const src = ctx.createBufferSource();
          src.buffer = n.noiseBuf;
          const f = ctx.createBiquadFilter();
          f.type = 'lowpass';
          f.frequency.value = LAND.noiseCutoff;
          const ng = ctx.createGain();
          ng.gain.setValueAtTime(0.0001, start);
          ng.gain.exponentialRampToValueAtTime(LAND.noiseGain, start + 0.006);
          ng.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
          src.connect(f);
          f.connect(ng);
          ng.connect(n.master);
          src.start(start, 0.5);
          src.stop(end + 0.03);
          osc.onended = () => { safe(() => { osc.disconnect(); g.disconnect(); }); };
          src.onended = () => { safe(() => { src.disconnect(); f.disconnect(); ng.disconnect(); }); };
        });
        return;
      }
      const def = SOUNDS[name];
      if (!def || !Object.prototype.hasOwnProperty.call(SOUNDS, name)) return;
      safe(() => {
        const t0 = ctx.currentTime + 0.005;
        for (let i = 0; i < def.notes.length; i++) {
          const [off, freq, dur, gainMul = 1, type = def.type] = def.notes[i];
          const start = t0 + off;
          const end = start + dur;
          const osc = ctx.createOscillator();
          osc.type = type;
          osc.frequency.value = freq;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, start);
          g.gain.exponentialRampToValueAtTime(def.gain * gainMul, start + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, end);
          osc.connect(g);
          g.connect(n.master);
          osc.start(start);
          osc.stop(end + 0.03);
          osc.onended = () => { safe(() => { osc.disconnect(); g.disconnect(); }); };
        }
      });
    },
  };
}
