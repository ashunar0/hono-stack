/*
 * config.d.ts・line-marks.d.ts（手で書いた型）と、中身の JS の JSDoc の型が食い違わないことを、型チェック（pnpm check）で確かめる。
 * 実行はしない。中身の JS は .d.ts の無いファイルから直に読み、JSDoc の型を使わせる。
 */
import type * as Entry from "../src/config";
import type * as LineMarksEntry from "../src/line-marks";
import type * as Pipeline from "../src/markdown/pipeline.js";
import type * as Headings from "../src/markdown/headings.js";
import type * as Options from "../src/mdx/options.js";
import type * as LineMarks from "../src/shiki/line-marks.js";
import type * as RehypeShiki from "../src/shiki/rehype-shiki.js";
import type * as Figure from "../src/plugins/figure.js";
import type * as LinkCard from "../src/plugins/link-card.js";
import type * as LocalImage from "../src/plugins/local-image.js";

/** A と B が同じ型でなければ false になる。 */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Check<T extends true> = T;

export type Checks = [
	// 関数と値。remark / rehype プラグインは引数（設定）だけを比べる。中身の JS は木の型に、
	// 必要な部分だけを書いた自前の Node を使っていて、hast / mdast の Root とは形が違うため
	Check<Same<Parameters<typeof Entry.contentPlugins>, Parameters<typeof Pipeline.contentPlugins>>>,
	Check<Same<ReturnType<typeof Entry.contentPlugins>, ReturnType<typeof Pipeline.contentPlugins>>>,
	Check<Same<typeof Entry.mdxOptions, typeof Options.mdxOptions>>,
	Check<Same<typeof Entry.lineMarks, typeof LineMarks.lineMarks>>,
	Check<Same<typeof LineMarksEntry, typeof LineMarks>>,
	Check<Same<Parameters<typeof Entry.remarkLinkCard>, Parameters<typeof LinkCard.remarkLinkCard>>>,
	Check<Same<Parameters<typeof Entry.rehypeLocalImage>, Parameters<typeof LocalImage.rehypeLocalImage>>>,
	Check<Same<Parameters<typeof Entry.remarkFigure>, Parameters<typeof Figure.remarkFigure>>>,
	// 型
	Check<Same<Entry.ContentPluginOptions, Pipeline.ContentPluginOptions>>,
	Check<Same<Entry.ContentPlugins, Pipeline.ContentPlugins>>,
	Check<Same<Entry.MarkdownHeading, Headings.MarkdownHeading>>,
	Check<Same<Entry.ShikiConfig, RehypeShiki.ShikiConfig>>,
	Check<Same<Entry.MdxOptions, Options.MdxOptions>>,
	Check<Same<Entry.MdxOnlyOptions, Options.MdxOnlyOptions>>,
	Check<Same<Entry.MdxContentOptions, Options.MdxContentOptions>>,
	Check<Same<Entry.LinkPreview, LinkCard.LinkPreview>>,
	Check<Same<Entry.LinkCardOptions, LinkCard.LinkCardOptions>>,
	Check<Same<Entry.LinkCardClassNames, LinkCard.LinkCardClassNames>>,
	Check<Same<Entry.ResolvedImage, LocalImage.ResolvedImage>>,
	Check<Same<Entry.LocalImageOptions, LocalImage.LocalImageOptions>>,
];
