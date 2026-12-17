/*
 * 元: @astrojs/markdown-remark 7.2.2 の dist/rehype-collect-headings.js
 * MIT License, Copyright (c) 2021 Fred K. Schott。全文は packages/content/LICENSE-astro
 *
 * 変えたところ:
 * - 取り出した見出しの置き場所を file.data.astro.headings から file.data.headings にした
 * - MDX かどうかを、ファイル名（.mdx で終わるか）ではなく引数で決めるようにした。
 *   @mdx-js/mdx の compile に文字列だけを渡すと、ファイル名が無く .md として扱われるため
 * - MDX の見出しの {frontmatter.title} を frontmatter の値に置き換える処理を捨てた。
 *   Astro が YAML の frontmatter を MDX に渡すときだけ働くもので、ここの MDX は export const meta を使う
 */
import Slugger from "github-slugger";
import type { Element, Root, RootContent } from "hast";
import { visit } from "unist-util-visit";
import type { VFile } from "vfile";

/** 目次に使う見出し。slug は見出しの要素に付けた id。 */
export type MarkdownHeading = { depth: number; slug: string; text: string };

declare module "vfile" {
	interface DataMap {
		/** rehypeHeadingIds が取り出した見出し。 */
		headings: MarkdownHeading[];
	}
}

const rawNodeTypes = new Set(["text", "raw", "mdxTextExpression"]);
const codeTagNames = new Set(["code", "pre"]);

type Options = {
	/**
	 * MDX として扱うか。MDX では、見出しの中の式（{...}）を中身の文字のまま含める。
	 * .md では、文字の { を ${ に置き換える（Astro と同じ）。
	 */
	mdx: boolean;
};

/**
 * h1〜h6 に id を付け、見出しの一覧を file.data.headings に入れる。
 * id がすでにある見出しはそのまま使う。id は GitHub と同じ規則（github-slugger）で作る。
 */
export function rehypeHeadingIds({ mdx: isMDX }: Options) {
	return (tree: Root, file: VFile) => {
		const headings: MarkdownHeading[] = [];
		const slugger = new Slugger();

		visit(tree, (node) => {
			if (node.type !== "element") return;
			const { tagName } = node;
			if (tagName[0] !== "h") return;
			const [, level] = /h([0-6])/.exec(tagName) ?? [];
			if (!level) return;
			const depth = Number.parseInt(level);

			let text = "";
			visit(node, (child: RootContent, _, parent) => {
				if (child.type === "element" || parent == null) return;
				if (!("value" in child) || typeof child.value !== "string") return;
				// 見出しの中に直接書いたタグ（<span> など）は文字に含めない
				if (child.type === "raw" && /^\n?<.*>\n?$/.test(child.value)) return;
				if (!rawNodeTypes.has(child.type)) return;

				if (isMDX || codeTagNames.has((parent as Element).tagName)) {
					text += child.value;
				} else {
					text += child.value.replace(/\{/g, "${");
				}
			});

			node.properties = node.properties || {};
			if (typeof node.properties.id !== "string") {
				node.properties.id = slugger.slug(text);
			}
			headings.push({ depth, slug: node.properties.id as string, text });
		});

		file.data.headings = headings;
	};
}
