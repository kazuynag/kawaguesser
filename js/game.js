// ゲームの進行（DOM・Google APIに依存しない）
import { distanceKm, offsetPoint } from './geo.js';
import { scoreFor } from './scoring.js';

export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pickBeginnerSpots(spots, n, rng = Math.random) {
  return shuffle(spots, rng).slice(0, n);
}

export const HINT_PENALTY = 1000;
const HINT_RADIUS_KM = 2;
const HINT_MAX_OFFSET_KM = 1.2;

export function createGame(mode, rounds = 5) {
  return { mode, rounds, index: 0, results: [], guess: null, hintUsed: false };
}

// ヒント：はじめてモードのみ、1問につき1回
export function canUseHint(game) {
  return game.mode === 'beginner' && !game.hintUsed && !isFinished(game);
}

export function useHint(game) {
  game.hintUsed = true;
}

// 正解を必ず含む半径2kmの円。中心は正解から0〜1.2kmずらす
export function hintCircle(answer, rng = Math.random) {
  const km = HINT_MAX_OFFSET_KM * Math.sqrt(rng());
  const bearing = 360 * rng();
  return { center: offsetPoint(answer, km, bearing), radiusKm: HINT_RADIUS_KM };
}

export function setGuess(game, latLng) {
  game.guess = { lat: latLng.lat, lng: latLng.lng };
}

export function canSubmit(game) {
  return game.guess !== null && !isFinished(game);
}

export function submit(game, answer, spot) {
  const km = distanceKm(game.guess, answer);
  const rawScore = scoreFor(km);
  const hint = game.hintUsed;
  const score = hint ? Math.max(0, rawScore - HINT_PENALTY) : rawScore;
  const result = { answer, guess: game.guess, km, rawScore, score, hint, spot };
  game.results.push(result);
  game.guess = null;
  game.hintUsed = false;
  return result;
}

export function next(game) {
  game.index += 1;
}

export const isLastRound = (game) => game.index === game.rounds - 1;
export const isFinished = (game) => game.index >= game.rounds;
export const totalScore = (game) => game.results.reduce((s, r) => s + r.score, 0);

// はじめてモードの出題予定：全地点をシャッフルして持ち、読み込めない地点は次で補う
export function beginnerQueue(spots, rng = Math.random) {
  return shuffle(spots, rng);
}

// queue の先頭から順に resolve し、最初に成功した結果を返す（使った地点は queue から除く）
export async function takeResolvable(queue, resolve) {
  while (queue.length) {
    const r = await resolve(queue.shift());
    if (r) return r;
  }
  return null;
}

// 問題ごとの番号。古い問題のタイマーやイベントを無視するために使う
export function roundGuard() {
  let current = 0;
  return {
    begin: () => ++current,
    isCurrent: (id) => id === current,
  };
}
