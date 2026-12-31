# examples/page

`@ashunar0/hono-stack-page` の Node.js 構成のサンプルアプリ。構成は、asahi がローカルで試作した hono-islands（GitHub では未公開）と同じ。教材は MDX ではなく TSX で書いている（MDX は `@ashunar0/hono-stack-content` で扱う）。

| URL | 確認内容 |
|---|---|
| `/` | アイランドのないページ。読み込まれる JS は、アイランドを検出するエントリーポイントだけ |
| `/lessons/jsx` | アイランドのない教材 |
| `/lessons/signal` | アイランド（`load` の理解度チェック 2 つ、`idle` のカウンター、`visible` の正解数）。理解度チェックと正解数は、同じ signal を import して連動する |
| `/workspace/button` | React の画面。手順の部分はサーバーでレンダリングした HTML |
| `/me` | `disableSSG()` を付け、リクエストごとにレンダリングするページ。静的ファイルは出力せず、Worker がレスポンスを返す |

## 実行方法

wrangler の実行には Node.js 22.19 以降が必要。

```sh
pnpm dev       # 開発サーバー
pnpm build     # 静的ファイル（dist）と Worker（dist-worker）のビルド
pnpm preview   # ビルドして wrangler dev で実行
pnpm check     # 型チェック
pnpm test      # E2E テスト（先に pnpm build が必要）
```

## テスト

`pnpm test`（`test/run.mjs`）は、Playwright の Chromium と WebKit を使い、開発サーバーとビルド結果（wrangler dev）の両方で次の項目を確認する。

- アイランドの 3 つの起動条件と、signal による状態の共有
- アイランドが import した CSS の適用
- JavaScript を無効にした最初の表示で、コンポーネントが import した CSS（`collectCss`）が適用され、使わないコンポーネントの CSS が含まれないこと
- アイランドの JS と React が、必要なページでだけ読み込まれること
- React の画面と、サーバーでレンダリングした手順の表示
- 静的ファイルと Worker のレスポンスの振り分け、Cookie、CSRF 対策、入力のバリデーション
- 開発サーバーで、サーバーだけで使うファイルを変更すると、ページが再読み込みされること
- `VITE_BROKEN_PAGE=1` でレンダリングに失敗するページを追加すると、ビルドが中断されること
