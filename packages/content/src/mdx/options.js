/*
 * @mdx-js/mdx（と @mdx-js/rollup）に渡す設定。.md と同じプラグインの組を使う。
 *
 * 並べ方は @astrojs/mdx と同じく、rehype-raw を最初に置く。リンクカードなどの remark プラグインが
 * 作った HTML の文字列（raw）は、MDX の JSX に直す前に要素にしておかないと MDX が扱えないため。
 */
import yaml from "js-yaml";
import rehypeRaw from "rehype-raw";
import remarkFrontmatter from "remark-frontmatter";
import remarkMdxFrontmatter from "remark-mdx-frontmatter";
import { contentPlugins } from "../markdown/pipeline.js";
import { rehypeExportHeadings } from "./export-headings.js";
import { rehypeImportImages } from "./import-images.js";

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
 * @typedef {object} MdxOnlyOptions
 * @property {boolean} [frontmatter]
 *   先頭の YAML の frontmatter（`---`）を `export const meta` にする。既定は無効（`export const meta` を自分で書く）。
 *   YAML は .md の parseFrontmatter と同じ js-yaml で読む。frontmatter の無いファイルの meta は undefined。
 * @property {boolean} [importImages]
 *   相対パスの画像（`![](media/a.webp)`）を import に変え、Vite の asset にする。既定は無効。
 *   画像のファイルから読んだ width・height と、loading="lazy"・decoding="async" も付ける。
 */

/** @typedef {ContentPluginOptions & MdxOnlyOptions} MdxContentOptions */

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
 *   mdx({ jsxImportSource: "hono/jsx", ...mdxOptions({ frontmatter: true, importImages: true }) })
 *
 * @param {MdxContentOptions} [options]
 * @returns {MdxOptions}
 */
export function mdxOptions({ frontmatter = false, importImages = false, ...options } = {}) {
	const { remarkPlugins, rehypePlugins } = contentPlugins(options, { mdx: true });
	/** @type {PluggableList} */
	const frontmatterPlugins = [
		remarkFrontmatter,
		[remarkMdxFrontmatter, { name: "meta", parsers: { yaml: yaml.load } }],
	];
	return {
		remarkPlugins: [...(frontmatter ? frontmatterPlugins : []), ...remarkPlugins],
		rehypePlugins: [
			[rehypeRaw, { passThrough: mdxNodeTypes }],
			...rehypePlugins,
			...(importImages ? [rehypeImportImages] : []),
			rehypeExportHeadings,
		],
		remarkRehypeOptions: { allowDangerousHtml: true },
	};
}
