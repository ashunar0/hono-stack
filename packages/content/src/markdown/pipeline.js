/*
 * 元: @astrojs/markdown-remark 7.2.2 の dist/index.js（createMarkdownProcessor の中のプラグインの並べ方）
 * と @astrojs/internal-helpers 0.10.2 の dist/markdown.js（既定値）
 * MIT License, Copyright (c) 2021 Fred K. Schott。全文は packages/content/LICENSE-astro
 *
 * .md（processor.ts）と MDX（mdx/options.js）の両方がここで組んだ並びを使う。
 * vite.config.ts から読まれるので JS で書く（README の「パッケージの実装ルール」）。
 */
import remarkGfm from "remark-gfm";
import remarkSmartypants from "remark-smartypants";
import { rehypeShiki } from "../shiki/rehype-shiki.js";
import { rehypeHeadingIds } from "./headings.js";

/** @import { Pluggable, PluggableList } from "unified" */
/** @import { ShikiConfig } from "../shiki/rehype-shiki.js" */

/**
 * remark-smartypants の設定。
 * @typedef {NonNullable<Parameters<typeof remarkSmartypants>[0]>} SmartypantsOptions
 */

/**
 * @typedef {object} ContentPluginOptions
 * @property {boolean} [gfm] GitHub の表記（表、取り消し線、URL の自動リンクなど）。既定は有効。
 * @property {boolean | SmartypantsOptions} [smartypants] 引用符やダッシュを組版用の文字に置き換える。既定は有効。
 * @property {ShikiConfig | false} [shiki] Shiki でコードを色付けする設定。false で色付けしない。既定はテーマ github-dark。
 * @property {PluggableList} [remarkPlugins] GFM と smartypants のあとに足す remark プラグイン。
 * @property {PluggableList} [rehypePlugins] Shiki のあと、見出しの id の前に足す rehype プラグイン。
 */

/**
 * @typedef {object} ContentPlugins
 * @property {PluggableList} remarkPlugins remark-parse のあと、remark-rehype の前に使う。
 * @property {PluggableList} rehypePlugins remark-rehype のあとに使う。最後が見出しの id と取り出し。
 */

/**
 * remark-rehype の前と後に並べるプラグインの組。.md と MDX で同じものを使う。
 * mdx は、見出しの文字に MDX の式（{...}）をどう含めるかだけを変える（headings.js）。
 *
 * @param {ContentPluginOptions} options
 * @param {{ mdx: boolean }} mode
 * @returns {ContentPlugins}
 */
export function contentPlugins(
	{ gfm = true, smartypants = true, shiki = {}, remarkPlugins = [], rehypePlugins = [] },
	{ mdx },
) {
	return {
		remarkPlugins: [
			...(gfm ? [remarkGfm] : []),
			...(smartypants === false
				? []
				: [/** @type {Pluggable} */ ([remarkSmartypants, smartypants === true ? {} : smartypants])]),
			...remarkPlugins,
		],
		rehypePlugins: [
			...(shiki === false ? [] : [/** @type {Pluggable} */ ([rehypeShiki, shiki])]),
			...rehypePlugins,
			/** @type {Pluggable} */ ([rehypeHeadingIds, { mdx }]),
		],
	};
}
