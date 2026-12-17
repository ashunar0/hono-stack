/** @jsxImportSource hono/jsx */
import { evaluate } from "@mdx-js/mdx";
import { jsx } from "hono/jsx";
import * as runtime from "hono/jsx/jsx-runtime";
import * as v from "valibot";
import { describe, expect, test } from "vitest";
import { lineMarks, mdxOptions, remarkLinkCard } from "../src/config.js";
import { type MarkdownHeading, readMdxModules } from "../src/index";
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
});
