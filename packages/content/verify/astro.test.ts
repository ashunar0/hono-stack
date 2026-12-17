/*
 * ashunar0-content の全部の Markdown を、ashunar0-site-hono の処理（元の @astrojs/markdown-remark）と
 * このパッケージの両方で HTML にし、HTML・見出し・検索用の平文・frontmatter が一致するかを確かめる。
 *
 * サイトの処理は ashunar0-site-hono のファイルをそのまま import する（書き換えない）。
 * 置き場所は環境変数 SITE_DIR と CONTENT_DIR で変えられる。無ければ飛ばす。
 *
 *   pnpm verify:astro
 */
import { existsSync, readFileSync } from "node:fs";
import { glob } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { parseFrontmatter as astroParseFrontmatter } from "@astrojs/markdown-remark";
import { describe, expect, test } from "vitest";
import {
	type LinkPreview,
	rehypeLocalImage,
	remarkFigure,
	remarkLinkCard,
} from "../src/config.js";
import { createMarkdownProcessor, parseFrontmatter, toPlainText } from "../src/index";

const SITE_DIR = process.env.SITE_DIR ?? join(homedir(), "dev/prd/ashunar0-site-hono");
const CONTENT_DIR = process.env.CONTENT_DIR ?? join(homedir(), "dev/prd/ashunar0-content");
const available = existsSync(SITE_DIR) && existsSync(CONTENT_DIR);

const files: string[] = [];
if (available) {
	for await (const path of glob(["posts/*/*.md", "talks/*/index.md"], { cwd: CONTENT_DIR })) {
		files.push(path);
	}
	files.sort();
}

/*
 * リンクカードの中身と画像の大きさは、ネットワークや画像ファイルに頼らず決まった値を返す。
 * 両方の処理に同じものを渡すので、比べているのは HTML にする処理だけになる。
 * 一部の URL では undefined を返し、カードにしない場合も通す。
 */
async function previewLink(url: string): Promise<LinkPreview | undefined> {
	if (url.includes("github.com")) return;
	const { host } = new URL(url);
	return {
		url,
		title: `title of ${url} <&"`,
		description: url.length % 2 ? `description of ${url}` : undefined,
		image: url.length % 3 ? `https://example.com/og.png?u=${encodeURIComponent(url)}` : undefined,
		host,
		favicon: `https://example.com/favicon?d=${host}`,
	};
}

async function resolveImage(src: string) {
	return { src: `/images/${basename(src)}`, width: src.length * 10, height: src.length * 5 };
}

describe.skipIf(!available)("Astro 版と同じ出力", async () => {
	const site = available
		? {
				markdown: await import(join(SITE_DIR, "src/infrastructure/markdown/index.ts")),
				plainText: await import(join(SITE_DIR, "src/infrastructure/markdown/plain-text.ts")),
			}
		: undefined;

	// ashunar0-site-hono の src/infrastructure/markdown/index.ts と同じ設定
	const processor = createMarkdownProcessor({
		remarkPlugins: [[remarkLinkCard, { previewLink }], remarkFigure],
		rehypePlugins: [[rehypeLocalImage, { resolveImage }]],
		shiki: { theme: "github-dark" },
	});

	test("Markdown が見つかる", () => {
		expect(files.length).toBeGreaterThan(70);
	});

	test.each(files)("%s", async (path) => {
		const source = readFileSync(join(CONTENT_DIR, path), "utf8");

		const expectedFrontmatter = astroParseFrontmatter(source);
		const actualFrontmatter = parseFrontmatter(source);
		expect(actualFrontmatter).toEqual(expectedFrontmatter);

		const body = actualFrontmatter.content.trim();
		const expected = await site!.markdown.renderMarkdown(body, { resolveImage, previewLink });
		const actual = await processor.render(body);
		expect(actual.headings).toEqual(expected.headings);
		expect(actual.html).toBe(expected.html);

		expect(toPlainText(body)).toBe(await site!.plainText.toPlainText(body));
	});
});
