# @ashunar0/hono-stack-page

Hono でページを作るためのパッケージ。アイランド、React の画面、Vite の設定（開発サーバー、静的サイト生成、Worker のビルド）をまとめている。Vite の設定は、次の 2 つの構成から選ぶ。

- **Node.js 構成**: ページを Node.js でレンダリングし、静的サイトを生成する
- **Cloudflare 構成**: `@cloudflare/vite-plugin` と併用し、開発中から workerd でレンダリングする

## 概要

- **機能**
  - Hono JSX のページに、ブラウザで動作する UI を組み込む。フォームやタブなどの小さなコンポーネントは Hono JSX のアイランド、エディタなど画面の大部分を占めるアプリは React の画面として作る
  - 静的サイト生成（SSG）と、リクエストごとのレンダリング（SSR）を同じアプリで併用できる
  - レンダリングに失敗したページがあると、ビルドを中断する
- **開発の背景**: Astro のアイランド（`client:visible` など）、React インテグレーション、SSG と SSR の併用を、Hono でも使えるようにするため。asahi がローカルで試作した hono-islands（GitHub では未公開）と、ashunar0-site-hono の `vite.config.ts` をもとにしている
- **対象外**
  - Markdown と MDX の処理（`@ashunar0/hono-stack-content` で扱う）
  - ルーティングとレイアウト（利用側が Hono で実装する）
  - React で動作する小さなアイランド（現在は未対応。追加方法は「アイランド」を参照）
  - Cloudflare Workers 以外に向けた SSR のビルド
  - Cloudflare 構成での開発サーバー、ビルド、プレビュー、Worker の設定（`@cloudflare/vite-plugin` と `cloudflare.config.ts` で行う）

## エントリーポイント

実行環境ごとにエントリーポイントを分けている。公開している API は次の表のものだけ。

| エントリーポイント | 実行環境 | エクスポート |
|---|---|---|
| `@ashunar0/hono-stack-page` | サーバー（Hono JSX のページ） | `ReactScreen`、`assetUrl`、`ViteClient`、`Styles`、型 `Start` |
| `@ashunar0/hono-stack-page/client` | ブラウザ（すべてのページ） | `startIslands`、型 `IslandModules` |
| `@ashunar0/hono-stack-page/react` | ブラウザ（React の画面があるページ） | `mountReactScreen`、`ServerHtml` |
| `@ashunar0/hono-stack-page/vite` | `vite.config.ts` | `honoPage`、型 `HonoPageOptions`・`HonoPageNodeOptions`・`HonoPageCloudflareOptions` |

## 使い方

サンプルアプリは `examples/page`（Node.js 構成）と `examples/cloudflare`（Cloudflare 構成）にある。

### vite.config.ts（Node.js 構成）

開発中も静的サイト生成でも、ページを Node.js でレンダリングする。`@hono/vite-dev-server` と `@hono/vite-ssg` が必要なので、利用側でインストールする。Cloudflare 構成では不要なため、optional な peerDependencies にしている。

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
      // ページで読み込む CSS と JS。ページ側では assetUrl に同じパスを渡す
      assets: ["src/client.ts", "src/apps/workspace/workspace.tsx", "src/styles.css"],
    }),
  ],
});
```

`honoPage` が返すプラグインは次のとおり。

| プラグイン | 実行タイミング | 処理内容 |
|---|---|---|
| アイランド | 常時 | サーバーで `*.island.tsx` を import すると、アイランドのタグでラップしたコンポーネントに置き換える |
| hono の重複解消 | 常時 | `resolve.dedupe: ["hono"]` を設定する（「プロジェクト外の MDX」を参照） |
| 依存の事前バンドル | `vite dev` | アイランドと React の画面が使う依存を、起動時に事前バンドルする（「依存の事前バンドル」を参照） |
| コンポーネントの CSS | `collectCss: true` を指定したとき | コンポーネントが import した CSS を集め、ページごとに `Styles` で読み込む（「コンポーネントの CSS」を参照）。`vite build` では、CSS を調べるために、サーバー側のビルドを 1 回追加で実行する |
| assets | `vite build` | `assets` のファイルを `assets/<ファイル名>` という固定の名前で出力する |
| 開発サーバー | `vite dev` | `@hono/vite-dev-server` を起動する。サーバーだけで使うファイルを変更すると、ページを再読み込みする（「開発サーバーの再読み込み」を参照） |
| 静的サイト生成 | `vite build` | `@hono/vite-ssg` を実行する。`disableSSG()` を付けたルートは出力しない。レンダリングに失敗した（ステータスが 500 の）ページがあると、ビルドを中断する |
| SSG 用サーバーの初期化 | `vite build` | `@hono/vite-ssg` が内部で作る開発サーバーで、プラグインの `buildStart` を実行する（「CSS を import するアイランド」を参照） |
| Worker | `vite build --ssr <entry>` | `disableSSG()` を付けたルートをリクエストごとにレンダリングする Cloudflare Worker をビルドする。依存関係もすべて 1 ファイルにバンドルする |

静的サイト生成だけなら、`vite build` のみでよい。リクエストごとにレンダリングするルートがある場合は、同じエントリーポイントを 2 回ビルドし、wrangler の `assets` に 1 回目の出力先を指定する。dist にファイルがある URL ではそのファイルが返り、ファイルがない URL だけを Worker が処理する。

```json
"build": "vite build && vite build --ssr src/index.ts --outDir dist-worker"
```

#### Vite+ を使う場合

アプリがワークスペースのルートにあり、ルートの `pnpm-workspace.yaml` にほかのパッケージも含まれている場合は、`vite.config.ts` に `defaultPackage: "."` を指定する。

Vite+ は設定ファイルを実行せずに解析し、`build` などの設定の有無でアプリのパッケージを判定する。ビルドの設定が `honoPage` の中にあるとルートがアプリと判定されず、`vp build` や `vp dev` が対象パッケージの選択待ちで止まる。この判定は、`honoPage` 側では変更できない。

### vite.config.ts（Cloudflare 構成）

`runtime: "cloudflare"` を指定し、`@cloudflare/vite-plugin` と併用する。開発中からページを workerd でレンダリングするので、`cloudflare:workers` の `env` や Durable Object がそのまま動作する。Worker のエントリーポイントは `cloudflare.config.ts` の `entrypoint` で指定するため、`entry` は不要。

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

| プラグイン | 実行タイミング | 処理内容 |
|---|---|---|
| アイランド | 常時 | Node.js 構成と同じ |
| hono の重複解消 | 常時 | Node.js 構成と同じ |
| 依存の事前バンドル | `vite dev` | Node.js 構成と同じ |
| コンポーネントの CSS | `collectCss: true` を指定したとき | Node.js 構成と同じ。サーバー側のビルドは、Worker を先にビルドする場合は追加しない |
| assets | `vite build` | `assets` のファイルを、client 環境にだけ固定の名前で出力する。`build.rollupOptions` に書くと、Worker 環境のエントリーポイントまで置き換わるため |
| 再読み込み | `vite dev` | Worker 側（client 以外の環境）のモジュールが変更されると、ページを再読み込みする。HTML は Worker が生成するため、ブラウザ側の HMR だけでは画面に反映されない |

開発サーバー（`vite dev`）、ビルド（`vite build`）、ビルド結果のローカル実行（`vite preview`）、デプロイ（`cf deploy`）には、`@cloudflare/vite-plugin` と cf CLI の機能を使う。静的サイト生成には対応していない。

`@cloudflare/vite-plugin` は Worker が返す HTML を変更しないため、Vite の HMR クライアント（`/@vite/client`）がページに挿入されない。レイアウトの `<head>` に `ViteClient` を追加する（「ViteClient」を参照）。

### プロジェクト外の MDX

教材などの MDX を別のリポジトリ（プロジェクトの外）から読み込むと、`vite build` が失敗することがある。MDX に追加される `hono/jsx/jsx-runtime` の import が、MDX ファイルのある場所を起点に解決され、見つからないため。開発中は依存関係の事前バンドルによって解決できるので、ビルドするまで気づきにくい。

`honoPage` はどちらの構成でも `resolve.dedupe: ["hono"]` を追加し、プロジェクトの `hono` を参照させている。

### 依存の事前バンドル

`honoPage` は、開発サーバーの `optimizeDeps` に次の設定を追加する。アイランドが使う依存を、利用側で `optimizeDeps.include` に書く必要はない。

| 設定 | 追加する値 | 目的 |
|---|---|---|
| `entries` | `assets` に指定したファイル | `import.meta.glob` で読み込むアイランドまでたどり、使っている依存を起動時にすべて見つける |
| `include` | `hono/jsx`、`hono/jsx/dom`、`hono/jsx/jsx-dev-runtime`、`hono/jsx/signal` | 開発サーバーの起動後に最初のアイランドを追加しても、`hono/jsx` が二重に読み込まれないようにする |

Vite は `index.html` か `input` をもとに依存を探すが、開発中の `honoPage` にはどちらもない。この設定がないと、最初のページを表示している途中で事前バンドルがやり直される。その際、`@ashunar0/hono-stack-page/client` のチャンクに含まれる `hono/jsx/dom` が変わっても、Vite 8.4.4 はページを再読み込みしない。古い `hono/jsx/dom` と新しい `hono/jsx/signal` が混在し、エラーが出ないままアイランドの文字が消える。開発サーバーが古いファイルを返し続けるため、手動で再読み込みしても直らず、開発サーバーの再起動が必要になる。

利用側で `optimizeDeps` を設定した場合の扱いは次のとおり。

- `entries` と `include`: 利用側の値に追加する
- `exclude`: 指定された依存は `include` に追加しない
- `noDiscovery: true`: 何も追加しない

`entries` を設定すると、Vite は `index.html` から依存を探さなくなる。`assets` 以外にも依存を探すファイルがある場合は、`optimizeDeps.entries` に追加する。

### アイランド

`*.island.tsx` に、1 ファイルにつき 1 つのコンポーネントを default export で書く。起動条件は `export const start` で指定する（`load` / `idle` / `visible`。省略時は `load`）。

```tsx
import { signal } from "hono/jsx/signal";
import type { Start } from "@ashunar0/hono-stack-page";

export const start: Start = "visible";

export default function Counter({ initial }: { initial: number }) {
  const count = signal(initial);
  return <button onClick={() => count.value++}>{count}</button>;
}
```

ページでは、通常のコンポーネントと同じように import して使う。props に渡せるのは JSON にシリアライズできる値と Date で、関数や Map などを渡すとレンダリング時にエラーになる。Date は `{ "$date": ISO 8601 の文字列 }` として HTML に埋め込まれ、ブラウザで Date に戻る（配列やオブジェクトの中にあっても戻る）。そのため、Invalid Date と、`$date` というキーを持つオブジェクトも渡せない。2 つのアイランドで状態を共有する場合は、別ファイルに定義した signal を両方から import する。

アイランドは、ブラウザ側のエントリーポイント（`assets` に指定したファイル）で起動する。glob は `/` から始まるパスで書く。

```ts
import { startIslands } from "@ashunar0/hono-stack-page/client";

void startIslands(import.meta.glob("/src/**/*.island.tsx"));
```

アイランドのないページで読み込まれる JS は、このエントリーポイント（gzip で約 1.5 kB）だけ。Hono の DOM 用ランタイムは、アイランドのあるページでだけ読み込む。

アイランドのレンダラーを指定しているのは `src/islands/render.ts` だけ。React で動作するアイランドを追加する場合は、このファイルでアイランドごとにレンダラーを切り替え、サーバー側の `src/islands/server.ts` で React コンポーネントを HTML にレンダリングする。

#### CSS を import するアイランド

アイランドのファイルで CSS や CSS Modules を import できる。ビルド後の CSS は、アイランドの JS と一緒に読み込まれる。ページの HTML に `<link>` は出力されないので、アイランドが起動するまでスタイルは適用されない。最初の表示から必要なスタイルは、`assets` に指定した CSS に書くか、「コンポーネントの CSS」の `collectCss` を使う。

Node.js 構成では、`@hono/vite-ssg` 0.3.3 が内部で開発サーバーを作り、ページをレンダリングする。このサーバーではプラグインの `buildStart` が実行されないため、そのままだと、サーバー側で CSS を import した時点で Vite の CSS の処理がエラーになり、`vite build` が失敗する。`honoPage` は、このサーバーで `buildStart` を実行してからレンダリングさせている。

#### 開発中だけ使うアイランド

開発用のログイン切り替えなど、開発中だけ使うアイランドも、`startIslands` に渡す glob に含まれていると、`vite build` で JS と CSS が本番の assets に出力される。ファイル名を `*.dev.island.tsx` にして、開発中だけ読み込む。

```ts
import { startIslands } from "@ashunar0/hono-stack-page/client";

const islands = import.meta.glob(["/src/**/*.island.tsx", "!/src/**/*.dev.island.tsx"]);
const devIslands = import.meta.env.DEV ? import.meta.glob("/src/**/*.dev.island.tsx") : {};

void startIslands({ ...islands, ...devIslands });
```

ページ側でも、開発中だけレンダリングする。この条件がないと、本番のページに起動しないアイランドが表示され、ブラウザでエラーになる。

```tsx
{import.meta.env.DEV && <DevLogin />}
```

### React の画面

Hono 側と React 側で共有するのは、id と props の型だけ。どちらも利用側のファイル（例: `src/apps/workspace/props.ts`）に定義する。

```ts
// props.ts
export type WorkspaceProps = { files: Files };
export const WORKSPACE_ID = "workspace";
```

Hono のページには、`ReactScreen` でマウント先の要素を出力する。props に渡せる値はアイランドと同じで、Date も React 側で Date として受け取れる。children はサーバーで HTML にレンダリングされ、`<template>` に入れて React 側に渡される。

```tsx
<ReactScreen<WorkspaceProps> id={WORKSPACE_ID} props={{ files }} src={assetUrl("src/apps/workspace/workspace.tsx")}>
  <Steps />
</ReactScreen>
```

React 側のエントリーポイントで画面をマウントする。`ServerHtml` は、受け取った HTML を React の管理対象にせずに表示するコンポーネント。

```tsx
import { mountReactScreen, ServerHtml } from "@ashunar0/hono-stack-page/react";

mountReactScreen<WorkspaceProps>(WORKSPACE_ID, (props, html) => (
  <Shell {...props} steps={<ServerHtml html={html} />} />
));
```

React の画面のディレクトリには、`jsxImportSource: "react"` を設定した tsconfig を置く（例: `examples/page` の `src/apps/workspace/tsconfig.json`）。React は、React の画面があるページでだけ読み込まれる。

#### レイアウト

マウント先の `<div>` には `style="display:contents"` が付いていて、ボックスを生成しない。そのため、React の画面のルート要素は、`ReactScreen` の親要素の子としてレイアウトされる。親要素が flex や grid で高さが決まっていれば、`flex: 1` や `height: 100%` でその高さに収まる。アイランドのタグ `hono-island` も同じ仕組みで、Astro の `astro-island` と同じ挙動になる。

幅、余白、枠線を指定するときは、React の画面のルート要素にスタイルを当てるか、`ReactScreen` を別の要素でラップする。マウント先の `<div>` はボックスを生成しないので、これらの CSS を当てても反映されない。

```tsx
// 親要素の高さが決まっているレイアウト。.workspace（React の画面のルート要素）は、.frame の子として伸縮する
<div class="frame">{/* display: flex; flex-direction: column; height: 100dvh */}
  <ReactScreen<WorkspaceProps> id={WORKSPACE_ID} props={{ files }} src={assetUrl("src/apps/workspace/workspace.tsx")} />
</div>
// .workspace { flex: 1; min-height: 0; }
```

#### CSS の読み込み

エントリーポイントの JS で CSS を import している場合は、`css` を指定する。

```tsx
<ReactScreen<EditorProps> id={EDITOR_ID} props={props} src={assetUrl("src/apps/editor/editor.tsx")} css>
```

ビルドすると、import した CSS は `assets/<エントリーポイント名>.css` に分割され、ページから読み込まないと適用されない。`css` を指定すると、ビルド後に限り、`src` の `.js` を `.css` に置き換えた URL の `<link>` を出力する。開発中は JS が `<style>` を挿入するため、`css` がなくてもスタイルが適用される点に注意。

`collectCss: true` を指定している場合、`css` は不要。

### コンポーネントの CSS

`honoPage` に `collectCss: true` を指定し、レイアウトの `<head>` に `Styles` を置くと、コンポーネントで CSS を import するだけで、ページの最初の HTML から CSS が読み込まれる。サーバーだけでレンダリングするコンポーネント、アイランド、React の画面のどれでも同じように使える。CSS Modules にも対応している。

```ts
honoPage({ entry: "src/index.ts", collectCss: true, assets: ["src/client.ts", "src/styles.css"] })
```

```tsx
<head>
  <Styles />
  <link rel="stylesheet" href={assetUrl("src/styles.css")} />
</head>
```

```tsx
import "./card.css";

export const Card = ({ children }: PropsWithChildren) => <div class="card">{children}</div>;
```

- 読み込まれるのは、そのページで使うコンポーネントの CSS だけ。コンポーネントが別のコンポーネントを import していれば、その CSS も含む（条件によって表示しない場合も含む）
- 順番は import した順で、依存先が先になる。レイヤーの順番を宣言する CSS は、エントリーポイントのファイルの先頭で import する。そのファイルに JSX を書いていなければ、全ページの先頭で読み込まれる
- 4 KB 未満の CSS は `<style>` で HTML に埋め込む。基準は Vite の `build.assetsInlineLimit` で変更できる
- CSP で `style-src` を制限している場合は、`<Styles nonce={nonce} />` で nonce を渡すか、`build.assetsInlineLimit: 0` で埋め込みを無効にする
- Node.js 構成では、`vite build --ssr` の前に `vite build` を実行する

次の場合は、使うコンポーネントを特定できないため、CSS を多めに読み込む。

| 場合 | 読み込む CSS |
|---|---|
| `jsxRenderer` を使わず、`c.html()` でページを返す | 集めた CSS すべて |
| JSX もコンポーネントもないファイルが、CSS を import している | 全ページで読み込む |
| ルートのファイルで CSS を直接 import している、またはコンポーネントを props で渡している（`<Lesson Content={Content} />`） | その CSS を、同じファイルに書いたすべてのルートで読み込む |
| ルートのファイルで、`hono/html` の `html` や `raw` を使っている | そのファイルが import した CSS を、全ページで読み込む |

次の場合は、CSS が読み込まれない。

- データベースに保存した HTML など、文字列になっている HTML の中のクラス。表示するコンポーネントで CSS を import する
- Node.js 構成で、CSS を import している npm パッケージ。`ssr.noExternal` にパッケージ名を追加する

### assetUrl

ページで読み込む CSS と JS の URL を返す。開発中は `/src/client.ts`（Vite が変換したファイル）、ビルド後は `/assets/client.js` になる。`honoPage` の `assets` に指定したパスと同じものを渡す。

```tsx
<script type="module" src={assetUrl("src/client.ts")} />
```

### ViteClient

開発中だけ `<script type="module" src="/@vite/client">` を出力し、ビルド後は何も出力しない。

Cloudflare 構成で `ViteClient` を使わないと、アイランドも React の画面もないページが再読み込みの通知を受け取れない。Node.js 構成で使っても問題はない。`@hono/vite-dev-server` が挿入するスクリプトと同じ URL なので、読み込みは 1 回だけになる。

```tsx
<head>
  <ViteClient />
  <link rel="stylesheet" href={assetUrl("src/styles.css")} />
</head>
```

### 開発サーバーの再読み込み（Node.js 構成）

`@hono/vite-dev-server` 0.26.1 と Vite+ 1.4.0 の組み合わせでは、サーバーだけで使うファイル（ページなど）を編集しても、ページが再読み込みされない。デフォルトの `handleHotUpdate` が参照する `mod.ssrModule` が、呼び出し時点で空になっているため。

`honoPage` は、この `handleHotUpdate` を独自の実装に置き換えている。ブラウザのモジュールグラフに id を持つモジュールがあるファイルだけを、「ブラウザで読み込まれている」と判定する。Tailwind CSS v4 の Vite プラグインは、クラスを検出するために読み込んだ tsx を、id のない CSS の依存としてモジュールグラフに追加するので、これは判定から除外する。

独自の `handleHotUpdate` を使う場合は、`devServer.handleHotUpdate` に渡す。

## ディレクトリ構成

機能ごとにディレクトリを分けていて、規模が大きくなったらディレクトリ単位で別パッケージに切り出せる。ディレクトリをまたぐ import は `shared/` からのみ許可する。

| ディレクトリ | 内容 |
|---|---|
| `src/islands/` | アイランド。Vite プラグイン（`plugin.js`）、サーバーでのラップ（`server.ts`）、ブラウザでの検出と起動（`client.ts`）、レンダラー（`render.ts`） |
| `src/react-screen/` | React の画面。マウント先を出力する Hono コンポーネント（`server.tsx`）、React 側のマウント処理（`client.tsx`） |
| `src/ssg/` | 静的サイト生成と Worker のビルド、SSG 用サーバーの初期化、レンダリングの失敗時にビルドを中断する `failOnError` |
| `src/dev-server/` | 開発サーバーの再読み込み（Node.js 構成の `handleHotUpdate` と Cloudflare 構成の `hotUpdate`）、依存の事前バンドル（`deps.js`）、`ViteClient` |
| `src/styles/` | コンポーネントの CSS。import の解析（`inspect.js`、`graph.js`）、Vite プラグイン（`plugin.js`）、ページへの出力（`runtime.ts`）。`collectCss` を指定したときの `ReactScreen` は、`src/react-screen-with-styles.tsx` に置いている |
| `src/assets/` | 出力ファイル名（`plugin.js`。両方の構成に対応）と URL（`url.ts`） |
| `src/shared/` | アイランドと React の画面で共用する、props の JSON への変換（検証と Date の受け渡し）と復元 |

`vite.config.ts` から読み込まれるファイルは JavaScript（`*.js`）で書き、型定義は `vite.d.ts` に置いている。理由は、リポジトリの README の「パッケージの実装ルール」を参照。

## 開発

```sh
pnpm check   # 型チェック
pnpm test    # テスト
```

サンプルアプリでの動作確認については、`examples/page/README.md` と `examples/cloudflare/README.md` を参照。
