import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pickBeginnerSpots, createGame, setGuess, canSubmit, submit, next,
  isLastRound, isFinished, totalScore,
} from '../js/game.js';
import { distanceKm } from '../js/geo.js';
import { scoreFor } from '../js/scoring.js';
import { seededRng } from './helpers.js';

const mk = (n) => Array.from({ length: n }, (_, i) => ({ name: `s${i}`, lat: 37.3 + i * 0.001, lng: 140.8, text: '' }));

test('pickBeginnerSpots picks n unique spots', () => {
  const got = pickBeginnerSpots(mk(10), 5, seededRng(1));
  assert.equal(got.length, 5);
  assert.equal(new Set(got.map((s) => s.name)).size, 5);
});

test('pickBeginnerSpots returns all when fewer than n', () => {
  assert.equal(pickBeginnerSpots(mk(3), 5, seededRng(1)).length, 3);
});

test('cannot submit without a guess', () => {
  const g = createGame('beginner');
  assert.equal(canSubmit(g), false);
  setGuess(g, { lat: 37.3, lng: 140.8 });
  assert.equal(canSubmit(g), true);
});

test('submit records distance and score and clears guess', () => {
  const g = createGame('pro');
  const guess = { lat: 37.3, lng: 140.8 };
  const answer = { lat: 37.32, lng: 140.82 };
  setGuess(g, guess);
  const r = submit(g, answer);
  assert.equal(r.km, distanceKm(guess, answer));
  assert.equal(r.score, scoreFor(distanceKm(guess, answer)));
  assert.equal(g.guess, null);
  assert.equal(g.results.length, 1);
});

test('round progression and total score', () => {
  const g = createGame('beginner', 5);
  let sum = 0;
  for (let i = 0; i < 5; i++) {
    assert.equal(isLastRound(g), i === 4);
    setGuess(g, { lat: 37.3, lng: 140.8 });
    sum += submit(g, { lat: 37.3 + i * 0.01, lng: 140.8 }).score;
    next(g);
  }
  assert.equal(isFinished(g), true);
  assert.equal(totalScore(g), sum);
});

test('takeResolvable skips spots that cannot be resolved', async () => {
  const { takeResolvable } = await import('../js/game.js');
  const queue = [{ name: 'a' }, { name: 'b' }, { name: 'c' }];
  const got = await takeResolvable(queue, async (s) => (s.name === 'a' ? null : { ok: s.name }));
  assert.deepEqual(got, { ok: 'b' });
  assert.deepEqual(queue.map((s) => s.name), ['c']);
  assert.equal(await takeResolvable([], async () => ({})), null);
});

test('beginner queue holds every spot so failures can be replaced', async () => {
  const { beginnerQueue } = await import('../js/game.js');
  assert.equal(beginnerQueue(mk(9), seededRng(2)).length, 9);
});

test('roundGuard: a stale round token is not current', async () => {
  const { roundGuard } = await import('../js/game.js');
  const g = roundGuard();
  const first = g.begin();
  const second = g.begin();
  assert.equal(g.isCurrent(first), false);
  assert.equal(g.isCurrent(second), true);
});

test('hint: beginner only, once per round, costs 1000 and never below 0', async () => {
  const { canUseHint, useHint, HINT_PENALTY } = await import('../js/game.js');
  assert.equal(HINT_PENALTY, 1000);
  assert.equal(canUseHint(createGame('pro')), false);
  const g = createGame('beginner');
  assert.equal(canUseHint(g), true);
  useHint(g);
  assert.equal(canUseHint(g), false);
  setGuess(g, { lat: 37.3, lng: 140.8 });
  const r = submit(g, { lat: 37.3, lng: 140.8 });
  assert.equal(r.rawScore, 5000);
  assert.equal(r.score, 4000);
  assert.equal(r.hint, true);
  next(g);
  assert.equal(canUseHint(g), true);
  setGuess(g, { lat: 37.3, lng: 140.8 });
  useHint(g);
  const far = submit(g, { lat: 37.6, lng: 141.2 });
  assert.ok(far.rawScore < 1000);
  assert.equal(far.score, 0);
  setGuess(g, { lat: 37.3, lng: 140.8 });
  const noHint = submit(g, { lat: 37.3, lng: 140.8 });
  assert.equal(noHint.hint, false);
  assert.equal(noHint.score, noHint.rawScore);
});

test('hintCircle: 2km radius, center within 1.2km of the answer', async () => {
  const { hintCircle } = await import('../js/game.js');
  const rng = seededRng(7);
  const answer = { lat: 37.33, lng: 140.81 };
  for (let i = 0; i < 200; i++) {
    const c = hintCircle(answer, rng);
    assert.equal(c.radiusKm, 2);
    assert.ok(distanceKm(c.center, answer) <= 1.2 + 1e-6);
  }
});
