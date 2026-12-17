/*
 * 元: @astrojs/markdown-remark 7.2.2 の dist/rehype-shiki.js と dist/highlight.js
 * MIT License, Copyright (c) 2021 Fred K. Schott。全文は packages/content/LICENSE-astro
 *
 * 変えたところ:
 * - 色付けしない言語（excludeLangs）を、引数の 2 つ目から設定の中に移した
 * - Shiki が文字列を返す場合の分岐を捨てた。ここの Shiki は hast だけを返す
 */
import type { Element, ElementContent, Root } from "hast";
import { toText } from "hast-util-to-text";
import { visitParents } from "unist-util-visit-parents";
import {
	type CreateShikiHighlighterOptions,
	createShikiHighlighter,
	type ShikiHighlightOptions,
} from "./highlighter";

export type ShikiConfig = CreateShikiHighlighterOptions &
	Pick<ShikiHighlightOptions, "wrap" | "defaultColor" | "transformers"> & {
		/** 色付けしない言語。math は常に色付けしない。 */
		excludeLangs?: string[];
	};

/** 数式は rehype-katex などが後で描くので、色付けで壊さない。 */
const defaultExcludeLanguages = ["math"];

const languagePattern = /\blanguage-(\S+)\b/;

/** pre > code のコードブロックを Shiki で色付けした pre に差し替える。 */
export function rehypeShiki(config: ShikiConfig = {}) {
	let highlighterAsync: ReturnType<typeof createShikiHighlighter> | undefined;

	return async (tree: Root) => {
		highlighterAsync ??= createShikiHighlighter({
			langs: config.langs,
			theme: config.theme,
			themes: config.themes,
			langAlias: config.langAlias,
		});
		const highlighter = await highlighterAsync;
		const excludeLanguages = [...defaultExcludeLanguages, ...(config.excludeLangs ?? [])];

		const nodes: { node: Element; language: string; parent: Element; grandParent: Element | Root }[] =
			[];
		visitParents(tree, { type: "element", tagName: "code" }, (node, ancestors) => {
			const parent = ancestors.at(-1);
			if (parent?.type !== "element" || parent.tagName !== "pre") return;
			if (parent.children.length !== 1) return;

			let languageMatch: RegExpExecArray | null | undefined;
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
				grandParent: ancestors.at(-2) as Element | Root,
			});
		});

		for (const { node, language, grandParent, parent } of nodes) {
			// remark-rehype は meta を data.meta に、MDX の一部のプラグインは properties.metastring に置く
			const meta =
				(node.data as { meta?: string } | undefined)?.meta ??
				(node.properties.metastring as string | undefined) ??
				undefined;
			const code = toText(node, { whitespace: "pre" });
			const result = await highlighter.codeToHast(code, language, {
				meta,
				wrap: config.wrap,
				defaultColor: config.defaultColor,
				transformers: config.transformers,
			});

			const replacement = result.children[0] as ElementContent;
			const index = grandParent.children.indexOf(parent);
			grandParent.children[index] = replacement;
		}
	};
}
