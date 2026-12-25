// Stunt input quantisation and run-length encoding of recorded inputs.
// Pure: no Rapier, no three.js, no DOM. Used by session.js (recording) and
// replay.js (playback).
//
// Every input a session steps with is quantised first, and the quantised value
// is what drives the car and what is recorded. A replay feeds the recorded
// values back through the same quantisation (a no-op on them), so the car sees
// bit-identical inputs and the run reproduces exactly.
//
// StuntRun.inputs: five numbers per entry, count, throttle, brake, steer,
// handbrake (0 or 1). `count` consecutive ticks used that input.

/** Steps per unit: throttle and brake are multiples of 0.01 in 0..1, steer in -1..1. */
export const INPUT_STEPS = 100;
export const RLE_STRIDE = 5;

function q(v, lo, hi) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  const c = v < lo ? lo : v > hi ? hi : v;
  return Math.round(c * INPUT_STEPS) / INPUT_STEPS + 0; // + 0 turns -0 into 0
}

/** A CarInput (or anything like one) -> quantised { throttle, brake, steer, handbrake: 0 | 1 }. */
export function quantiseInput(input) {
  const i = input || {};
  return {
    throttle: q(i.throttle, 0, 1),
    brake: q(i.brake, 0, 1),
    steer: q(i.steer, -1, 1),
    handbrake: i.handbrake ? 1 : 0,
  };
}

/** Quantised input -> CarInput for the car controller. */
export function toCarInput(qi) {
  return { throttle: qi.throttle, brake: qi.brake, steer: qi.steer, handbrake: qi.handbrake === 1 };
}

const same = (rle, k, qi) =>
  rle[k + 1] === qi.throttle && rle[k + 2] === qi.brake && rle[k + 3] === qi.steer && rle[k + 4] === qi.handbrake;

/** Append one tick of (already quantised) input to a run-length encoded array, in place. */
export function appendInput(rle, qi) {
  const k = rle.length - RLE_STRIDE;
  if (k >= 0 && same(rle, k, qi)) rle[k]++;
  else rle.push(1, qi.throttle, qi.brake, qi.steer, qi.handbrake);
  return rle;
}

/** Inputs, one per tick -> run-length encoded numbers. Each input is quantised. */
export function encodeInputs(inputs) {
  const rle = [];
  for (const i of inputs) appendInput(rle, quantiseInput(i));
  return rle;
}

/** Throw a clear error when `rle` is not a valid run-length encoded input array. */
export function checkEncodedInputs(rle) {
  if (!Array.isArray(rle) || rle.length % RLE_STRIDE !== 0) {
    throw new Error(`Stunt run: inputs must be an array of ${RLE_STRIDE} numbers per entry`);
  }
  for (let k = 0; k < rle.length; k += RLE_STRIDE) {
    if (!Number.isInteger(rle[k]) || rle[k] < 1) throw new Error(`Stunt run: entry ${k / RLE_STRIDE} has a bad count ${rle[k]}`);
    for (let j = 1; j < RLE_STRIDE; j++) {
      if (typeof rle[k + j] !== 'number' || !Number.isFinite(rle[k + j])) {
        throw new Error(`Stunt run: entry ${k / RLE_STRIDE} has a non-numeric input`);
      }
    }
  }
}

/** Call fn(quantisedInput, tick) for every tick of a run-length encoded array. */
export function forEachInput(rle, fn) {
  checkEncodedInputs(rle);
  let tick = 0;
  for (let k = 0; k < rle.length; k += RLE_STRIDE) {
    const qi = quantiseInput({ throttle: rle[k + 1], brake: rle[k + 2], steer: rle[k + 3], handbrake: rle[k + 4] === 1 });
    for (let n = 0; n < rle[k]; n++) fn(qi, tick++);
  }
  return tick;
}

/** Run-length encoded numbers -> one CarInput per tick. */
export function decodeInputs(rle) {
  const out = [];
  forEachInput(rle, (qi) => out.push(toCarInput(qi)));
  return out;
}

/** Number of ticks a run-length encoded array covers. */
export function inputTicks(rle) {
  let n = 0;
  for (let k = 0; k < rle.length; k += RLE_STRIDE) n += rle[k];
  return n;
}
