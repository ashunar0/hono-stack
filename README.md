# hono-stack

Hono で作るときに使うパッケージをまとめたリポジトリ。必要なパッケージを選んで組み合わせて使う。

npm には公開していない。TypeScript のソースのまま配り、使う側は GitHub から直接入れる。

```sh
pnpm add github:ashunar0/hono-stack#<タグ>&path:/packages/<パッケージ>
```

`packages/probe` は、この配り方で使えるかを確かめるための試しのパッケージ。

## パッケージの書き方

TypeScript のソースのまま配るため、使う側がこのソースを型チェックし、ビルドする。使う側の設定に左右されないよう、次のように書く。

- 相対パスの import に拡張子を付けない（`./greet.ts` ではなく `./greet`）。付けると、使う側の tsconfig に `allowImportingTsExtensions` が要る
- `.tsx` のファイルの先頭に `/** @jsxImportSource hono/jsx */` を書く。使う側の tsconfig の `jsxImportSource` が React でも、Hono JSX として変換される
- 型だけの import と export は `import type` / `type` を付けて書く。使う側が `verbatimModuleSyntax` を有効にしていても通るようにする
- `hono` は peerDependencies に書く。使う側の hono を使う

## 使う側で確かめたこと（2026-12-17、`v0.0.2`、pnpm 12.29、Vite 8.4、TypeScript 7.0）

- `pnpm add github:ashunar0/hono-stack#v0.0.2&path:/packages/probe` で入る。lockfile にはタグではなくコミットが記録される
- `pnpm install --frozen-lockfile` で入れ直せる（GitHub Actions と同じ）
- 型チェックが通る（既定の設定、`verbatimModuleSyntax` と `allowImportingTsExtensions` を有効にした設定、`skipLibCheck` を切った設定）
- Vite の開発サーバー（サーバー側の `ssrLoadModule` と、ブラウザ向けの依存の事前変換）、サーバー向けのビルド、ブラウザ向けのビルドが、設定を足さずに通る。サーバー向けのビルドでは、パッケージの中身が取り込まれ、`hono` だけが外部のまま残る
