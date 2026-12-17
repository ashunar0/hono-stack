/*
 * 元: @astrojs/markdown-remark 7.2.2 の dist/rehype-shiki.js と dist/highlight.js
 * MIT License, Copyright (c) 2021 Fred K. Schott。全文は packages/content/LICENSE-astro
 *
 * 変えたところ:
 * - 色付けしない言語（excludeLangs）を、引数の 2 つ目から設定の中に移した
 * - Shiki が文字列を返す場合の分岐を捨てた。ここの Shiki は hast だけを返す
 */
import { toText } from "hast-util-to-text";
import { visitParents } from "unist-util-visit-parents";
import { createShikiHighlighter } from "./highlighter.js";

/** @import { Element, ElementContent, Root } from "hast" */
/** @import { CreateShikiHighlighterOptions, ShikiHighlightOptions } from "./highlighter.js" */

/**
 * @typedef {CreateShikiHighlighterOptions
 *   & Pick<ShikiHighlightOptions, "wrap" | "defaultColor" | "transformers">
 *   & { excludeLangs?: string[] }} ShikiConfig
 *   excludeLangs は色付けしない言語。math は常に色付けしない。
 */

/** 数式は rehype-katex などが後で描くので、色付けで壊さない。 */
const defaultExcludeLanguages = ["math"];

const languagePattern = /\blanguage-(\S+)\b/;

/**
 * pre > code のコードブロックを Shiki で色付けした pre に差し替える。
 * @param {ShikiConfig} [config]
 */
export function rehypeShiki(config = {}) {
	/** @type {ReturnType<typeof createShikiHighlighter> | undefined} */
	let highlighterAsync;

	/** @param {Root} tree */
	return async (tree) => {
		highlighterAsync ??= createShikiHighlighter({
			langs: config.langs,
			theme: config.theme,
			themes: config.themes,
			langAlias: config.langAlias,
		});
		const highlighter = await highlighterAsync;
		const excludeLanguages = [...defaultExcludeLanguages, ...(config.excludeLangs ?? [])];

		/** @type {{ node: Element; language: string; parent: Element; grandParent: Element | Root }[]} */
		const nodes = [];
		visitParents(tree, { type: "element", tagName: "code" }, (node, ancestors) => {
			const parent = ancestors.at(-1);
			if (parent?.type !== "element" || parent.tagName !== "pre") return;
			if (parent.children.length !== 1) return;

			/** @type {RegExpExecArray | null | undefined} */
			let languageMatch;
			const { className } = node.properties;
			if (typeof className === "string") {
				languageMatch = languagePattern.exec(className);
			} else if (Array.isArray(className)) {
				for (const cls of className) {
					if (typeof cls !== "string") continue;
					languageMatch = languagePattern.exec(cls);
					if (languageMatch) break;
				}
			}

			const language = languageMatch?.[1] || "plaintext";
			if (excludeLanguages.includes(language)) return;

			nodes.push({
				node,
				language,
				parent,
				grandParent: /** @type {Element | Root} */ (ancestors.at(-2)),
			});
		});

		for (const { node, language, grandParent, parent } of nodes) {
			// remark-rehype は meta を data.meta に、MDX の一部のプラグインは properties.metastring に置く
			const meta =
				/** @type {{ meta?: string } | undefined} */ (node.data)?.meta ??
				/** @type {string | undefined} */ (node.properties.metastring) ??
				undefined;
			const code = toText(node, { whitespace: "pre" });
			const result = await highlighter.codeToHast(code, language, {
				meta,
				wrap: config.wrap,
				defaultColor: config.defaultColor,
				transformers: config.transformers,
			});

			const replacement = /** @type {ElementContent} */ (result.children[0]);
			const index = grandParent.children.indexOf(parent);
			grandParent.children[index] = replacement;
		}
	};
}
