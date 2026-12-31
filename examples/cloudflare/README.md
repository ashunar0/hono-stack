# examples/cloudflare

`@ashunar0/hono-stack-page` の Cloudflare 構成（`honoPage({ runtime: "cloudflare" })` と `@cloudflare/vite-plugin`）と、`@ashunar0/hono-stack-content` の MDX を使ったサンプルアプリ。gs-textbook のリニューアルの段階 0 で作った試作を簡略化したもの。

開発中もビルド後も、ページを workerd でレンダリングする。Worker の設定は `cloudflare.config.ts`（cf CLI の `cf/config`）に書く。教材の MDX は、別のリポジトリで管理する構成を再現するため、このディレクトリの外の `examples/cloudflare-content`（同じ階層に `node_modules` がない）に置いている。

| URL | 確認内容 |
|---|---|
| `/` | アイランドも React の画面もないページ。開発中の再読み込みの通知は `ViteClient` で受け取る |
| `/lessons/hello` | プロジェクト外の MDX。YAML の frontmatter（`meta`）、見出し、相対パスの画像（SVG と WebP） |
| `/counter` | Hono JSX のアイランドと Durable Object（`Counter`、SQLite）。アイランドのボタンで `POST /api/counter/page` を呼び出し、カウントを Durable Object に保存する |
| `/editor` | React の画面。エントリーポイントの JS が import した CSS（`editor.css`）を、`collectCss` で最初の HTML から読み込む |

## 実行方法

```sh
pnpm dev       # 開発サーバー（vite dev。Worker は workerd で動作する）
pnpm build     # Worker と静的ファイルのビルド（.cloudflare/output）
pnpm preview   # ビルド結果を workerd で実行（先に pnpm build が必要）
pnpm check     # cf workers types で Env の型（.cloudflare/types）を生成してから型チェック
pnpm test      # ビルドしてから E2E テストを実行
```

## テスト

`pnpm test`（`test/run.mjs`）は、Playwright の Chromium と WebKit を使い、開発サーバー（`vite dev`）とビルド結果（`vite preview`）の両方で次の項目を確認する。

- プロジェクト外の MDX
  - レンダリングできること（`resolve.dedupe: ["hono"]` がないと `vite build` が失敗する）
  - frontmatter が `meta` に入り、本文に表示されないこと
  - 見出しの一覧を取得でき、画像が読み込まれること。ビルド後は、画像がハッシュ付きのファイル名で `/assets/` から配信されること
- アイランドが起動し、Durable Object のカウントが増え、ページを再読み込みしても保持されること
- アイランドが import した CSS の適用
- JavaScript を無効にした最初の表示で、コンポーネントが import した CSS（`collectCss`）が適用され、使わないコンポーネントの CSS が含まれないこと
- React の画面がマウントされ、エントリーポイントの JS が import した CSS がビルド後も適用されること
- アイランドの JS と React が、必要なページでだけ読み込まれること
- 開発サーバーで、Worker 側のファイル（`src/routes/pages.tsx`）やプロジェクト外の MDX を変更すると、ページが再読み込みされること

ローカルの Durable Object のデータは `.cloudflare/state` に保存される（`vite dev` と `vite preview` で共通）。
