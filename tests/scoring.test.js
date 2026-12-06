import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreFor, formatDistance, resultMessage } from '../js/scoring.js';

test('scoreFor follows 5000*exp(-km/7.2), full within 50m', () => {
  assert.equal(scoreFor(0), 5000);
  assert.equal(scoreFor(0.05), 5000);
  assert.equal(scoreFor(1), 4352);
  assert.equal(scoreFor(5), 2497);
  assert.equal(scoreFor(10), 1247);
});

test('formatDistance', () => {
  assert.equal(formatDistance(0.85), '850m');
  assert.equal(formatDistance(1.234), '1.2km');
});

test('resultMessage thresholds', () => {
  assert.equal(resultMessage(20000), '川内村マスター！');
  assert.equal(resultMessage(19999), 'なかなかの川内村通');
  assert.equal(resultMessage(12000), 'なかなかの川内村通');
  assert.equal(resultMessage(5000), 'もう少し！また挑戦してね');
  assert.equal(resultMessage(4999), 'また川内村に遊びに来てね');
});
