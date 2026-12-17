# examples/page

`@ashunar0/hono-stack-page` の見本アプリ。asahi の手元の試作 hono-islands（GitHub には無い）と同じ構成で、MDX の代わりに教材を TSX で書いている（MDX はコンテンツのパッケージで扱う）。

| URL | 確かめること |
|---|---|
| `/` | 島の無いページ。届く JS は島を探す入口だけ |
| `/lessons/jsx` | 島の無い教材 |
| `/lessons/signal` | 島（`load` の理解度チェック 2 つ、`idle` のカウンター、`visible` の正解数）。理解度チェックと正解数は同じ signal を import して連動する |
| `/workspace/button` | React の画面。手順はサーバーが描いた HTML |
| `/me` | `disableSSG()` でリクエストごとに描く。書き出さず、Worker が返す |

## 動かし方

wrangler は Node.js 22.19 以降が必要。

```sh
pnpm dev       # 開発サーバー
pnpm build     # 静的なファイル（dist）と Worker（dist-worker）
pnpm preview   # ビルドして wrangler dev で動かす
pnpm check     # 型チェック
pnpm test      # 下の確認（先に pnpm build）
```

`pnpm test`（`test/run.mjs`）は、Playwright で Chromium と WebKit を開き、開発サーバーと、ビルドしたもの（wrangler dev）の両方で次を確かめる。

- 島の 3 つの起動条件と、signal での状態の共有
- 島の JS・React が、要るページにだけ届くこと
- React の画面とサーバーが描いた手順
- 静的なファイルと Worker が返すページの振り分け、Cookie・CSRF・入力の検査
- 開発サーバーで、サーバーだけで使うファイルを変えるとページが再読み込みされること
- `VITE_BROKEN_PAGE=1` で描画に失敗するページを足すと、ビルドが止まること
