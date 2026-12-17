/*
 * vite.config.ts などの設定から読む入口（"./config"）。
 *
 * Vite は vite.config.ts が import するパッケージを変換せずに Node に読ませるので、
 * ここから先（このファイルが import するもの全部）は JS で書く。型は config.d.ts に手で書く。
 * アプリのコードから呼ぶもの（createMarkdownProcessor など）は "." の入口（index.ts）にある。
 */
export { contentPlugins } from "./markdown/pipeline.js";
export { mdxOptions } from "./mdx/options.js";
export { lineMarks } from "./shiki/line-marks.js";
export { remarkFigure } from "./plugins/figure.js";
export { remarkLinkCard } from "./plugins/link-card.js";
export { rehypeLocalImage } from "./plugins/local-image.js";
