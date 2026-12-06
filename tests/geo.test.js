import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceKm, pointInPolygon, randomPointInPolygon } from '../js/geo.js';
import { BOUNDARY, BOUNDS } from '../js/boundary.js';
import { seededRng } from './helpers.js';

test('distanceKm', () => {
  assert.equal(distanceKm({ lat: 37, lng: 140 }, { lat: 37, lng: 140 }), 0);
  const d = distanceKm({ lat: 37, lng: 140 }, { lat: 37, lng: 140.01 });
  assert.ok(Math.abs(d - 0.888) < 0.005, String(d));
});

test('pointInPolygon on a square', () => {
  const sq = [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 1, lng: 1 }, { lat: 1, lng: 0 }];
  assert.equal(pointInPolygon({ lat: 0.5, lng: 0.5 }, sq), true);
  assert.equal(pointInPolygon({ lat: 1.5, lng: 0.5 }, sq), false);
});

test('randomPointInPolygon stays inside Kawauchi', () => {
  const rng = seededRng(42);
  for (let i = 0; i < 100; i++) {
    const p = randomPointInPolygon(BOUNDARY, BOUNDS, rng);
    assert.ok(pointInPolygon(p, BOUNDARY));
  }
});
