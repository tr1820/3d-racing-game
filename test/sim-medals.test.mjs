import { test } from 'node:test';
import assert from 'node:assert/strict';
import { medalFor, betterMedal, nextMedal, medalsFromEstimate, MEDAL_FACTORS } from '../src/sim/medals.js';

const M = { gold: 60, silver: 65, bronze: 72 };

test('medalFor: the best target the time beats (a tie earns it), null when slower than bronze', () => {
  assert.equal(medalFor(55, M), 'gold');
  assert.equal(medalFor(60, M), 'gold');
  assert.equal(medalFor(60.001, M), 'silver');
  assert.equal(medalFor(65, M), 'silver');
  assert.equal(medalFor(70, M), 'bronze');
  assert.equal(medalFor(72, M), 'bronze');
  assert.equal(medalFor(72.001, M), null);
  assert.equal(medalFor(NaN, M), null);
  assert.equal(medalFor(Infinity, M), null);
  assert.equal(medalFor(50, null), null);
});

test('betterMedal ranks gold > silver > bronze > null', () => {
  assert.equal(betterMedal(null, null), null);
  assert.equal(betterMedal('bronze', null), 'bronze');
  assert.equal(betterMedal(null, 'silver'), 'silver');
  assert.equal(betterMedal('gold', 'silver'), 'gold');
  assert.equal(betterMedal('bronze', 'silver'), 'silver');
  assert.equal(betterMedal('gold', 'gold'), 'gold');
});

test('nextMedal: the next medal up and its target; null once gold is earned', () => {
  assert.deepEqual(nextMedal(80, M), { medal: 'bronze', time: 72 });
  assert.deepEqual(nextMedal(70, M), { medal: 'silver', time: 65 });
  assert.deepEqual(nextMedal(62, M), { medal: 'gold', time: 60 });
  assert.equal(nextMedal(59, M), null);
});

test('medalsFromEstimate: the factors, rounded to 0.1 s, strictly ascending', () => {
  const m = medalsFromEstimate(90);
  assert.equal(m.gold, Math.round(90 * MEDAL_FACTORS.gold * 10) / 10);
  assert.equal(m.silver, Math.round(90 * MEDAL_FACTORS.silver * 10) / 10);
  assert.equal(m.bronze, Math.round(90 * MEDAL_FACTORS.bronze * 10) / 10);
  for (const est of [1, 5, 33.3, 120]) {
    const r = medalsFromEstimate(est);
    assert.ok(r.gold < r.silver && r.silver < r.bronze, JSON.stringify(r));
    for (const v of Object.values(r)) assert.equal(Math.round(v * 10) / 10, v);
  }
});
