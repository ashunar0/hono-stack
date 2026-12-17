/*
 * @mdx-js/mdx（と @mdx-js/rollup）に渡す設定。.md と同じプラグインの組を使う。
 *
 * 並べ方は @astrojs/mdx と同じく、rehype-raw を最初に置く。リンクカードなどの remark プラグインが
 * 作った HTML の文字列（raw）は、MDX の JSX に直す前に要素にしておかないと MDX が扱えないため。
 */
import rehypeRaw from "rehype-raw";
import { contentPlugins } from "../markdown/pipeline.js";
import { rehypeExportHeadings } from "./export-headings.js";

/** @import { PluggableList } from "unified" */
/** @import { ContentPluginOptions } from "../markdown/pipeline.js" */

/** rehype-raw が触らずに通す、MDX だけにある節の種類。 */
const mdxNodeTypes = [
	"mdxFlowExpression",
	"mdxJsxFlowElement",
	"mdxJsxTextElement",
	"mdxTextExpression",
	"mdxjsEsm",
];

/**
 * @typedef {object} MdxOptions
 * @property {PluggableList} remarkPlugins
 * @property {PluggableList} rehypePlugins
 * @property {{ allowDangerousHtml: true }} remarkRehypeOptions
 */

/**
 * MDX の compile に渡す設定を作る。.md の createMarkdownProcessor と同じ設定を受け取る。
 * 見出しの一覧は、MDX のモジュールから `export const headings` として読める。
 *
 *   mdx({ jsxImportSource: "hono/jsx", ...mdxOptions({ shiki: { theme: "github-dark" } }) })
 *
 * @param {ContentPluginOptions} [options]
 * @returns {MdxOptions}
 */
export function mdxOptions(options = {}) {
	const { remarkPlugins, rehypePlugins } = contentPlugins(options, { mdx: true });
	return {
		remarkPlugins,
		rehypePlugins: [
			[rehypeRaw, { passThrough: mdxNodeTypes }],
			...rehypePlugins,
			rehypeExportHeadings,
		],
		remarkRehypeOptions: { allowDangerousHtml: true },
	};
}
