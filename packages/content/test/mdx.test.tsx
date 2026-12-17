/** @jsxImportSource hono/jsx */
import { compile as compileToJs, evaluate } from "@mdx-js/mdx";
import { jsx } from "hono/jsx";
import * as runtime from "hono/jsx/jsx-runtime";
import * as v from "valibot";
import { fileURLToPath } from "node:url";
import type { Root as HastRoot } from "hast";
import type { PluggableList } from "unified";
import { visit } from "unist-util-visit";
import { describe, expect, test } from "vitest";
import { lineMarks, mdxOptions, remarkLinkCard } from "../src/config.js";
import { type MarkdownHeading, readMdxModule, readMdxModules } from "../src/index";
import { contentPart, type MdxContent } from "../src/hono/index";

type Module = { default: MdxContent; meta: unknown; headings?: MarkdownHeading[] };

async function compile(source: string, options: Parameters<typeof mdxOptions>[0] = {}) {
	return (await evaluate(source, {
		...runtime,
		...mdxOptions(options),
	} as Parameters<typeof evaluate>[1])) as unknown as Module;
}

async function render(module: Module, components?: Record<string, unknown>): Promise<string> {
	return String(await jsx(module.default, { components } as never).toString());
}

describe("MDX", () => {
	test("コードを Shiki で色付けする", async () => {
		const mod = await compile("```ts\nconst a: number = 1;\n```\n");
		const html = await render(mod);
		expect(html).toContain('<pre class="astro-code github-dark"');
		expect(html).toContain('data-language="ts"');
		expect(html).toMatch(/<span style="color:#[0-9A-F]{6}">const<\/span>/);
	});

	test("行の印の transformer が効く", async () => {
		const mod = await compile("```ts\nconst a = 1; // [!code ++]\nconst b = 2;\n```\n", {
			shiki: { transformers: [lineMarks] },
		});
		const html = await render(mod);
		expect(html).toContain("has-diff");
		expect(html).toContain('class="line diff add"');
		expect(html).not.toContain("[!code");
	});

	test("見出しに id を付け、export const headings で取り出せる", async () => {
		const mod = await compile("# はじめに\n\n## Hono の `app.get`\n\n## はじめに\n");
		expect(mod.headings).toEqual([
			{ depth: 1, slug: "はじめに", text: "はじめに" },
			{ depth: 2, slug: "hono-の-appget", text: "Hono の app.get" },
			{ depth: 2, slug: "はじめに-1", text: "はじめに" },
		]);
		expect(await render(mod)).toContain('<h2 id="hono-の-appget">');
	});

	test("見出しの式（{...}）は、式の中身の文字がそのまま入る", async () => {
		const mod = await compile(
			'export const meta = { title: "題名" }\n\n## 第{1 + 1}章\n\n## {meta.title}\n',
		);
		// 本文には式を評価した値が出るが、目次と id には式の書いたままの文字が入る
		expect(mod.headings).toEqual([
			{ depth: 2, slug: "第1--1章", text: "第1 + 1章" },
			{ depth: 2, slug: "metatitle", text: "meta.title" },
		]);
		const html = await render(mod);
		expect(html).toContain('<h2 id="第1--1章">第2章</h2>');
		expect(html).toContain('<h2 id="metatitle">題名</h2>');
	});

	test("JSX で書いた見出し（<h2>）は取り出さない（Astro の MDX と同じ）", async () => {
		const mod = await compile('<h2 id="custom">JSX の見出し</h2>\n\n## Markdown の見出し\n');
		expect(mod.headings).toEqual([{ depth: 2, slug: "markdown-の見出し", text: "Markdown の見出し" }]);
	});

	test("remark プラグインが作った HTML（リンクカード）を描ける", async () => {
		const mod = await compile("https://example.com/a\n", {
			remarkPlugins: [
				[
					remarkLinkCard,
					{
						previewLink: async (url: string) => ({ url, title: "例", host: "example.com", favicon: "/f.png" }),
					},
				],
			],
		});
		const html = await render(mod);
		expect(html).toContain('<a class="link-card" href="https://example.com/a"');
		expect(html).toContain('<p class="link-card__title">例</p>');
	});

	test("components で部品を渡し、contentPart で props を検証する", async () => {
		const Note = contentPart("Note", v.object({ type: v.picklist(["info", "warn"]) }), ({ type }) => (
			<aside class={`note note--${type}`}>note</aside>
		));
		const ok = await compile('<Note type="info" />\n');
		expect(await render(ok, { Note })).toContain('<aside class="note note--info">note</aside>');

		const ng = await compile('<Note type="danger" />\n');
		await expect(render(ng, { Note })).rejects.toThrow("<Note> の props が不正");
	});

	test("readMdxModules が meta を検証して、slug と見出しを返す", async () => {
		const mod = await compile('export const meta = { title: "題名" }\n\n## 見出し\n');
		const [entry] = readMdxModules({ "/content/lessons/intro.mdx": mod }, v.object({ title: v.string() }));
		expect(entry.slug).toBe("intro");
		expect(entry.meta).toEqual({ title: "題名" });
		expect(entry.headings).toEqual([{ depth: 2, slug: "見出し", text: "見出し" }]);
		expect(entry.Content).toBe(mod.default);

		expect(() =>
			readMdxModules({ "/a.mdx": mod }, v.object({ title: v.number() })),
		).toThrow("/a.mdx の meta が不正");
		expect(() =>
			readMdxModules({ "/b.mdx": { default: mod.default, meta: { title: "x" } } }, v.object({ title: v.string() })),
		).toThrow("/b.mdx に headings が無い");
	});

	test("readMdxModule は 1 本だけを検証する（開いたときに読む MDX 用）", async () => {
		const mod = await compile('export const meta = { title: "題名" }\n\n## 見出し\n');
		const entry = readMdxModule("/content/lessons/js/intro.mdx", mod, v.object({ title: v.string() }));
		expect(entry).toEqual({ slug: "intro", meta: { title: "題名" }, headings: entry.headings, Content: mod.default });
		expect(() => readMdxModule("/a.mdx", mod, v.object({ title: v.number() }))).toThrow("/a.mdx の meta が不正");
	});
});

describe("MDX の frontmatter（frontmatter: true）", () => {
	test("YAML の frontmatter を export const meta にし、本文には出さない", async () => {
		const mod = await compile("---\ntitle: 配列\ndate: 2026-12-17\ntags: [js]\n---\n\n## 見出し\n", {
			frontmatter: true,
		});
		// .md の parseFrontmatter と同じ js-yaml で読むので、日付は Date になる
		expect(mod.meta).toEqual({ title: "配列", date: new Date("2026-12-17"), tags: ["js"] });
		const html = await render(mod);
		expect(html).not.toContain("title");
		expect(mod.headings).toEqual([{ depth: 2, slug: "見出し", text: "見出し" }]);
	});

	test("frontmatter の無いファイルの meta は undefined", async () => {
		const mod = await compile("## 見出し\n", { frontmatter: true });
		expect(mod.meta).toBeUndefined();
	});

	test("既定では読まない（--- は区切り線と段落になる）", async () => {
		const mod = await compile("---\ntitle: 配列\n---\n");
		expect(mod.meta).toBeUndefined();
		expect(await render(mod)).toContain("<hr/>");
	});
});

describe("MDX の相対パスの画像（importImages: true）", () => {
	const toJs = async (source: string, importImages = true) =>
		String(await compileToJs(source, { jsxImportSource: "hono/jsx", ...mdxOptions({ importImages }) }));

	test("相対パスの画像を import し、その値を src にする", async () => {
		const js = await toJs('![箱](media/box.webp "題")\n\n![箱](./media/box.webp)\n\n![図](../shared/a%20b.svg)\n');
		expect(js).toContain('import _image0 from "./media/box.webp";');
		expect(js).toContain('import _image1 from "../shared/a b.svg";');
		// 同じ画像は 1 回だけ import する
		expect(js.match(/from "\.\/media\/box\.webp"/g)).toHaveLength(1);
		expect(js).toMatch(/_components\.img, \{\s*src: _image0,\s*alt: "箱",\s*title: "題",\s*loading: "lazy",\s*decoding: "async"\s*\}\)/);
		expect(js).toMatch(/src: _image1,\s*alt: "図"/);
	});

	test("絶対パス・URL・data: の画像はそのまま", async () => {
		const js = await toJs("![a](/a.png)\n\n![b](https://example.com/b.png)\n\n![c](data:image/png;base64,AA)\n");
		expect(js).not.toContain("import _image");
		expect(js).toContain('src: "/a.png"');
		expect(js).toContain('src: "https://example.com/b.png"');
	});

	test("既定では import しない", async () => {
		const js = await toJs("![a](media/a.webp)\n", false);
		expect(js).not.toContain("import _image");
		expect(js).toContain('src: "media/a.webp"');
	});

	test("描くと、import した URL が src に入る", async () => {
		const js = await toJs("![箱](media/box.webp)\n");
		const { default: Content } = await import(
			`data:text/javascript,${encodeURIComponent(
				js
					.replace('import _image0 from "./media/box.webp";', 'const _image0 = "/assets/box-abc.webp";')
					.replace(/from "hono\/jsx\/jsx-runtime"/, `from ${JSON.stringify(import.meta.resolve("hono/jsx/jsx-runtime"))}`),
			)}`
		);
		expect(String(await jsx(Content, {}).toString())).toBe(
			'<p><img src="/assets/box-abc.webp" alt="箱" loading="lazy" decoding="async"/></p>',
		);
	});

	describe("大きさと読み込みの属性", () => {
		const fixtures = new URL("fixtures/", import.meta.url);
		const path = fileURLToPath(new URL("lesson.mdx", fixtures));
		const toJsAt = async (source: string, rehypePlugins: PluggableList = []) =>
			String(
				await compileToJs(
					{ value: source, path },
					{ jsxImportSource: "hono/jsx", ...mdxOptions({ importImages: true, rehypePlugins }) },
				),
			);

		test("ファイルから読んだ width・height と、loading・decoding を付ける（webp と svg の viewBox）", async () => {
			const js = await toJsAt("![写真](media/photo.webp)\n\n![図](./media/diagram.svg)\n");
			expect(js).toMatch(
				/src: _image0,\s*alt: "写真",\s*width: "30",\s*height: "20",\s*loading: "lazy",\s*decoding: "async"\s*\}/,
			);
			expect(js).toMatch(/src: _image1,\s*alt: "図",\s*width: "120",\s*height: "80",\s*loading: "lazy",\s*decoding: "async"\s*\}/);
		});

		test("読めない画像は width と height を付けずに進める", async () => {
			const js = await toJsAt("![壊れた](media/broken.webp)\n\n![無い](media/missing.png)\n");
			expect(js).not.toContain("width");
			expect(js).not.toContain("height");
			expect(js.match(/loading: "lazy"/g)).toHaveLength(2);
		});

		test("前のプラグインが付けた属性を優先する", async () => {
			const explicit = () => (tree: HastRoot) => {
				visit(tree, "element", (node) => {
					if (node.tagName === "img") Object.assign(node.properties, { width: 300, loading: "eager", decoding: "sync" });
				});
			};
			const js = await toJsAt("![写真](media/photo.webp)\n", [explicit]);
			expect(js).toMatch(/src: _image0,\s*alt: "写真",\s*width: "300",\s*loading: "eager",\s*decoding: "sync"\s*\}/);
			// width だけ書かれていても、ファイルの height は足さない（縦横の比が崩れるため）
			expect(js).not.toContain("height");
		});
	});
});
