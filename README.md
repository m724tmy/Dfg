# 大富豪卓

スマートフォンのブラウザで遊べる4人用オンライン大富豪です。1人が部屋を作り、招待リンクを送ります。参加はニックネームのみで、開始時に空席をCPUが埋めます。

## 開発サーバー

Node.jsのサポート対象は22.13以降の22系、24系、26系です。本番には24系の最新LTSパッチを推奨します。

```sh
npm ci
npm run dev
```

Viteが表示したURLを開きます。同じWi-Fi内の端末では、ホストがViteの `Network` のURLから部屋を作ると、同じネットワークから開ける招待リンクになります。

## ビルドとローカル確認

```sh
npm ci
npm run build
npm start
```

`npm run build` は型チェックを行い、画面を `dist/web/`、サーバーを `dist/server/` に出力します。`npm start` で単一のNode.jsプロセスが画面とSocket.IOを配信します。ブラウザで `http://127.0.0.1:3000` を開きます。

## テスト

```sh
npm test
npx playwright install chromium webkit
npm run test:e2e
```

Vitestはルール判定と札・順位の整合性を検証します。Playwright Testはビルド済みアプリを起動し、Pixel 7相当のChromiumとiPhone 13相当のWebKitで、それぞれ4つの独立したセッションを使います。再接続期限切れと4ゲームのセット遷移は、Socket.IOを使うサーバー統合テストでも検証します。

## 遊び方と再接続

1. ホストが部屋を作って招待リンクをコピーします。参加者はリンク先でニックネームを入力します。
2. ロビーで基本・連盟4人制ベース・カスタムから設定を選びます。設定は全員に同期され、セット中は固定されます。
3. 手札をタップして、出す・パス・特殊効果の確定を操作します。次のゲームには順位が引き継がれます。最大4ゲーム終了後は新セットを開始できます。第1〜3ゲーム終了時にも新セットを選べます。新セットは再設定と階級リセットを行います。

CPUは直前の札が中央に着いてから、または席に「パス」が表示されてから約2秒後に行動します。場が流れるときは、卓上の札を約2秒見せ、片付けてから次の手番に進みます。手番の通知音は画面を一度操作してから有効になり、ヘッダーの「通知音」で切り替えられます。

[実装した設定と同時発動の裁定](docs/rules.md) · [実装計画](docs/plan.md)

切断した席は、サーバーが切断を検知してから **90秒** 予約されます。端末の同じブラウザで部屋のページを開き直すと、席用のCookieで認証し、手札、手番、交換や特殊効果の選択待ちを復元します。同じ席で新しく接続すると、古い接続は終了します。Cookieの有効期間は発行から8時間です。

ロビーで期限が切れた席は空席に戻ります。対戦または結果表示中はCPUがその席を引き継ぎ、残っている参加者へホスト権限を移します。全員の予約が切れた部屋と、6時間操作のない部屋は終了します。部屋・手札・順位はメモリ上に置かれ、**サーバーを再起動すると進行中の対戦と招待リンクは無効**になります。

## 別々のネットワークから試遊する

すぐに友だちと試す場合は、今回の試遊で使ったCloudflare Quick Tunnelで一時公開できます。固定URLで継続して使う場合は、下のCaddyによる配備手順を使います。

### 一時URLで試遊する（Cloudflare Quick Tunnel）

1. [Cloudflare公式配布元](https://developers.cloudflare.com/tunnel/downloads/)から `cloudflared` を入れます。プロジェクトのルートで `npm ci` と `npm run build` を実行します。
2. ターミナルを1つ開いてトンネルを起動し、表示された `https://…trycloudflare.com` を控えます。`4320` は例です。使用中でないポートを選び、次の手順でも同じ番号を指定します。

   ```sh
   cloudflared tunnel --url http://127.0.0.1:4320
   ```

3. トンネルを起動したまま、別のターミナルでプロジェクトのルートからゲームサーバーを起動します。`example.trycloudflare.com` を、実際に発行されたホスト名に置き換えます。

   ```sh
   DAIFUGO_PUBLIC_ORIGIN=https://example.trycloudflare.com
   NODE_ENV=production HOST=127.0.0.1 PORT=4320 \
     PUBLIC_ORIGIN="$DAIFUGO_PUBLIC_ORIGIN" npm start
   ```

4. 下の「公開後の確認」を行い、公開URLから部屋を作ります。友だちにはロビーの招待リンクを送ります。

ゲームサーバーとトンネルを試遊中は起動したままにします。PCのスリープやプロセスの停止で接続できなくなり、トンネルを作り直すとURLも変わります。 [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

### 固定URLに配備する（Caddy）

公開DNS名を使えるサーバーで、Node.jsの単一プロセスの前にCaddyを置く例です。以下の `play.example.com` を実際のホスト名に置き換えます。

1. DNSのAレコードと、IPv6を使用する場合はAAAAレコードを公開サーバーに向けます。外部へ80・443番ポートを開き、Node.jsの3000番ポートはループバックに置きます。 [CaddyのHTTPS設定](https://caddyserver.com/docs/automatic-https)
2. サーバーでコードを配置し、依存関係の取得とビルドを行います。下記の環境変数を付けた起動コマンドをサービスとして管理します。

   ```sh
   npm ci
   npm run build
   NODE_ENV=production HOST=127.0.0.1 PORT=3000 \
     PUBLIC_ORIGIN=https://play.example.com TRUST_LOOPBACK_PROXY=1 npm start
   ```

3. Caddyfileに次を設定し、`caddy validate --config /etc/caddy/Caddyfile` で確認してからCaddyサービスを起動または再読み込みします。Caddyは同じホストの静的ファイル・API・Socket.IOを透過的に転送し、HTTPSとWebSocketのアップグレードを扱います。 [Caddyのreverse_proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) · [Socket.IOのリバースプロキシ設定](https://socket.io/docs/v4/reverse-proxy)

   ```caddyfile
   play.example.com {
     reverse_proxy 127.0.0.1:3000
   }
   ```

4. 下の「公開後の確認」を行います。

`PUBLIC_ORIGIN` は末尾のスラッシュなしで指定します。CookieにSecure属性を付け、許可するブラウザのオリジンを限定します。`TRUST_LOOPBACK_PROXY=1` は、転送ヘッダーを付け直す同一ホストのプロキシを使う場合の設定です。ロードバランサーを使う場合も、同じメモリ上の部屋を扱うためNode.jsは1インスタンスで稼働させます。

### 公開後の確認と更新

```sh
curl -fsS https://play.example.com/health
```

`https://play.example.com` を実際の公開URLに置き換え、`{"ok":true}` が返ることを確認します。続けて公開URLから4つの別端末、または独立したブラウザセッションで同じ部屋に参加し、出札とパスが全員に反映されること、再読み込み後に同じ席へ復帰することを確認します。ブラウザの開発者ツールでは、ネットワークのWebSocket欄に `wss://<公開ホスト>/socket.io/` の接続が表示されます。

更新時は `npm ci`、`npm run build`、Node.jsプロセスの再起動の順です。ゲーム中の部屋は再起動で失われるため、対戦が終わってから切り替えます。既存の対戦を継続しながら新版を試す場合は、新版を別ディレクトリでビルドして別ポート・別URLで起動し、新版用の部屋を作ります。

## 構成

- `src/game/` はカード・合法手・特殊効果・順位の判定です。ReactやSocket.IOに依存しません。
- `src/server/` は部屋、席、ホスト権限、CPU、再接続、端末別の状態配信を扱います。
- `src/client/` はReactとViteで作ったロビー、手札、順位画面です。

[手札・席の権限・入力検証の防御レビュー](security_best_practices_report.md)
