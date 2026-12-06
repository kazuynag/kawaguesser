// 地点登録ページ（editor.html）
import { API_KEY } from './config.js';
import { BOUNDARY, BOUNDS } from './boundary.js';
import { SPOTS } from './spots.js';
import { loadMaps, onAuthFailure, paddedBounds } from './maps-loader.js';

const $ = (id) => document.getElementById(id);
const r5 = (n) => Number(n.toFixed(5));

let maps, map, pano, sv, marker;
let point = null;     // 正解として登録する位置（地図でクリックした位置）
let panoInfo = null;  // { pano, lat, lng } 表示中のストリートビュー

function setMsg(text, isError = false) {
  $('msg').textContent = text;
  $('msg').classList.toggle('error', isError);
}

function render() {
  const lines = [];
  if (point) lines.push(`地図の位置：${r5(point.lat)}, ${r5(point.lng)}`);
  if (panoInfo) lines.push(`ストリートビュー：${r5(panoInfo.lat)}, ${r5(panoInfo.lng)}（ID ${panoInfo.pano}）`);
  else if (point) lines.push('近くにストリートビューがありません');
  $('coords').textContent = lines.join('\n') || '地図をクリックしてください';
  $('coords').style.whiteSpace = 'pre-line';
  $('add').disabled = !(point && panoInfo && $('name').value.trim());
}

function spotLine() {
  const pos = $('use-pano-pos').checked ? panoInfo : point;
  const obj = {
    name: $('name').value.trim(),
    lat: r5(pos.lat),
    lng: r5(pos.lng),
    pano: panoInfo.pano,
    text: $('text').value.trim(),
  };
  return `  ${JSON.stringify(obj).replace(/"(\w+)":/g, '$1: ').replace(/,(?=\w+: )/g, ', ')},`;
}

async function moveTo(latLng, radius = 100) {
  point = { lat: latLng.lat, lng: latLng.lng };
  marker.setPosition(point);
  marker.setMap(map);
  try {
    const { data } = await sv.getPanorama({
      location: point, radius,
      source: maps.StreetViewSource.GOOGLE,
      preference: maps.StreetViewPreference.NEAREST,
    });
    pano.setPano(data.location.pano);
    pano.setVisible(true);
  } catch {
    panoInfo = null;
    pano.setVisible(false);
  }
  render();
}

async function init() {
  onAuthFailure(() => setMsg('APIキーが拒否されました（キーと制限設定を確認してください）', true));
  try {
    maps = await loadMaps(API_KEY);
  } catch (e) {
    setMsg('地図を読み込めませんでした（js/config.js のAPIキーを確認してください）', true);
    return;
  }

  sv = new maps.StreetViewService();
  map = new maps.Map($('map'), {
    center: { lat: (BOUNDS.north + BOUNDS.south) / 2, lng: (BOUNDS.east + BOUNDS.west) / 2 },
    zoom: 12,
    restriction: { latLngBounds: paddedBounds(BOUNDS), strictBounds: false },
    clickableIcons: false,
    streetViewControl: false,
  });
  new maps.Polyline({ map, path: [...BOUNDARY, BOUNDARY[0]], strokeColor: '#2f5d3a', strokeWeight: 3, clickable: false });
  // Street View がある道を青線で表示
  new maps.StreetViewCoverageLayer().setMap(map);

  marker = new maps.Marker({ draggable: true });
  marker.addListener('dragend', (e) => moveTo({ lat: e.latLng.lat(), lng: e.latLng.lng() }));
  map.addListener('click', (e) => moveTo({ lat: e.latLng.lat(), lng: e.latLng.lng() }));

  pano = new maps.StreetViewPanorama($('pano'), { addressControl: true, visible: false });
  pano.addListener('position_changed', () => {
    const p = pano.getPosition();
    if (!p) return;
    panoInfo = { pano: pano.getPano(), lat: p.lat(), lng: p.lng() };
    render();
  });

  $('name').addEventListener('input', render);
  $('add').addEventListener('click', async () => {
    const line = spotLine();
    $('out').value += `${line}\n`;
    try {
      await navigator.clipboard.writeText(line);
      setMsg('コピーしました。spots.js の SPOTS の中に貼り付けてください。');
    } catch {
      setMsg('コピーできなかったので、下の欄から手動でコピーしてください。');
    }
  });

  $('existing').replaceChildren(...SPOTS.map((s) => {
    const li = document.createElement('li');
    li.textContent = s.name;
    li.addEventListener('click', () => {
      $('name').value = s.name;
      $('text').value = s.text;
      map.setCenter(s);
      map.setZoom(16);
      moveTo(s, 500);
    });
    return li;
  }));
}

init();
