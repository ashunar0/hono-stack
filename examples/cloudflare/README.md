# examples/cloudflare

`@ashunar0/hono-stack-page` の Cloudflare の形（`honoPage({ runtime: "cloudflare" })` + `@cloudflare/vite-plugin`）と、`@ashunar0/hono-stack-content` の MDX の見本アプリ。gs-textbook の作り直しの段階 0 の試作を小さくしたもの。

ページは開発中もビルドしたあとも workerd の上で描く。Worker の設定は `cloudflare.config.ts`（cf CLI の `cf/config`）に書く。教材の MDX は、別のリポジトリに置いた形を再現するため、このフォルダの外（`examples/cloudflare-content`、隣に `node_modules` が無い）に置いている。

| URL | 確かめること |
|---|---|
| `/` | 島も React の画面も無いページ。開発中の再読み込みは `ViteClient` で受け取る |
| `/lessons/hello` | プロジェクトの外の MDX。YAML の frontmatter（`meta`）、見出し、相対パスの画像（SVG と WebP） |
| `/counter` | Hono JSX の島と Durable Object（`Counter`、SQLite）。島のボタンで `POST /api/counter/page` を呼び、数は DO に残る |
| `/editor` | React の画面。入口の JS が import した CSS（`editor.css`）を、ビルドしたあとは `ReactScreen` の `css` で読む |

## 動かし方

```sh
pnpm dev       # 開発サーバー（vite dev。Worker は workerd で動く）
pnpm build     # Worker と静的なファイル（.cloudflare/output）
pnpm preview   # ビルドしたものを workerd で動かす（先に pnpm build）
pnpm check     # cf workers types で Env の型（.cloudflare/types）を作ってから型チェック
pnpm test      # ビルドしてから下の確認
```

`pnpm test`（`test/run.mjs`）は、Playwright で Chromium と WebKit を開き、開発サーバー（`vite dev`）と、ビルドしたもの（`vite preview`）の両方で次を確かめる。

- プロジェクトの外の MDX を描けること（`resolve.dedupe: ["hono"]` が無いと `vite build` が止まる）。frontmatter が `meta` になり本文に出ないこと、見出しの一覧、画像が読み込めること。ビルドしたあとは、画像がハッシュ付きの名前で `/assets/` から返ること
- 島が起動し、Durable Object の数が増えて、読み込み直しても残ること
- React の画面が起動し、入口の JS が import した CSS がビルドしたあとも当たること
- 島の JS と React が、要るページにだけ届くこと
- 開発サーバーで、Worker の側のファイル（`src/routes/pages.tsx`）とプロジェクトの外の MDX を変えると、ページが再読み込みされること

手元の Durable Object の中身は `.cloudflare/state` に残る（`vite dev` と `vite preview` が同じものを使う）。
