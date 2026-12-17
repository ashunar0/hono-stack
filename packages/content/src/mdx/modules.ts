/*
 * 元: hono-islands（手元だけのリポジトリ）の src/infrastructure/mdx.ts の readMdxModules
 *
 * 変えたところ:
 * - 本文の型を Hono JSX の FC に決めず、引数から受け取るようにした。Hono に依存しないため
 * - 見出しの一覧（mdxOptions が足す export const headings）も返すようにした
 */
import * as v from "valibot";
import type { MarkdownHeading } from "../markdown/headings";

/** import.meta.glob で読んだ MDX のモジュール。Content は本文の部品の型（Hono JSX なら hono の MdxContent）。 */
export type MdxModule<Content = unknown> = {
	default: Content;
	meta: unknown;
	headings?: MarkdownHeading[];
};

export type MdxEntry<Meta, Content> = {
	/** ファイル名から .mdx を除いたもの。 */
	slug: string;
	meta: Meta;
	headings: MarkdownHeading[];
	Content: Content;
};

/**
 * import.meta.glob で読んだ MDX の `export const meta` を検証して返す。slug はファイル名。
 * meta が不正なとき、見出しの一覧が無い（mdxOptions を渡し忘れた）ときは投げる。
 */
export function readMdxModules<T extends v.GenericSchema, Content>(
	modules: Record<string, MdxModule<Content>>,
	schema: T,
): MdxEntry<v.InferOutput<T>, Content>[] {
	return Object.entries(modules).map(([path, module]) => {
		const meta = v.safeParse(schema, module.meta);
		if (!meta.success) throw new Error(`${path} の meta が不正:\n${v.summarize(meta.issues)}`);
		if (!module.headings) {
			throw new Error(`${path} に headings が無い。MDX の設定に mdxOptions() を渡しているか確かめる`);
		}

		const slug = path.split("/").at(-1)!.replace(/\.mdx$/, "");
		return { slug, meta: meta.output, headings: module.headings, Content: module.default };
	});
}
