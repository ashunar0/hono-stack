# hono-stack

Hono での開発に使うパッケージをまとめたモノレポ。必要なパッケージだけを選び、組み合わせて使う。

npm には公開していない。TypeScript のソースのまま配布しているので、GitHub から直接インストールする。

```sh
pnpm add "github:ashunar0/hono-stack#<タグ>&path:/packages/<パッケージ>"
```

## パッケージ一覧

| パッケージ | 内容 |
|---|---|
| [`packages/page`](./packages/page)（`@ashunar0/hono-stack-page`） | アイランド、Hono のページに組み込む React の画面、Vite の設定。Vite の設定は、Node.js でレンダリングして静的サイトを生成する構成と、`@cloudflare/vite-plugin` と併用して workerd でレンダリングする構成に対応 |
| [`packages/content`](./packages/content)（`@ashunar0/hono-stack-content`） | Markdown と MDX を HTML に変換する remark / rehype プラグインのセット、シンタックスハイライト、見出しの抽出 |
| [`packages/icons`](./packages/icons)（`@ashunar0/hono-stack-icons`） | Lucide のアイコン（`@lucide/icons` のデータ）を `<svg>` として表示する Hono JSX コンポーネント |
| [`packages/mail`](./packages/mail)（`@ashunar0/hono-stack-mail`） | メールの送信。Cloudflare Email Sending、SMTP（Node.js）、テスト用のメモリを切り替えられる |
| [`packages/queue`](./packages/queue)（`@ashunar0/hono-stack-queue`） | レスポンスを返した後に処理を実行するキュー。失敗した処理は自動で再実行する。Cloudflare Queues、SQLite（Node.js）、テスト用のメモリを切り替えられる |
| [`packages/test`](./packages/test)（`@ashunar0/hono-stack-test`） | DB を使うテストで、テストごとにデータを元に戻す。D1、SQLite、PostgreSQL に対応 |

## サンプルアプリ

| サンプル | 内容 |
|---|---|
| [`examples/page`](./examples/page) | `page` の Node.js 構成。開発サーバーは `@hono/vite-dev-server`。静的サイト生成（SSG）と、リクエストごとにレンダリングする Worker を併用 |
| [`examples/cloudflare`](./examples/cloudflare) | `page` の Cloudflare 構成。`@cloudflare/vite-plugin` と `cloudflare.config.ts` を使い、Durable Object、アイランド、React の画面、プロジェクト外の MDX（`examples/cloudflare-content`）の読み込みを含む |

## 開発

```sh
pnpm install
pnpm check   # 全パッケージの型チェック
pnpm test    # 全パッケージのテスト
```

## パッケージの実装ルール

TypeScript のソースのまま配布するため、型チェックとビルドは利用側のプロジェクトで行われる。利用側の設定に依存しないよう、次のルールに従う。

- 相対パスの import に拡張子を付けない（`./greet.ts` ではなく `./greet`）。拡張子を付けると、利用側の tsconfig で `allowImportingTsExtensions` の有効化が必要になる
- `.tsx` ファイルの先頭に `/** @jsxImportSource hono/jsx */` を書く。利用側の tsconfig で `jsxImportSource` が React に設定されていても、Hono JSX として変換される
- 型だけを import / export するときは `import type` や `type` を付ける。利用側で `verbatimModuleSyntax` が有効でも型エラーにならない
- `hono` は peerDependencies に指定し、利用側にインストールされた `hono` を使う
- `vite.config.ts` から import されるファイルは JavaScript（ESM）で書く。Vite は設定ファイルが import するパッケージを変換せず、Node.js にそのまま読み込ませる。Node.js は `node_modules` 内の TypeScript を実行できないため、TypeScript で書くとエラーになる
  - 型は JSDoc で書き、`// @ts-check` を付ける
  - 相対パスの import には拡張子 `.js` を付ける
  - エントリーポイントの型定義は `.d.ts` を手書きし、`exports` の `types` に指定する

## 利用側での動作確認

2026-12-17 に、pnpm 12.29、Vite 8.4、TypeScript 7.0 の環境で確認した。確認には検証用のパッケージ（タグ `v0.0.2` の `packages/probe`。現在は削除済み）を使った。

- `pnpm add "github:ashunar0/hono-stack#v0.0.2&path:/packages/probe"` でインストールできる。lockfile にはタグではなくコミットハッシュが記録される
- `pnpm install --frozen-lockfile` で再インストールできる（GitHub Actions と同じ条件）
- 次の 3 通りの設定で型チェックが通る
  - デフォルトの設定
  - `verbatimModuleSyntax` と `allowImportingTsExtensions` を有効にした設定
  - `skipLibCheck` を無効にした設定
- 追加の設定なしで、Vite の開発サーバー（サーバー側の `ssrLoadModule` と、ブラウザ向けの依存関係の事前バンドル）、サーバー向けビルド、ブラウザ向けビルドが動作する。サーバー向けビルドでは、パッケージのコードはバンドルに含まれ、`hono` だけが external として残る
