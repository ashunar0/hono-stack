/*
 * 元: @astrojs/markdown-remark 7.2.2 の dist/index.js（createMarkdownProcessor）
 * MIT License, Copyright (c) 2021 Fred K. Schott。全文は packages/content/LICENSE-astro
 *
 * 変えたところ:
 * - プラグインの組を pipeline.ts に出し、MDX と同じ組を使えるようにした
 * - Prism、画像の収集（remark-collect-images・rehype-images）、プラグインを文字列で読み込む仕組み、
 *   ベンチマーク用の分岐を捨てた。画像の収集は vfile に path が無いと何もしないため、
 *   path を渡さずに呼んでいた ashunar0-site とは出力が変わらない
 * - 失敗したときにファイル名を足して console.error に出す処理を捨てた。エラーはそのまま投げる
 * - 組み立てを同期にした（プラグインを文字列から読み込まないので待つものが無い）
 */
import rehypeRaw from "rehype-raw";
import rehypeStringify from "rehype-stringify";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { VFile } from "vfile";
import type { MarkdownHeading } from "./headings";
import { type ContentPluginOptions, contentPlugins } from "./pipeline";

export type MarkdownProcessorOptions = ContentPluginOptions & {
	/** remark-rehype に渡す設定。allowDangerousHtml は常に有効。 */
	remarkRehype?: Record<string, unknown>;
};

export type MarkdownRenderResult = {
	html: string;
	headings: MarkdownHeading[];
};

export type MarkdownProcessor = {
	render: (markdown: string) => Promise<MarkdownRenderResult>;
};

/**
 * Markdown を HTML にする処理を組み立てる。1 回組み立てて、何本もの記事に使い回す。
 *
 * 順番: remark-parse → GFM → smartypants → 自分の remark プラグイン → remark-rehype
 * → Shiki → 自分の rehype プラグイン → 見出しの id → rehype-raw → 出力
 */
export function createMarkdownProcessor(options: MarkdownProcessorOptions = {}): MarkdownProcessor {
	const { remarkPlugins, rehypePlugins } = contentPlugins(options, { mdx: false });

	const processor = unified()
		.use(remarkParse)
		.use(remarkPlugins)
		.use(remarkRehype, { allowDangerousHtml: true, passThrough: [], ...options.remarkRehype })
		.use(rehypePlugins)
		.use(rehypeRaw)
		.use(rehypeStringify, { allowDangerousHtml: true });

	return {
		async render(markdown) {
			const file = await processor.process(new VFile({ value: markdown }));
			return { html: String(file.value), headings: file.data.headings ?? [] };
		},
	};
}
