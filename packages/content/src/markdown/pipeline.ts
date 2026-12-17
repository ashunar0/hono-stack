/*
 * 元: @astrojs/markdown-remark 7.2.2 の dist/index.js（createMarkdownProcessor の中のプラグインの並べ方）
 * と @astrojs/internal-helpers 0.10.2 の dist/markdown.js（既定値）
 * MIT License, Copyright (c) 2021 Fred K. Schott。全文は packages/content/LICENSE-astro
 *
 * .md（processor.ts）と MDX（mdx/options.ts）の両方がここで組んだ並びを使う。
 */
import remarkGfm from "remark-gfm";
import remarkSmartypants from "remark-smartypants";
import type { PluggableList } from "unified";
import { rehypeShiki, type ShikiConfig } from "../shiki/rehype-shiki";
import { rehypeHeadingIds } from "./headings";

/** remark-smartypants の設定。 */
type SmartypantsOptions = NonNullable<Parameters<typeof remarkSmartypants>[0]>;

export type ContentPluginOptions = {
	/** GitHub の表記（表、取り消し線、URL の自動リンクなど）。既定は有効。 */
	gfm?: boolean;
	/** 引用符やダッシュを組版用の文字に置き換える。既定は有効。 */
	smartypants?: boolean | SmartypantsOptions;
	/** Shiki でコードを色付けする設定。false で色付けしない。既定はテーマ github-dark。 */
	shiki?: ShikiConfig | false;
	/** GFM と smartypants のあとに足す remark プラグイン。 */
	remarkPlugins?: PluggableList;
	/** Shiki のあと、見出しの id の前に足す rehype プラグイン。 */
	rehypePlugins?: PluggableList;
};

export type ContentPlugins = {
	/** remark-parse のあと、remark-rehype の前に使う。 */
	remarkPlugins: PluggableList;
	/** remark-rehype のあとに使う。最後が見出しの id と取り出し。 */
	rehypePlugins: PluggableList;
};

/**
 * remark-rehype の前と後に並べるプラグインの組。.md と MDX で同じものを使う。
 * mdx は、見出しの文字に MDX の式（{...}）をどう含めるかだけを変える（headings.ts）。
 */
export function contentPlugins(
	{
		gfm = true,
		smartypants = true,
		shiki = {},
		remarkPlugins = [],
		rehypePlugins = [],
	}: ContentPluginOptions,
	{ mdx }: { mdx: boolean },
): ContentPlugins {
	return {
		remarkPlugins: [
			...(gfm ? [remarkGfm] : []),
			...(smartypants === false
				? []
				: [[remarkSmartypants, smartypants === true ? {} : smartypants] as const]),
			...remarkPlugins,
		],
		rehypePlugins: [
			...(shiki === false ? [] : [[rehypeShiki, shiki] as const]),
			...rehypePlugins,
			[rehypeHeadingIds, { mdx }],
		],
	} as ContentPlugins;
}
