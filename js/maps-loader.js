// Google Maps JavaScript API の読み込み（index.html と editor.html で共用）

let loading = null;
const authFailureHandlers = [];

// APIキーが拒否されたとき（リファラー制限・無効なキーなど）に呼ばれる
window.gm_authFailure = () => authFailureHandlers.forEach((fn) => fn());

export function onAuthFailure(fn) {
  authFailureHandlers.push(fn);
}

export function loadMaps(apiKey) {
  if (!apiKey) return Promise.reject(new Error('APIキーが設定されていません'));
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    window.__kawaguesserMapsReady = async () => {
      try {
        await Promise.all([
          google.maps.importLibrary('maps'),
          google.maps.importLibrary('streetView'),
          google.maps.importLibrary('marker'),
        ]);
        resolve(google.maps);
      } catch (e) {
        reject(e);
      }
    };
    const s = document.createElement('script');
    s.src = 'https://maps.googleapis.com/maps/api/js'
      + `?key=${encodeURIComponent(apiKey)}`
      + '&v=weekly&language=ja&region=JP&loading=async&callback=__kawaguesserMapsReady';
    s.async = true;
    s.onerror = () => reject(new Error('Google Maps を読み込めませんでした'));
    document.head.append(s);
  });
  return loading;
}

// 地図の表示範囲（村の範囲に少し余白を足す）
export function paddedBounds(b, pad = 0.03) {
  return { north: b.north + pad, south: b.south - pad, east: b.east + pad, west: b.west - pad };
}
