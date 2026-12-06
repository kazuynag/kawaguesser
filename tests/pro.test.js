import test from 'node:test';
import assert from 'node:assert/strict';
import { findProSpot } from '../js/pro.js';
import { seededRng } from './helpers.js';

const INSIDE = { lat: 37.33, lng: 140.81 };   // 川内村役場付近
const INSIDE2 = { lat: 37.30, lng: 140.75 };
const OUTSIDE = { lat: 37.45, lng: 141.0 };
const fallback = [{ name: 'A', lat: 37.33, lng: 140.81, text: 'a' }, { name: 'B', lat: 37.30, lng: 140.75, text: 'b' }];

test('returns the panorama location when inside', async () => {
  const lookup = async () => ({ pano: 'p1', ...INSIDE });
  const r = await findProSpot(lookup, [], fallback, seededRng(1));
  assert.deepEqual(r, { pano: 'p1', lat: INSIDE.lat, lng: INSIDE.lng });
});

test('rejects panoramas outside the village', async () => {
  let calls = 0;
  const lookup = async () => (++calls === 1 ? { pano: 'out', ...OUTSIDE } : { pano: 'in', ...INSIDE });
  const r = await findProSpot(lookup, [], fallback, seededRng(1));
  assert.equal(r.pano, 'in');
  assert.equal(calls, 2);
});

test('rejects panoramas within 1km of used spots', async () => {
  let calls = 0;
  const near = { lat: INSIDE.lat + 0.0045, lng: INSIDE.lng }; // 約0.5km
  const lookup = async () => (++calls === 1 ? { pano: 'near', ...near } : { pano: 'far', ...INSIDE2 });
  const r = await findProSpot(lookup, [INSIDE], fallback, seededRng(1));
  assert.equal(r.pano, 'far');
});

test('falls back to an unused beginner spot after maxTries, with a panorama', async () => {
  let calls = 0;
  const lookup = async (p) => {
    calls++;
    if (p.lat === 37.30 && p.lng === 140.75) return { pano: 'pB', lat: 37.3001, lng: 140.7501 };
    return null;
  };
  const r = await findProSpot(lookup, [{ lat: 37.33, lng: 140.81 }], fallback, seededRng(1));
  assert.equal(calls, 31);
  assert.equal(r.fallback.name, 'B');
  assert.equal(r.pano, 'pB');
  assert.equal(r.lat, 37.30);
});

test('fallback spot with a registered pano is used without lookup', async () => {
  const fb = [{ name: 'C', lat: 37.30, lng: 140.75, pano: 'pC', text: '' }];
  let calls = 0;
  const r = await findProSpot(async () => { calls++; return null; }, [], fb, seededRng(1), 3);
  assert.equal(calls, 3);
  assert.equal(r.pano, 'pC');
});

test('returns null when no fallback spot has a panorama', async () => {
  const r = await findProSpot(async () => null, [], fallback, seededRng(1), 3);
  assert.equal(r, null);
});

test('lookup errors count as misses', async () => {
  const lookup = async () => { throw new Error('net'); };
  const r = await findProSpot(lookup, [], fallback, seededRng(1), 3);
  assert.equal(r, null);
});
