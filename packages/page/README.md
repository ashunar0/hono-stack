# @ashunar0/hono-stack-page

Hono でページを描くための仕組み。島、React の画面、Vite の設定（開発サーバー、静的書き出し、Worker のビルド）をまとめている。Vite の設定は 2 つの形から選ぶ。ページを Node の上で描いて静的に書き出す形と、`@cloudflare/vite-plugin` と並べて開発中から workerd で描く形。

- **何をするか**: Hono JSX で描いたページに、ブラウザで動く部品を 2 段で置けるようにする。小さな部品（フォーム、タブなど）は Hono JSX の島、画面の大部分を占めるアプリ（エディタなど）は React の画面。あわせて、静的書き出しとリクエストごとの描画を同じアプリで混ぜて使えるようにし、描画に失敗したページでビルドを止める
- **なぜあるか**: Astro の島（`client:visible` など）、React の統合、静的書き出しと SSR の混在を、Hono の上で使うため。元は asahi の手元の試作 hono-islands（GitHub には無い）と、ashunar0-site-hono の `vite.config.ts` の写し
- **何をしないか**: Markdown・MDX は扱わない（コンテンツのパッケージの範囲）。ルーティングとレイアウトは使う側が Hono で書く。React で起動する小さな島は今は無い（足し方は「島」の節）。リクエストごとに描くビルドは Cloudflare Workers 向けだけ。Cloudflare の形では、開発サーバー・ビルド・プレビュー・Worker の設定は `@cloudflare/vite-plugin` と `cloudflare.config.ts` に任せる

## 入口

どこで動くかで入口を分けている。外から使えるのは、ここに挙げたものだけ。

| 入口 | 動く場所 | 出しているもの |
|---|---|---|
| `@ashunar0/hono-stack-page` | サーバー（Hono JSX のページ） | `ReactScreen`、`assetUrl`、`ViteClient`、型 `Start` |
| `@ashunar0/hono-stack-page/client` | ブラウザ（すべてのページ） | `startIslands`、型 `IslandModules` |
| `@ashunar0/hono-stack-page/react` | ブラウザ（React の画面のあるページ） | `mountReactScreen`、`ServerHtml` |
| `@ashunar0/hono-stack-page/vite` | `vite.config.ts` | `honoPage`、型 `HonoPageOptions`・`HonoPageNodeOptions`・`HonoPageCloudflareOptions` |

## 使い方

見本は `examples/page`（Node の形）と `examples/cloudflare`（Cloudflare の形）。

### vite.config.ts（Node の形）

ページは開発中も静的書き出しでも Node の上で描く。`@hono/vite-dev-server` と `@hono/vite-ssg` を使うので、使う側で入れる（optional な peerDependencies。Cloudflare の形では要らないため）。

```sh
pnpm add -D @hono/vite-dev-server @hono/vite-ssg
```

```ts
import { honoPage } from "@ashunar0/hono-stack-page/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    honoPage({
      entry: "src/index.ts",
      // ページから読む CSS と JS。ページの中では assetUrl に同じパスを渡す
      assets: ["src/client.ts", "src/apps/workspace/workspace.tsx", "src/styles.css"],
    }),
  ],
});
```

`honoPage` が返すプラグインと、それぞれが動くとき:

| プラグイン | 動くとき | すること |
|---|---|---|
| 島 | いつも | サーバーで `*.island.tsx` を import したら、島のタグで包んだ部品に差し替える |
| hono の重複の解消 | いつも | `resolve.dedupe: ["hono"]`。下の「プロジェクトの外の MDX」 |
| assets | `vite build` | `assets` を `assets/<ファイル名>` の決まった名前で書き出す |
| 開発サーバー | `vite dev` | `@hono/vite-dev-server`。サーバーだけで使うファイルを変えたらページを再読み込みする（下の「開発サーバーの再読み込み」） |
| 静的書き出し | `vite build` | `@hono/vite-ssg`。`disableSSG()` を付けたルートは書き出さない。描画に失敗した（500 の）ページがあればビルドを止める |
| Worker | `vite build --ssr <entry>` | `disableSSG()` のルートをリクエストごとに描く Cloudflare Worker を作る。依存もすべて 1 つにまとめる |

静的書き出しだけなら `vite build` だけでよい。リクエストごとに描くルートがあるときは、同じ入口を 2 回ビルドし、wrangler の `assets` に 1 回目の出力を指定する。dist にファイルがある URL はそのまま返り、無い URL だけ Worker が受ける。

```json
"build": "vite build && vite build --ssr src/index.ts --outDir dist-worker"
```

Vite+ を使い、アプリがワークスペースの root にあるとき（root の `pnpm-workspace.yaml` にほかのパッケージも入っているとき）は、`vite.config.ts` に `defaultPackage: "."` を書く。Vite+ は設定ファイルを実行せずに読み、`build` などの設定が書いてあるかでアプリのパッケージを見分ける。build の設定が `honoPage` の中に移ると root がアプリに見えなくなり、`vp build` や `vp dev` が対象を選ばせて止まる。この判定はパッケージの側では直せない。

### vite.config.ts（Cloudflare の形）

`runtime: "cloudflare"` を渡し、`@cloudflare/vite-plugin` と並べる。ページは開発中から workerd の上で描くので、`cloudflare:workers` の `env` や Durable Object がそのまま動く。`entry` は書かない（Worker の入口は `cloudflare.config.ts` の `entrypoint`）。

```ts
import { honoPage } from "@ashunar0/hono-stack-page/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    honoPage({ runtime: "cloudflare", assets: ["src/client.ts", "src/apps/editor/editor.tsx", "src/styles.css"] }),
    cloudflare(),
  ],
});
```

| プラグイン | 動くとき | すること |
|---|---|---|
| 島 | いつも | Node の形と同じ |
| hono の重複の解消 | いつも | Node の形と同じ |
| assets | `vite build` | `assets` を client の環境にだけ、決まった名前で書き出す。`build.rollupOptions` に書くと Worker の環境の入口まで差し替わるため |
| 再読み込み | `vite dev` | Worker の側（client 以外の環境）のモジュールが変わったら、ページを再読み込みする。HTML は Worker が作るので、ブラウザ側の HMR だけでは画面が変わらない |

開発サーバー（`vite dev`）、ビルド（`vite build`）、ビルドしたものを手元で動かす（`vite preview`）、デプロイ（`cf deploy`）は `@cloudflare/vite-plugin` と cf CLI が受け持つ。静的書き出しはしない。

`@cloudflare/vite-plugin` は Worker が返す HTML に手を入れないので、Vite の HMR の client（`/@vite/client`）がページに入らない。レイアウトの `<head>` に `ViteClient` を置く（下の「ViteClient」）。

### プロジェクトの外の MDX

教材などの MDX を別のリポジトリ（プロジェクトの外）から読むと、MDX が足す `hono/jsx/jsx-runtime` の import を、MDX の隣から探して見つけられず、`vite build` が止まる。開発中は依存の事前バンドルのおかげで通るので、ビルドして初めて気づく。`honoPage` はどちらの形でも `resolve.dedupe: ["hono"]` を足し、プロジェクトの `hono` から探させている。

### 島

1 ファイルに部品 1 つ、default export で `*.island.tsx` に書く。起動の条件は `export const start` に書く（`load` / `idle` / `visible`、省略すると `load`）。

```tsx
import { signal } from "hono/jsx/signal";
import type { Start } from "@ashunar0/hono-stack-page";

export const start: Start = "visible";

export default function Counter({ initial }: { initial: number }) {
  const count = signal(initial);
  return <button onClick={() => count.value++}>{count}</button>;
}
```

ページでは普通の部品として import して使う。props は JSON にできる値だけで、関数や Date を渡すと描画のときにエラーになる。2 つの島で状態を共有するときは、別のファイルに置いた signal を両方から import する。

ブラウザ側の入口（`assets` に書いたもの）で島を起動する。glob は `/` から始まるパスで書く。

```ts
import { startIslands } from "@ashunar0/hono-stack-page/client";

void startIslands(import.meta.glob("/src/**/*.island.tsx"));
```

島の無いページに届く JS は、この入口（gzip で約 1.5 kB）だけ。Hono の DOM 用のランタイムは、島のあるページでだけ読み込む。

島をどの描画の仕組みで起動するかは `src/islands/render.ts` だけが知っている。React で起動する島を足すときは、ここで島ごとに振り分け、サーバー側の `src/islands/server.ts` で React の部品を HTML にする。

### React の画面

Hono 側と React 側で共有するのは、id と props の型だけ。どちらも使う側のファイル（例: `src/apps/workspace/props.ts`）に置く。

```ts
// props.ts
export type WorkspaceProps = { files: Files };
export const WORKSPACE_ID = "workspace";
```

Hono のページでは `ReactScreen` で置き場所を出す。children に渡したものはサーバーで HTML にし、`<template>` に入れて React 側に渡す。

```tsx
<ReactScreen<WorkspaceProps> id={WORKSPACE_ID} props={{ files }} src={assetUrl("src/apps/workspace/workspace.tsx")}>
  <Steps />
</ReactScreen>
```

置き場所の `<div>` には `style="display:contents"` が付いていて、箱を作らない。React の画面の一番外の要素が、`ReactScreen` の親の子としてレイアウトされる。親が flex や grid で高さが決まっていれば、React の画面は `flex: 1` や `height: 100%` でその高さに収まる（Astro の `astro-island` と同じ。島のタグ `hono-island` も同じ）。幅・余白・枠を付けたいときは、React の画面の一番外の要素に付けるか、`ReactScreen` を自分の要素で包んで付ける。置き場所の `<div>` に CSS を当てても、箱が無いので効かない。

```tsx
// 親の高さが決まっているレイアウト。.workspace（React の画面の一番外の要素）は、.frame の子として伸び縮みする
<div class="frame">{/* display: flex; flex-direction: column; height: 100dvh */}
  <ReactScreen<WorkspaceProps> id={WORKSPACE_ID} props={{ files }} src={assetUrl("src/apps/workspace/workspace.tsx")} />
</div>
// .workspace { flex: 1; min-height: 0; }
```

React 側の入口で起動する。`ServerHtml` は、受け取った HTML を React で管理せずに置く。

```tsx
import { mountReactScreen, ServerHtml } from "@ashunar0/hono-stack-page/react";

mountReactScreen<WorkspaceProps>(WORKSPACE_ID, (props, html) => (
  <Shell {...props} steps={<ServerHtml html={html} />} />
));
```

React の画面のディレクトリには `jsxImportSource: "react"` の tsconfig を置く（見本の `src/apps/workspace/tsconfig.json`）。React はこの画面にだけ届く。

入口の JS が CSS を import しているときは、`css` を付ける。ビルドすると、入口が import した CSS は `assets/<入口の名前>.css` に分かれて出るが、ページが読まないと当たらないため（開発中は JS が `<style>` を差し込むので、付けなくても当たって見える）。`css` を付けると、ビルドしたあとだけ `src` の `.js` を `.css` に替えた URL の `<link>` を出す。

```tsx
<ReactScreen<EditorProps> id={EDITOR_ID} props={props} src={assetUrl("src/apps/editor/editor.tsx")} css>
```

### assetUrl

ページから読む CSS と JS の URL。開発中は `/src/client.ts`（Vite が変換したもの）、ビルドしたあとは `/assets/client.js` を返す。`honoPage` の `assets` に書いたものと同じパスを渡す。

```tsx
<script type="module" src={assetUrl("src/client.ts")} />
```

### ViteClient

開発中だけ `<script type="module" src="/@vite/client">` を出し、ビルドしたあとは何も出さない。Cloudflare の形では、これが無いと、島も React の画面も無いページが再読み込みの知らせを受け取れない。Node の形でも置いてよい（`@hono/vite-dev-server` が差し込むものと同じ URL なので、1 回しか読まれない）。

```tsx
<head>
  <ViteClient />
  <link rel="stylesheet" href={assetUrl("src/styles.css")} />
</head>
```

### 開発サーバーの再読み込み（Node の形）

`@hono/vite-dev-server` 0.26.1 と Vite+ 1.4.0 の組み合わせでは、サーバーだけで使うファイル（画面など）を編集しても、ページが再読み込みされない。既定の `handleHotUpdate` が見る `mod.ssrModule` が、呼ばれた時点で空になっているため。`honoPage` はこれを差し替えている。差し替えた判定は、ブラウザのモジュールグラフに id のある項目があるファイルだけを「ブラウザが読んでいる」とみなす。Tailwind v4 の Vite プラグインは、クラスを拾うために読む tsx を CSS の依存（id の無い項目）としてグラフに入れるので、それは数えない。自分の `handleHotUpdate` を使うときは `devServer.handleHotUpdate` に渡す。

## フォルダ

機能ごとに分けてあり、育ったらフォルダごと別のパッケージに切り出せる。フォルダをまたぐ import は `shared/` だけ。

| フォルダ | 中身 |
|---|---|
| `src/islands/` | 島。Vite のプラグイン（`plugin.js`）、サーバーで包む（`server.ts`）、ブラウザで探して起動する（`client.ts`）、起動の描画の仕組み（`render.ts`） |
| `src/react-screen/` | React の画面。置き場所を出す Hono の部品（`server.tsx`）、起動する React 側（`client.tsx`） |
| `src/ssg/` | 静的書き出しと Worker のビルド、描画に失敗したらビルドを止める `failOnError` |
| `src/dev-server/` | 開発サーバーの再読み込み（Node の形の修正と、Cloudflare の形の `hotUpdate`）、`ViteClient` |
| `src/assets/` | 書き出す名前（`plugin.js`。Node の形と Cloudflare の形）と URL（`url.ts`） |
| `src/shared/` | 島と React の画面が使う、JSON にできるかの検査 |

`vite.config.ts` から読むファイル（`*.js` と `vite.d.ts`）は JS で書いている。理由はリポジトリの README の「パッケージの書き方」。

## 開発

```sh
pnpm check   # 型チェック
pnpm test    # テスト
```

見本アプリでの確かめ方は `examples/page/README.md` と `examples/cloudflare/README.md`。
