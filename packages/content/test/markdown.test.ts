import { describe, expect, test } from "vitest";
import { lineMarks, rehypeLocalImage, remarkFigure, remarkLinkCard } from "../src/config.js";
import { createMarkdownProcessor, parseFrontmatter, toPlainText } from "../src/index";

describe("createMarkdownProcessor", () => {
	test("GFM・smartypants・Shiki・見出しの id を通す", async () => {
		const { html, headings } = await createMarkdownProcessor().render(
			'# "題名"\n\n| a |\n| - |\n| 1 |\n\n```js\nlet a\n```\n',
		);
		expect(html).toContain("<h1 id=\"題名\">“題名”</h1>");
		expect(html).toContain("<table>");
		expect(html).toContain('<pre class="astro-code github-dark"');
		expect(headings).toEqual([{ depth: 1, slug: "題名", text: "“題名”" }]);
	});

	test(".md の見出しの { は ${ として目次に入る（Astro と同じ）", async () => {
		const { headings } = await createMarkdownProcessor().render("## a {b}\n");
		expect(headings).toEqual([{ depth: 2, slug: "a-b", text: "a ${b}" }]);
	});

	test("gfm・smartypants・Shiki を切れる", async () => {
		const { html } = await createMarkdownProcessor({ gfm: false, smartypants: false, shiki: false }).render(
			'"a" ~~b~~\n\n```js\nlet a\n```\n',
		);
		expect(html).toBe('<p>"a" ~~b~~</p>\n<pre><code class="language-js">let a\n</code></pre>');
	});

	test("math は色付けしない。excludeLangs で足せる", async () => {
		const { html } = await createMarkdownProcessor({ shiki: { excludeLangs: ["txt"] } }).render(
			"```math\nx\n```\n\n```txt\ny\n```\n",
		);
		expect(html).not.toContain("astro-code");
	});

	test("行の印の transformer が効く", async () => {
		const { html } = await createMarkdownProcessor({ shiki: { transformers: [lineMarks] } }).render(
			"```ts\nconst a = 1; // [!code highlight]\n<p>x</p> <!-- [!code ++] -->\n```\n",
		);
		expect(html).toContain("has-diff has-highlighted");
		expect(html).toContain('class="line highlighted"');
		expect(html).toContain('class="line diff add"');
		expect(html).not.toContain("[!code");
	});
});

describe("プラグイン", () => {
	const processor = createMarkdownProcessor({
		shiki: false,
		remarkPlugins: [
			[
				remarkLinkCard,
				{
					previewLink: async (url: string) =>
						url.includes("missing")
							? undefined
							: { url, title: "<題>", host: "example.com", favicon: "/f.png" },
				},
			],
			remarkFigure,
		],
		rehypePlugins: [[rehypeLocalImage, { resolveImage: async (src: string) => ({ src: `/img/${src.slice(2)}`, width: 4, height: 3 }) }]],
	});

	test("URL だけの段落をリンクカードにする。取れなければリンクのまま", async () => {
		const { html } = await processor.render(
			"https://example.com/a\n\nhttps://example.com/missing\n\n文中の https://example.com/b はそのまま\n",
		);
		expect(html).toContain('<a class="link-card" href="https://example.com/a"');
		expect(html).toContain('<p class="link-card__title">&#x3C;題></p>');
		expect(html).toContain('<p><a href="https://example.com/missing">https://example.com/missing</a></p>');
		expect(html).toContain('文中の <a href="https://example.com/b">');
	});

	test("X の投稿の URL は埋め込みにする", async () => {
		const { html } = await processor.render("https://x.com/hono/status/123\n");
		expect(html).toContain('<div class="tweet-embed" data-tweet-url="https://x.com/hono/status/123">');
	});

	test("classNames で、カードと埋め込みの class 名を変えられる", async () => {
		const custom = createMarkdownProcessor({
			shiki: false,
			remarkPlugins: [
				[
					remarkLinkCard,
					{
						previewLink: async (url: string) => ({ url, title: "題", host: "example.com", favicon: "/f.png" }),
						classNames: { card: "lesson-card", tweet: "lesson-tweet" },
					},
				],
			],
		});
		const { html } = await custom.render("https://example.com/a\n\nhttps://x.com/hono/status/123\n");
		expect(html).toContain('<a class="lesson-card" href="https://example.com/a"');
		expect(html).toContain('<p class="lesson-card__title">題</p>');
		expect(html).toContain('<div class="lesson-tweet" data-tweet-url="https://x.com/hono/status/123">');
		expect(html).not.toContain("link-card");
	});

	test("title の付いた単独の画像を figure にし、相対パスの画像を差し替える", async () => {
		const { html } = await processor.render('![会場](./a.png "朝の会場")\n');
		expect(html).toBe(
			'<figure><img alt="会場" loading="lazy" decoding="async" width="4" height="3" src="/img/a.png"><figcaption>朝の会場</figcaption></figure>',
		);
	});
});

describe("parseFrontmatter", () => {
	test("YAML と TOML を読む", () => {
		expect(parseFrontmatter("---\ntitle: a\n---\n本文")).toEqual({
			frontmatter: { title: "a" },
			rawFrontmatter: "\ntitle: a\n",
			content: "\n本文",
		});
		expect(parseFrontmatter('+++\ntitle = "b"\n+++\n本文').frontmatter).toEqual({ title: "b" });
	});

	test("frontmatter が無ければ空", () => {
		expect(parseFrontmatter("本文")).toEqual({ frontmatter: {}, rawFrontmatter: "", content: "本文" });
	});
});

test("toPlainText は記号・タグ・裸の URL を除く", () => {
	expect(
		toPlainText("# 題\n\n**太字**と`code`。\n\nhttps://example.com\n\n<svg></svg>\n\n- a\n- b\n"),
	).toBe("題 太字とcode。 a b");
});
