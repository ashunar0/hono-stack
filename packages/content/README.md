# @ashunar0/hono-stack-content

Markdown（`.md`）と MDX を HTML に変換する remark / rehype プラグインのセット。

- **機能**
  - `.md` を HTML と見出しの一覧に変換する
  - MDX 向けに、同じプラグインのセットを `@mdx-js/rollup` の設定として提供する
  - シンタックスハイライト（Shiki）、見出しの id と目次用の一覧の生成、frontmatter の解析、検索用のプレーンテキストの抽出、MDX の `export const meta` の検証を行う
- **開発の背景**: ashunar0-site、gs-textbook、hono-islands が、Markdown の処理、シンタックスハイライト、見出しの抽出をそれぞれ別の方法で実装していたため。実装を 1 か所に統一し、`.md` と MDX で同じ結果を出力する。`@astrojs/markdown-remark` 7.2.2 から必要な部分だけをコピーしているので、出力は Astro 版と同じ HTML になる
- **対象外**
  - ファイルの読み込み（読み込み元は利用側で決める）
  - リンク先の OGP の取得と画像の変換（関数を引数で受け取る）
  - CSS と、コピーボタンや目次の現在位置の表示など、ブラウザで動作する処理
  - Prism と、Astro の画像最適化（`astro:assets`）

## エントリーポイント

| エントリーポイント | 内容 | 実装 |
|---|---|---|
| `./config` | vite.config.ts などの設定ファイルで使うもの（`mdxOptions`、プラグイン、プラグインのセット） | JavaScript（型は JSDoc で書き、エントリーポイントの型定義は `config.d.ts` を手書き） |
| `.` | アプリのコードで使うもの（`createMarkdownProcessor`、`readMdxModules` など） | TypeScript |
| `./hono` | Hono JSX が必要なもの（`contentPart`） | TypeScript |
| `./line-marks` | 行のマーカーだけを Worker やブラウザのコードで使うもの（`lineMarks`、`LINE_MARK`）。Shiki を読み込まないので、バンドルが大きくならない | JavaScript（型定義は `line-marks.d.ts` を手書き） |

Vite は vite.config.ts が import するパッケージを変換せずに Node.js に読み込ませるため、`./config` とその依存ファイルは JavaScript で書いている。`./hono` 以外は Hono に依存しない。

## インストール

```sh
pnpm add "github:ashunar0/hono-stack#<タグ>&path:/packages/content"
```

`valibot` は peerDependencies なので、あわせてインストールする。`./hono` を使う場合は `hono` も必要。

## 使い方

### .md の変換

```ts
import { createMarkdownProcessor, parseFrontmatter } from "@ashunar0/hono-stack-content";
import { lineMarks } from "@ashunar0/hono-stack-content/config";

const processor = createMarkdownProcessor({
  shiki: { theme: "github-dark", transformers: [lineMarks] },
});

const { frontmatter, content } = parseFrontmatter(source);
const { html, headings } = await processor.render(content);
// headings: [{ depth: 2, slug: "はじめに", text: "はじめに" }, ...]
```

処理の順序は Astro と同じ。

remark-parse → GFM → smartypants → `remarkPlugins` → remark-rehype → Shiki → `rehypePlugins` → 見出しの id → rehype-raw → 出力

### MDX の設定

`.md` と同じ設定を `mdxOptions()` に渡し、その戻り値を `@mdx-js/rollup`（または `@mdx-js/mdx` の `compile`）に渡す。

```ts
// vite.config.ts
import mdx from "@mdx-js/rollup";
import { mdxOptions } from "@ashunar0/hono-stack-content/config";

mdx({ jsxImportSource: "hono/jsx", ...mdxOptions({ shiki: { theme: "github-dark" } }) });
```

MDX のモジュールは、`default`（本文）、`meta`（MDX に書いた `export const meta`）、`headings`（見出しの一覧）をエクスポートする。

`mdxOptions` には、`.md` と共通の設定のほかに、MDX 専用の設定が 2 つある。どちらもデフォルトは無効。

| 設定 | 内容 |
|---|---|
| `frontmatter: true` | ファイル先頭の YAML の frontmatter（`---`）を `export const meta` に変換する（`remark-frontmatter` と `remark-mdx-frontmatter` を使用） |
| `importImages: true` | 相対パスの画像（`![](media/a.webp)`。`./` は省略可）を import に変換し、Vite のアセットとして扱う |

```ts
mdx({ jsxImportSource: "hono/jsx", ...mdxOptions({ frontmatter: true, importImages: true }) });
```

#### frontmatter

YAML は、`.md` の `parseFrontmatter` と同じ js-yaml で解析するため、日付は `Date` になる。frontmatter がないファイルの `meta` は `undefined` になる。

#### importImages

- ビルドすると、画像は `assets/<名前>-<ハッシュ>.webp` に出力され、`src` はその URL になる。4 KB 未満の画像は、Vite が `data:` URL として埋め込む
- `/` で始まるパスと URL は変換しない
- 画像には `loading="lazy"` と `decoding="async"`、ファイルから取得した `width` と `height` を付ける。対応形式は webp、png、jpeg、gif、avif、svg（svg は `width`・`height` または `viewBox` から取得）。サイズを取得できない画像には `width` と `height` を付けない
- `rehypePlugins` で先に付けた属性がある場合は、その値を優先する
- MDX がプロジェクトの外にある場合は、開発サーバーが画像を配信できるように、`server.fs.allow` に MDX のディレクトリを追加する

動作確認は、`@ashunar0/hono-stack-page` の Cloudflare 構成（`examples/cloudflare`）で行った。Worker 側で import した画像は、`@cloudflare/vite-plugin` が client の出力先に移動する。Node.js 構成（静的サイト生成）では未確認。

### MDX の読み込みと検証

```ts
import * as v from "valibot";
import { readMdxModules } from "@ashunar0/hono-stack-content";
import type { MdxContent } from "@ashunar0/hono-stack-content/hono";

const lessons = readMdxModules(
  import.meta.glob<{ default: MdxContent; meta: unknown }>("./lessons/*.mdx", { eager: true }),
  v.object({ title: v.string() }),
);
// [{ slug: "intro", meta: { title: "..." }, headings: [...], Content }]
```

MDX を遅延読み込みする（glob に `eager` を付けない）場合は、`readMdxModule` で 1 ファイルずつ検証する。`path` には glob のキーを渡す。この値はエラーメッセージと slug に使われる。

```ts
import { type MdxModule, readMdxModule } from "@ashunar0/hono-stack-content";

const modules = import.meta.glob<MdxModule<MdxContent>>("./lessons/*.mdx");
const lesson = readMdxModule(path, await modules[path](), v.object({ title: v.string() }));
```

### MDX コンポーネントの props の検証（Hono JSX）

```ts
import { contentPart } from "@ashunar0/hono-stack-content/hono";

export const Note = contentPart("Note", v.object({ type: v.picklist(["info", "warn"]) }), NoteView);
// MDX に <Note type="danger" /> と書くと、サーバーでのレンダリング時に例外をスローする
```

### プラグイン

`./config` から import し、`remarkPlugins` / `rehypePlugins` に渡す。`.md` と MDX のどちらでも使える。

```ts
createMarkdownProcessor({
  remarkPlugins: [[remarkLinkCard, { previewLink }], remarkFigure],
  rehypePlugins: [[rehypeLocalImage, { resolveImage }]],
});
```

| プラグイン | 処理内容 |
|---|---|
| `remarkLinkCard` | URL だけの段落を `a.link-card` に、X の投稿の URL を `div.tweet-embed` に変換する。カードの内容は `previewLink(url)` の戻り値で決まり、`undefined` を返すと通常のリンクのままになる |
| `remarkFigure` | title の付いた単独の画像（`![alt](./a.png "キャプション")`）を `figure` と `figcaption` に変換する |
| `rehypeLocalImage` | 相対パスの画像の `src` を `resolveImage(src)` が返す URL に置き換え、`width`、`height`、`loading="lazy"` を付ける |
| `lineMarks`（Shiki の transformer） | 行末に `// [!code ++]` がある行に `diff add`、`// [!code highlight]` がある行に `highlighted` の class を付け、マーカーのコメントを削除する |

## API 一覧

### `./config`（`src/config.js`、型定義は `src/config.d.ts`）

| 名前 | 内容 |
|---|---|
| `mdxOptions` | MDX の compile に渡す設定を生成する |
| `contentPlugins` | remark-rehype の前後に実行するプラグインのセット。`createMarkdownProcessor` と `mdxOptions` が内部で使う |
| `remarkLinkCard`・`remarkFigure`・`rehypeLocalImage`・`lineMarks` | 「プラグイン」を参照 |
| 型 | `ContentPluginOptions`、`ContentPlugins`、`MarkdownHeading`、`ShikiConfig`、`MdxOptions`、`MdxContentOptions`、`MdxOnlyOptions`、`LinkCardOptions`、`LinkCardClassNames`、`LinkPreview`、`LocalImageOptions`、`ResolvedImage` |

### `./line-marks`（`src/line-marks.js`、型定義は `src/line-marks.d.ts`）

| 名前 | 内容 |
|---|---|
| `lineMarks` | `./config` の `lineMarks` と同じもの |
| `LINE_MARK` | 行末のマーカーに一致する正規表現。1 つ目のグループは `++` か `highlight` |

### `.`（`src/index.ts`）

| 名前 | 内容 |
|---|---|
| `createMarkdownProcessor` | `.md` を HTML と見出しの一覧に変換するプロセッサーを作成する |
| `readMdxModules` | `import.meta.glob` で読み込んだ MDX の meta を検証し、slug、見出しとあわせて返す |
| `readMdxModule` | 1 つの MDX モジュールを `readMdxModules` と同じ方法で検証する（遅延読み込み用） |
| `parseFrontmatter` | YAML（`---`）または TOML（`+++`）の frontmatter と本文を分離する |
| `toPlainText` | Markdown から記号、タグ、そのまま書かれた URL を除いたテキストを抽出する（検索インデックス用） |
| 型 | `MarkdownProcessor`、`MarkdownProcessorOptions`、`MarkdownRenderResult`、`MdxModule`、`MdxEntry`、`ParseFrontmatterOptions`、`ParseFrontmatterResult`、`ContentPluginOptions` と `MarkdownHeading`（`./config` と同じもの） |

### `./hono`（`src/hono/index.ts`）

| 名前 | 内容 |
|---|---|
| `contentPart` | MDX で使うコンポーネントに、Valibot による props の検証を追加する |
| `MdxContent`（型） | MDX の本文コンポーネントの型（Hono JSX） |

## ディレクトリ構成

機能ごとにディレクトリを分けている。依存は次の表の方向に限定しているので、ディレクトリ単位で別パッケージに切り出せる。

| ディレクトリ | 内容 | 依存先 |
|---|---|---|
| `markdown/` | プラグインの実行順（`pipeline.js`）、見出し（`headings.js`）、`.md` の変換（`processor.ts`）、frontmatter、プレーンテキスト | `shiki/`。`processor.ts` は `config` 経由で `pipeline.js` を読み込む |
| `mdx/` | MDX の設定（`options.js`）、見出しの export（`export-headings.js`）、相対パスの画像の import（`import-images.js`）、meta の検証（`modules.ts`） | `markdown/` |
| `shiki/` | Shiki の読み込み、コードブロックのシンタックスハイライト、行のマーカー（すべて JavaScript） | なし |
| `plugins/` | リンクカード、figure、相対パスの画像（すべて JavaScript） | なし |
| `hono/` | Hono JSX に依存するもの | なし |

`.js` のファイルは、`config.js` と `line-marks.js` から直接または間接的に import されるもの。`config.d.ts`・`line-marks.d.ts` と JSDoc の型が一致していることは、`test/config-types.ts` の型チェックで確認している。

## Astro 版との違い

- Prism、画像の収集（`remark-collect-images`・`rehype-images`）、プラグインを文字列で指定して読み込む機能、ベンチマーク用の分岐は含まない。画像の収集は vfile に path がないと何もしないため、ashunar0-site の出力には影響しない
- Shiki の正規表現エンジンは、Node.js 用だけを読み込む（Cloudflare Workers 用への切り替えには非対応）。シンタックスハイライトはビルド時に実行する前提
- MDX の見出しに書いた `{frontmatter.x}` を、frontmatter の値に置き換える処理はない。見出しに式を書くと、目次と id には式の文字列がそのまま入る（`{1 + 1}` なら `1 + 1`）。そのため、**MDX の見出しには式を書かない**（2026-12-17 に決定）
- JSX で書いた見出し（`<h2>`）は、MDX では目次に含まれない（Astro の MDX と同じ）

コピーしたファイルの先頭には、コピー元のファイルと変更点を記載している。

## 開発

```sh
pnpm check          # 型チェック（JavaScript は checkJs で JSDoc の型を検証）
pnpm test           # テスト
pnpm verify:astro   # Astro 版との出力の比較
```

`verify:astro` は、`posts/` と `talks/` のすべての Markdown について、サイトの処理（コピー元の `@astrojs/markdown-remark`）とこのパッケージで、HTML、見出し、プレーンテキスト、frontmatter が一致するかを確認する。

比較には、ローカルにある次の 2 つのリポジトリを使う。どちらかがない場合は、比較をスキップする。

| リポジトリ | 環境変数 | デフォルトのパス |
|---|---|---|
| ashunar0-site-hono | `SITE_DIR` | `~/dev/prd/ashunar0-site-hono` |
| ashunar0-content | `CONTENT_DIR` | `~/dev/prd/ashunar0-content` |

リンクカードの内容と画像のサイズは、固定値を返す関数を両方に渡して条件をそろえている。

## ライセンス

`src/markdown/` と `src/shiki/` の一部は、`@astrojs/markdown-remark` 7.2.2 と `@astrojs/internal-helpers` 0.10.2（MIT License、Copyright (c) 2021 Fred K. Schott）からコピーしたもの。全文は [LICENSE-astro](./LICENSE-astro) を参照。
