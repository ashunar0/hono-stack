# hono-stack

Hono で作るときに使うパッケージをまとめたリポジトリ。必要なパッケージを選んで組み合わせて使う。

npm には公開していない。TypeScript のソースのまま配り、使う側は GitHub から直接入れる。

```sh
pnpm add github:ashunar0/hono-stack#<タグ>&path:/packages/<パッケージ>
```

## パッケージ一覧

| パッケージ | 中身 |
|---|---|
| [`packages/content`](./packages/content)（`@ashunar0/hono-stack-content`） | Markdown と MDX を HTML にする remark / rehype プラグインの組、コードの色付け、見出しの取り出し |
| [`packages/icons`](./packages/icons)（`@ashunar0/hono-stack-icons`） | lucide のアイコン（`@lucide/icons` のデータ）を Hono JSX の `<svg>` にする部品 |

## 開発

```sh
pnpm install
pnpm check   # すべてのパッケージの型チェック
pnpm test    # すべてのパッケージのテスト
```

## パッケージの書き方

TypeScript のソースのまま配るため、使う側がこのソースを型チェックし、ビルドする。使う側の設定に左右されないよう、次のように書く。

- 相対パスの import に拡張子を付けない（`./greet.ts` ではなく `./greet`）。付けると、使う側の tsconfig に `allowImportingTsExtensions` が要る
- `.tsx` のファイルの先頭に `/** @jsxImportSource hono/jsx */` を書く。使う側の tsconfig の `jsxImportSource` が React でも、Hono JSX として変換される
- 型だけの import と export は `import type` / `type` を付けて書く。使う側が `verbatimModuleSyntax` を有効にしていても通るようにする
- `hono` は peerDependencies に書く。使う側の hono を使う
- `vite.config.ts` から読むものは JS（ESM）で書く。Vite は設定ファイルが import するパッケージを変換せずに Node に読ませるため、TS だと読み込めない（Node は `node_modules` の中の TS を読まない）。JSDoc で型を書いて `// @ts-check` を付け、相対パスの import には `.js` を付ける。入口の型は手で書いた `.d.ts` を `exports` の `types` で指す

## 使う側で確かめたこと（2026-12-17、pnpm 12.29、Vite 8.4、TypeScript 7.0）

試しのパッケージ（タグ `v0.0.2` の `packages/probe`。今は消してある）で確かめた。

- `pnpm add github:ashunar0/hono-stack#v0.0.2&path:/packages/probe` で入る。lockfile にはタグではなくコミットが記録される
- `pnpm install --frozen-lockfile` で入れ直せる（GitHub Actions と同じ）
- 型チェックが通る（既定の設定、`verbatimModuleSyntax` と `allowImportingTsExtensions` を有効にした設定、`skipLibCheck` を切った設定）
- Vite の開発サーバー（サーバー側の `ssrLoadModule` と、ブラウザ向けの依存の事前変換）、サーバー向けのビルド、ブラウザ向けのビルドが、設定を足さずに通る。サーバー向けのビルドでは、パッケージの中身が取り込まれ、`hono` だけが外部のまま残る
