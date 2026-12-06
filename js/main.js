// 画面の制御（Google Maps を使うのはこのファイルと editor.js だけ）
import { API_KEY } from './config.js';
import { BOUNDARY, BOUNDS } from './boundary.js';
import { SPOTS } from './spots.js';
import { loadMaps, onAuthFailure, paddedBounds } from './maps-loader.js';
import { formatDistance, resultMessage } from './scoring.js';
import { findProSpot } from './pro.js';
import {
  createGame, setGuess, canSubmit, submit, next,
  isLastRound, isFinished, totalScore, beginnerQueue, takeResolvable, roundGuard,
  canUseHint, useHint, hintCircle, HINT_PENALTY,
} from './game.js';

const $ = (id) => document.getElementById(id);
const ROUNDS = 5;
const MODE_LABEL = { beginner: 'はじめてモード', pro: 'プロモード' };
const CENTER = { lat: (BOUNDS.north + BOUNDS.south) / 2, lng: (BOUNDS.east + BOUNDS.west) / 2 };
const MAP_ERROR = '地図を読み込めませんでした（APIキーを確認してください）';

let maps;            // google.maps
let pano, guessMap, answerMap, resultMap, svService;
let guessMarker = null;
let hintShape = null;  // ヒントの円
let overlays = [];   // 答え合わせ・結果の地図に置いたマーカーと線
let game = null;
let queue = [];      // はじめてモードの出題予定
let current = null;  // { lat, lng, pano?, spot? }
let busy = false;
const guard = roundGuard();

// ---------- 画面切り替え ----------
function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
}

function showError(msg) {
  const el = $('title-error');
  el.textContent = msg;
  el.hidden = false;
  document.querySelectorAll('.mode-btn').forEach((b) => { b.disabled = true; });
  show('screen-title');
}

// ---------- 地図の部品 ----------
function baseMapOptions() {
  return {
    center: CENTER,
    zoom: 11,
    mapTypeId: 'roadmap',
    disableDefaultUI: true,
    zoomControl: true,
    clickableIcons: false,
    gestureHandling: 'greedy',
    restriction: { latLngBounds: paddedBounds(BOUNDS), strictBounds: false },
  };
}

function drawBoundary(map) {
  return new maps.Polyline({
    map,
    path: [...BOUNDARY, BOUNDARY[0]],
    strokeColor: '#2f5d3a',
    strokeOpacity: 0.9,
    strokeWeight: 3,
    clickable: false,
  });
}

const answerIcon = () => ({
  path: maps.SymbolPath.CIRCLE, scale: 9, fillColor: '#2f5d3a', fillOpacity: 1,
  strokeColor: '#fff', strokeWeight: 3,
});

function fitTo(map, points) {
  const b = new maps.LatLngBounds();
  points.forEach((p) => b.extend(p));
  // 表示した直後は地図の大きさが確定していないため、描画後にもう一度合わせる
  const fit = () => {
    map.fitBounds(b, 60);
    maps.event.addListenerOnce(map, 'idle', () => { if (map.getZoom() > 16) map.setZoom(16); });
  };
  fit();
  setTimeout(fit, 300);
}

function clearOverlays() {
  overlays.forEach((o) => o.setMap(null));
  overlays = [];
}

function drawPair(map, result, label) {
  overlays.push(
    new maps.Marker({ map, position: result.guess, title: 'あなたの答え', label }),
    new maps.Marker({ map, position: result.answer, title: '正解', icon: answerIcon() }),
    new maps.Polyline({
      map, path: [result.guess, result.answer], strokeColor: '#d9822b', strokeWeight: 3,
      strokeOpacity: 0, icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, scale: 3 }, offset: '0', repeat: '12px' }],
    }),
  );
}

// ---------- 初期化 ----------
async function init() {
  document.querySelectorAll('.mode-btn').forEach((b) => b.addEventListener('click', () => start(b.dataset.mode)));
  $('submit-btn').addEventListener('click', onSubmit);
  $('hint-btn').addEventListener('click', onHint);
  $('next-btn').addEventListener('click', onNext);
  $('again-btn').addEventListener('click', () => start(game.mode));
  $('home-btn').addEventListener('click', () => show('screen-title'));
  $('guess-toggle').addEventListener('click', () => {
    const panel = $('guess-panel');
    panel.classList.toggle('open');
    $('guess-toggle').textContent = panel.classList.contains('open') ? '▼ 地図を閉じる' : '🗺 地図を開く';
  });
  onAuthFailure(() => showError(MAP_ERROR));

  try {
    maps = await loadMaps(API_KEY);
  } catch (e) {
    console.error(e);
    showError(MAP_ERROR);
    return;
  }

  svService = new maps.StreetViewService();
  pano = new maps.StreetViewPanorama($('pano'), {
    addressControl: false,
    showRoadLabels: false,
    fullscreenControl: false,
    motionTracking: false,
    motionTrackingControl: false,
    enableCloseButton: false,
    linksControl: true,
    panControl: true,
    zoomControl: true,
    clickToGo: true,
    visible: true,
  });

  guessMap = new maps.Map($('guess-map'), baseMapOptions());
  drawBoundary(guessMap);
  guessMap.addListener('click', (e) => {
    if (!game || busy) return;
    const p = { lat: e.latLng.lat(), lng: e.latLng.lng() };
    setGuess(game, p);
    if (!guessMarker) guessMarker = new maps.Marker({ map: guessMap, position: p });
    else { guessMarker.setPosition(p); guessMarker.setMap(guessMap); }
    $('submit-btn').disabled = !canSubmit(game);
  });

  if (SPOTS.length === 0) {
    document.querySelector('.mode-btn[data-mode="beginner"]').disabled = true;
  }
}

// ---------- ストリートビュー検索 ----------
function lookupPano(latLng, radius) {
  return svService.getPanorama({
    location: latLng,
    radius,
    source: maps.StreetViewSource.GOOGLE,
    preference: maps.StreetViewPreference.NEAREST,
  }).then(({ data }) => ({
    pano: data.location.pano,
    lat: data.location.latLng.lat(),
    lng: data.location.latLng.lng(),
  })).catch(() => null);
}

async function resolveBeginnerSpot(spot) {
  if (spot.pano) return { pano: spot.pano, lat: spot.lat, lng: spot.lng, spot };
  const found = (await lookupPano(spot, 100)) ?? (await lookupPano(spot, 500));
  if (!found) return null;
  // 正解は登録した地点の座標（名所の場所）とする
  return { pano: found.pano, lat: spot.lat, lng: spot.lng, spot };
}

// ---------- ゲーム進行 ----------
function start(mode) {
  if (!maps) return;
  const rounds = mode === 'beginner' ? Math.min(ROUNDS, SPOTS.length) : ROUNDS;
  game = createGame(mode, rounds);
  queue = mode === 'beginner' ? beginnerQueue(SPOTS) : [];
  $('hud-mode').textContent = MODE_LABEL[mode];
  show('screen-game');
  loadRound();
}

async function loadRound() {
  const round = guard.begin();
  busy = true;
  $('answer').hidden = true;
  $('loading').hidden = false;
  $('submit-btn').disabled = true;
  if (guessMarker) guessMarker.setMap(null);
  if (hintShape) { hintShape.setMap(null); hintShape = null; }
  updateHintButton();
  updateHud();

  let target = null;
  if (game.mode === 'beginner') {
    target = await takeResolvable(queue, resolveBeginnerSpot);
  } else {
    const used = game.results.map((r) => r.answer);
    target = await findProSpot((p) => lookupPano(p, 300), used, SPOTS);
  }

  if (!guard.isCurrent(round)) return;
  if (!target) {
    // 出題できる地点が尽きた場合は、ここまでの結果で終了する
    game.rounds = game.results.length;
    if (game.rounds === 0) { showError('出題できる地点が見つかりませんでした。時間をおいて試してください。'); return; }
    showResult();
    return;
  }

  current = target;
  let timer = null;
  const ready = () => {
    if (!guard.isCurrent(round)) return;
    clearTimeout(timer);
    const status = pano.getStatus();
    if (status && status !== 'OK') {
      // 景色を読み込めなかった地点は飛ばして、別の地点を出す
      loadRound();
      return;
    }
    $('loading').hidden = true;
    busy = false;
  };
  maps.event.addListenerOnce(pano, 'status_changed', ready);
  timer = setTimeout(ready, 4000); // status_changed が来ない場合の保険
  pano.setPano(target.pano);
  pano.setPov({ heading: Math.random() * 360, pitch: 0 });
  pano.setZoom(0);
  guessMap.setCenter(CENTER);
  guessMap.setZoom(11);
}

function updateHintButton() {
  const btn = $('hint-btn');
  btn.hidden = game.mode !== 'beginner';
  btn.disabled = !canUseHint(game);
  btn.textContent = canUseHint(game) ? `💡 ヒント（−${HINT_PENALTY}点）` : '💡 ヒント使用中';
}

function onHint() {
  if (!canUseHint(game) || busy || !current) return;
  useHint(game);
  const { center, radiusKm } = hintCircle(current);
  hintShape = new maps.Circle({
    map: guessMap, center, radius: radiusKm * 1000,
    strokeColor: '#d9822b', strokeWeight: 3, fillColor: '#d9822b', fillOpacity: 0.15, clickable: false,
  });
  guessMap.fitBounds(hintShape.getBounds(), 10);
  updateHintButton();
}

function updateHud() {
  $('hud-round').textContent = `第${Math.min(game.index + 1, game.rounds)}問 / ${game.rounds}`;
  $('hud-score').textContent = `${totalScore(game).toLocaleString()}点`;
}

function onSubmit() {
  if (!canSubmit(game) || busy) return;
  const spot = current.spot && game.mode === 'beginner' ? current.spot : undefined;
  const result = submit(game, { lat: current.lat, lng: current.lng }, spot);
  updateHud();
  $('submit-btn').disabled = true;
  updateHintButton();

  $('answer-points').textContent = result.score.toLocaleString();
  $('answer-calc').hidden = !result.hint;
  $('answer-calc').textContent = result.hint
    ? `💡 ${result.rawScore.toLocaleString()} − ${HINT_PENALTY.toLocaleString()} =` : '';
  $('answer-distance').textContent = `正解まで ${formatDistance(result.km)}`;
  $('answer-spot').hidden = !spot;
  if (spot) {
    $('answer-name').textContent = spot.name;
    $('answer-text').textContent = spot.text;
  }
  $('next-btn').textContent = isLastRound(game) ? '結果を見る' : '次の問題へ';
  $('answer').hidden = false;

  if (!answerMap) {
    answerMap = new maps.Map($('answer-map'), baseMapOptions());
    drawBoundary(answerMap);
  }
  clearOverlays();
  drawPair(answerMap, result);
  fitTo(answerMap, [result.guess, result.answer]);
}

function onNext() {
  next(game);
  $('guess-panel').classList.remove('open');
  $('guess-toggle').textContent = '🗺 地図を開く';
  if (isFinished(game)) showResult();
  else loadRound();
}

function showResult() {
  busy = false;
  $('loading').hidden = true;
  $('answer').hidden = true;
  const total = totalScore(game);
  $('result-total').textContent = total.toLocaleString();
  $('result-max').textContent = (game.rounds * 5000).toLocaleString();
  $('result-message').textContent = resultMessage(total * (5 / Math.max(game.rounds, 1)));
  const list = $('result-list');
  list.replaceChildren(...game.results.map((r, i) => {
    const li = document.createElement('li');
    const name = r.spot ? r.spot.name : '';
    li.innerHTML = `<span class="no">第${i + 1}問</span><span class="nm"></span>`
      + `<span>${formatDistance(r.km)}</span><span class="pts">${r.score.toLocaleString()}点</span>`;
    li.querySelector('.nm').textContent = (r.hint ? '💡 ' : '') + name;
    return li;
  }));
  show('screen-result');

  if (!resultMap) {
    resultMap = new maps.Map($('result-map'), baseMapOptions());
    drawBoundary(resultMap);
  }
  clearOverlays();
  game.results.forEach((r, i) => drawPair(resultMap, r, String(i + 1)));
  fitTo(resultMap, game.results.flatMap((r) => [r.guess, r.answer]));
}

init();
