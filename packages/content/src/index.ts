// アプリのコードから呼ぶものの入口（"."）。Vite が変換するので TS で書く。
// vite.config.ts から読むもの（mdxOptions、プラグイン）は "./config"（config.js）にある

// .md を HTML にする
export {
	createMarkdownProcessor,
	type MarkdownProcessor,
	type MarkdownProcessorOptions,
	type MarkdownRenderResult,
} from "./markdown/processor";
export type { ContentPluginOptions, MarkdownHeading } from "./config";
export {
	parseFrontmatter,
	type ParseFrontmatterOptions,
	type ParseFrontmatterResult,
} from "./markdown/frontmatter";
export { toPlainText } from "./markdown/plain-text";

// MDX の meta を検証して読む
export { readMdxModule, readMdxModules, type MdxEntry, type MdxModule } from "./mdx/modules";
