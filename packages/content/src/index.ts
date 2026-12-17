// .md を HTML にする
export {
	createMarkdownProcessor,
	type MarkdownProcessor,
	type MarkdownProcessorOptions,
	type MarkdownRenderResult,
} from "./markdown/processor";
export type { ContentPluginOptions } from "./markdown/pipeline";
export type { MarkdownHeading } from "./markdown/headings";
export {
	parseFrontmatter,
	type ParseFrontmatterOptions,
	type ParseFrontmatterResult,
} from "./markdown/frontmatter";
export { toPlainText } from "./markdown/plain-text";

// MDX に .md と同じプラグインの組を渡す
export { mdxOptions, type MdxOptions } from "./mdx/options";
export { readMdxModules, type MdxEntry, type MdxModule } from "./mdx/modules";

// Shiki の設定と transformer
export type { ShikiConfig } from "./shiki/rehype-shiki";
export { lineMarks } from "./shiki/line-marks";

// remark / rehype プラグイン（remarkPlugins / rehypePlugins に渡す）
export { remarkFigure } from "./plugins/figure";
export { remarkLinkCard, type LinkCardOptions, type LinkPreview } from "./plugins/link-card";
export {
	rehypeLocalImage,
	type LocalImageOptions,
	type ResolvedImage,
} from "./plugins/local-image";
