// プロモードの自動出題（Google APIは lookup 関数として外から渡す）
import { BOUNDARY, BOUNDS } from './boundary.js';
import { distanceKm, pointInPolygon, randomPointInPolygon } from './geo.js';
import { shuffle } from './game.js';

const MIN_GAP_KM = 1;

const farFromUsed = (p, used) => used.every((u) => distanceKm(p, u) >= MIN_GAP_KM);

// lookup(latLng) => Promise<{pano, lat, lng} | null>
// 見つからなければ fallbackSpots から既出でない地点を返す。それも無ければ null。
export async function findProSpot(lookup, used, fallbackSpots, rng = Math.random, maxTries = 30) {
  for (let i = 0; i < maxTries; i++) {
    const target = randomPointInPolygon(BOUNDARY, BOUNDS, rng);
    let found = null;
    try {
      found = await lookup(target);
    } catch {
      found = null;
    }
    if (!found) continue;
    const p = { lat: found.lat, lng: found.lng };
    if (!pointInPolygon(p, BOUNDARY)) continue;
    if (!farFromUsed(p, used)) continue;
    return { pano: found.pano, lat: p.lat, lng: p.lng };
  }
  // 見つからなければ、はじめてモードの地点（既出から離れたものを優先）にパノラマを付けて返す
  const candidates = shuffle(fallbackSpots, rng);
  const ordered = [...candidates.filter((s) => farFromUsed(s, used)), ...candidates.filter((s) => !farFromUsed(s, used))];
  for (const spot of ordered) {
    let panoId = spot.pano;
    if (!panoId) {
      try {
        panoId = (await lookup({ lat: spot.lat, lng: spot.lng }))?.pano;
      } catch {
        panoId = undefined;
      }
    }
    if (panoId) return { pano: panoId, lat: spot.lat, lng: spot.lng, fallback: spot };
  }
  return null;
}
