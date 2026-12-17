# @ashunar0/hono-stack-content

Markdown（`.md`）と MDX を HTML にするときの、remark / rehype プラグインの組。

- **何をするか**: `.md` を HTML と見出しの一覧にする。MDX には同じプラグインの組を `@mdx-js/rollup` の設定として渡す。コードの色付け（Shiki）、見出しの id と目次用の一覧、frontmatter の解析、検索用の平文の取り出し、MDX の `export const meta` の検証も持つ
- **なぜあるか**: ashunar0-site、gs-textbook、hono-islands が、Markdown の処理・コードの色付け・見出しの取り出しをそれぞれ別のやり方で持っていたため。1 か所にそろえ、`.md` と MDX で同じ結果を出す。`@astrojs/markdown-remark` 7.2.2 から必要な部分だけを写したので、出力は Astro 版と同じ HTML になる
- **何をしないか**: ファイルの読み込み（どこから読むかは使う側が決める）、リンク先の OGP の取得と画像の変換（関数を引数で受け取る）、CSS、コピーボタンや目次の現在地などブラウザで動く処理、Prism、Astro の画像の最適化（`astro:assets`）

入口は 3 つ。

| 入口 | 中身 | 書き方 |
|---|---|---|
| `./config` | vite.config.ts などの設定から読むもの（`mdxOptions`、プラグイン、プラグインの組） | JS（JSDoc で型を書き、入口の型は手書きの `config.d.ts`） |
| `.` | アプリのコードから呼ぶもの（`createMarkdownProcessor`、`readMdxModules` など） | TS |
| `./hono` | Hono JSX が要るもの（`contentPart`） | TS |

Vite は vite.config.ts が import するパッケージを変換せずに Node に読ませるので、`./config` から先は JS で書いている。`.` と `./config` は Hono に依存しない。

## インストール

```sh
pnpm add "github:ashunar0/hono-stack#<タグ>&path:/packages/content"
```

`valibot` は peerDependencies。`./hono` を使うときは `hono` も要る。

## 使い方

### .md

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

処理の順番は Astro と同じ。

remark-parse → GFM → smartypants → `remarkPlugins` → remark-rehype → Shiki → `rehypePlugins` → 見出しの id → rehype-raw → 出力

### MDX

`.md` と同じ設定を `mdxOptions()` に渡し、その結果を `@mdx-js/rollup`（または `@mdx-js/mdx` の `compile`）に渡す。

```ts
// vite.config.ts
import mdx from "@mdx-js/rollup";
import { mdxOptions } from "@ashunar0/hono-stack-content/config";

mdx({ jsxImportSource: "hono/jsx", ...mdxOptions({ shiki: { theme: "github-dark" } }) });
```

MDX のモジュールは `default`（本文）、`meta`（自分で書いた `export const meta`）、`headings`（見出しの一覧）を出す。

`mdxOptions` には、`.md` と同じ設定のほかに MDX だけの設定が 2 つある。どちらも既定は無効。

| 設定 | すること |
|---|---|
| `frontmatter: true` | 先頭の YAML の frontmatter（`---`）を `export const meta` にする（`remark-frontmatter` と `remark-mdx-frontmatter`）。YAML は `.md` の `parseFrontmatter` と同じ js-yaml で読むので、日付は `Date` になる。frontmatter の無いファイルの `meta` は `undefined` |
| `importImages: true` | 相対パスの画像（`![](media/a.webp)`、`./` は省略できる）を import に変え、Vite の asset にする。ビルドすると `assets/<名前>-<ハッシュ>.webp` に書き出され、`src` はその URL になる。4 KB 未満の画像は Vite が `data:` の URL にして埋め込む。`/` で始まるパスと URL はそのまま。画像には、ファイルから読んだ `width`・`height`（webp・png・jpeg・gif・avif、svg は `width`・`height` か `viewBox`）と `loading="lazy"`・`decoding="async"` を付ける。読めない画像には `width`・`height` を付けない。`rehypePlugins` で先に付けた属性があれば、そちらを使う |

```ts
mdx({ jsxImportSource: "hono/jsx", ...mdxOptions({ frontmatter: true, importImages: true }) });
```

`importImages` は、ページのパッケージの Cloudflare の形（`examples/cloudflare`）で確かめた。Worker の側で import した画像は、`@cloudflare/vite-plugin` が client の出力に移す。Node の形（静的書き出し）では確かめていない。MDX がプロジェクトの外にあるときは、開発サーバーが画像を返せるように `server.fs.allow` に MDX の置き場所を足す。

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

MDX を開いたときに読む（`eager` を付けない glob の）ときは、1 本ずつ `readMdxModule` で検証する。path は glob のキーで、エラーの文と slug に使う。

```ts
import { type MdxModule, readMdxModule } from "@ashunar0/hono-stack-content";

const modules = import.meta.glob<MdxModule<MdxContent>>("./lessons/*.mdx");
const lesson = readMdxModule(path, await modules[path](), v.object({ title: v.string() }));
```

### MDX の部品の props の検証（Hono JSX）

```ts
import { contentPart } from "@ashunar0/hono-stack-content/hono";

export const Note = contentPart("Note", v.object({ type: v.picklist(["info", "warn"]) }), NoteView);
// MDX に <Note type="danger" /> と書くと、サーバーで描くときに投げる
```

### プラグイン

`./config` から読み、`remarkPlugins` / `rehypePlugins` に渡す。`.md` でも MDX でも使える。

```ts
createMarkdownProcessor({
  remarkPlugins: [[remarkLinkCard, { previewLink }], remarkFigure],
  rehypePlugins: [[rehypeLocalImage, { resolveImage }]],
});
```

| プラグイン | すること |
|---|---|
| `remarkLinkCard` | URL だけの段落を `a.link-card` に、X の投稿の URL を `div.tweet-embed` にする。中身は `previewLink(url)` が返す。`undefined` なら普通のリンクのまま |
| `remarkFigure` | title の付いた単独の画像（`![alt](./a.png "キャプション")`）を `figure` と `figcaption` にする |
| `rehypeLocalImage` | 相対パスの画像の `src` を `resolveImage(src)` が返す URL に替え、`width`・`height`・`loading="lazy"` を付ける |
| `lineMarks`（Shiki の transformer） | 行末の `// [!code ++]` に `diff add`、`// [!code highlight]` に `highlighted` の class を付け、印を消す |

## 外から使える関数と型

`./config`（`src/config.js`、型は `src/config.d.ts`）

| 名前 | 中身 |
|---|---|
| `mdxOptions` | MDX の compile に渡す設定を作る |
| `contentPlugins` | remark-rehype の前と後に並べるプラグインの組。`createMarkdownProcessor` と `mdxOptions` が使う |
| `remarkLinkCard`・`remarkFigure`・`rehypeLocalImage`・`lineMarks` | 上の「プラグイン」 |
| 型 | `ContentPluginOptions`、`ContentPlugins`、`MarkdownHeading`、`ShikiConfig`、`MdxOptions`、`MdxContentOptions`、`MdxOnlyOptions`、`LinkCardOptions`、`LinkCardClassNames`、`LinkPreview`、`LocalImageOptions`、`ResolvedImage` |

`.`（`src/index.ts`）

| 名前 | 中身 |
|---|---|
| `createMarkdownProcessor` | `.md` を HTML と見出しの一覧にする処理を組み立てる |
| `readMdxModules` | `import.meta.glob` で読んだ MDX の meta を検証し、slug・見出しと一緒に返す |
| `readMdxModule` | MDX のモジュール 1 本を `readMdxModules` と同じく検証する（開いたときに読む MDX 用） |
| `parseFrontmatter` | YAML（`---`）か TOML（`+++`）の frontmatter と本文を分ける |
| `toPlainText` | Markdown から記号・タグ・裸の URL を除いた文章を取り出す（検索の索引用） |
| 型 | `MarkdownProcessor`、`MarkdownProcessorOptions`、`MarkdownRenderResult`、`MdxModule`、`MdxEntry`、`ParseFrontmatterOptions`、`ParseFrontmatterResult`、`ContentPluginOptions` と `MarkdownHeading`（`./config` と同じもの） |

`./hono`（`src/hono/index.ts`）

| 名前 | 中身 |
|---|---|
| `contentPart` | MDX から呼ぶ部品の props を Valibot で検証する部品にする |
| `MdxContent`（型） | MDX の本文の部品の型（Hono JSX） |

## フォルダの構成

機能ごとに分けている。依存は矢印の向きだけで、フォルダごと別のパッケージに切り出せる。

| フォルダ | 中身 | 依存 |
|---|---|---|
| `markdown/` | プラグインの並び（`pipeline.js`）、見出し（`headings.js`）、`.md` の処理（`processor.ts`）、frontmatter、平文 | → `shiki/`。`processor.ts` は `config` を通して `pipeline.js` を読む |
| `mdx/` | MDX の設定（`options.js`）、見出しの export（`export-headings.js`）、相対パスの画像の import（`import-images.js`）、meta の検証（`modules.ts`） | → `markdown/` |
| `shiki/` | Shiki の読み込み、コードブロックの色付け、行の印（すべて JS） | なし |
| `plugins/` | リンクカード、figure、相対パスの画像（すべて JS） | なし |
| `hono/` | Hono JSX に依存するもの | なし |

`.js` のファイルは `config.js` から辿れるもの。`config.d.ts` と JSDoc の型が食い違わないことは `test/config-types.ts` を型チェックして確かめる。

## Astro 版との違い

- Prism、画像の収集（`remark-collect-images`・`rehype-images`）、プラグインを文字列で読み込む仕組み、ベンチマーク用の分岐を持たない。画像の収集は vfile に path が無いと何もしないので、ashunar0-site の出力は変わらない
- Shiki の正規表現エンジンは Node 用だけを読み込む（Cloudflare Workers 用の切り替えは無い）。色付けはビルドのときに走らせる前提
- MDX の見出しの `{frontmatter.x}` を frontmatter の値に置き換える処理は無い。MDX の見出しに式を書くと、目次と id には式の中身の文字（`{1 + 1}` なら `1 + 1`）が入る。そのため、**MDX の見出しには式を書かない**（2026-12-17 に決めた）
- JSX で書いた見出し（`<h2>`）は、MDX では目次に入らない（Astro の MDX と同じ）

写したファイルの先頭に、元のファイルと変えたところを書いている。

## 開発

```sh
pnpm check          # 型チェック（JS は checkJs で JSDoc の型を確かめる）
pnpm test           # テスト
pnpm verify:astro   # Astro 版との突き合わせ（下を参照）
```

`verify:astro` は、手元の ashunar0-site-hono（`SITE_DIR`、既定は `~/dev/prd/ashunar0-site-hono`）と ashunar0-content（`CONTENT_DIR`、既定は `~/dev/prd/ashunar0-content`）を読み、`posts/` と `talks/` のすべての Markdown について、サイトの処理（元の `@astrojs/markdown-remark`）とこのパッケージの HTML・見出し・平文・frontmatter が一致するかを確かめる。リンクカードの中身と画像の大きさは、決まった値を返す関数を両方に渡す。どちらかのリポジトリが無ければ飛ばす。

## ライセンス

`src/markdown/` と `src/shiki/` の一部は、`@astrojs/markdown-remark` 7.2.2 と `@astrojs/internal-helpers` 0.10.2（MIT License、Copyright (c) 2021 Fred K. Schott）から写した。全文は [LICENSE-astro](./LICENSE-astro)。
