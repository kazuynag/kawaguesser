# かわguesser

ストリートビューの景色から、福島県川内村のどこかを当てるブラウザゲーム。

## ローカルで動かす

```
python -m http.server 8000
```
ブラウザで http://localhost:8000/ を開く（`index.html` を直接ダブルクリックでは動かない）。

テスト：`npm test`（Node 20以上。依存パッケージなし）

## 公開までの手順

### 1. APIキーを作る（Google Cloud）
1. https://console.cloud.google.com/ でプロジェクトを作る（例：kawaguesser）
2. 「お支払い」で請求先アカウントを作り、プロジェクトに紐づける（クレジットカードの登録が必要）
3. 「APIとサービス」→「ライブラリ」で **Maps JavaScript API** を有効にする
4. 「APIとサービス」→「認証情報」→「認証情報を作成」→「APIキー」

### 2. APIキーに制限をかける（必須）
キーはページのソースから誰でも見えます。次の2つの制限で、他のサイトでの使い回しや使いすぎを防ぎます。

- **アプリケーションの制限**：「ウェブサイト」を選び、次を追加する
  - `https://<GitHubのユーザー名>.github.io/*`
  - `http://localhost:*/*`（手元で確認する用）
- **APIの制限**：「キーを制限」→ **Maps JavaScript API** のみ

### 3. 予算アラート（請求の見張り）
Maps JavaScript API には、Street View の回数を「1日○回まで」と止める設定がない（2026年12月時点。割り当て画面の項目はすべて「調整の可否：いいえ」）。そのため、予算アラートで見張る。

1. https://console.cloud.google.com/billing/budgets →「予算を作成」
2. 名前：kawaguesser、金額：指定した金額 100円、しきい値：50% / 90% / 100%（メール通知オン）
3. アラートが届いたら「APIとサービス」→「認証情報」でキーを一時的に無効にすれば止められる

無料枠：Dynamic Street View 月5,000回、Dynamic Maps 月10,000回。ふだんのイベント・広報の利用なら超える見込みは低い。
使用量は「Google Maps Platform」→「割り当て」や「指標」で確認できる。

### 4. キーを入れる
`js/config.js` の `API_KEY = ""` にキーを入れる。リポジトリに含めて公開してかまいません（手順2の制限で守ります）。

### 5. GitHub Pages で公開する
1. GitHubで新しいリポジトリ（例：kawaguesser、Public）を作る
2. このフォルダを push する
   ```
   git remote add origin https://github.com/<ユーザー名>/kawaguesser.git
   git push -u origin main
   ```
3. リポジトリの Settings → Pages → Source を「Deploy from a branch」、Branch を `main` / `(root)` にする
4. 数分後に `https://<ユーザー名>.github.io/kawaguesser/` で遊べる
5. QRコードはこのURLから作る（例：Googleの「QRコードを作成」やChromeの共有メニュー）

## はじめてモードの地点を追加・修正する
1. `https://<ユーザー名>.github.io/kawaguesser/editor.html`（または手元の http://localhost:8000/editor.html）を開く
2. 地図をクリック（青い線がストリートビューのある道）→ 右側の景色を確認し、必要なら景色の中を歩いて調整する
3. 名前と紹介文を入れて「この地点を追加」→ 1行がコピーされる
4. `js/spots.js` の `SPOTS = [ ... ]` の中に貼り付ける（古い行は削除）
5. commit して push すると、数分で反映される

登録済みの地点は、editor の右下の一覧をクリックすると確認できる。
**`spots.js` の「要確認」の地点は、座標がおおよその値です。イベント前にすべて確認してください。**

## イベント当日のチェック
- 会場のインターネット回線（Wi-Fi・テザリング）
- PCはマウスがあると操作しやすい

## ファイル構成
| ファイル | 役割 |
|---|---|
| `index.html` / `css/style.css` / `js/main.js` | ゲーム画面 |
| `editor.html` / `js/editor.js` | 地点登録ページ |
| `js/spots.js` | はじめてモードの出題地点 |
| `js/boundary.js` | 川内村の境界（国土数値情報 行政区域データを加工） |
| `js/game.js` / `js/scoring.js` / `js/geo.js` / `js/pro.js` | ゲームの計算（テストあり） |
| `js/config.js` | APIキー |

境界データの出典：国土交通省「国土数値情報（行政区域データ）」を加工して作成
