/*
 * 元: hono-islands（手元だけのリポジトリ）の src/infrastructure/mdx.ts の contentPart と MdxContent
 */
import { type FC, jsx } from "hono/jsx";
import * as v from "valibot";

/** MDX の本文。components で、Markdown から作られる要素（pre など）や MDX の部品を差し替えられる。 */
export type MdxContent = FC<{ components?: Record<string, FC<any>> }>;

/**
 * MDX から呼ぶ部品の props を、サーバーで描くときに検証する。
 * MDX の中は型検査されないので、書き間違いはここで見つける。
 */
export function contentPart<T extends v.GenericSchema<any, Record<string, unknown>>>(
	name: string,
	schema: T,
	Component: FC<v.InferOutput<T>>,
): FC<v.InferInput<T>> {
	return (props) => {
		const result = v.safeParse(schema, props);
		if (!result.success) {
			throw new Error(`<${name}> の props が不正:\n${v.summarize(result.issues)}`);
		}
		return jsx(Component as FC<any>, result.output);
	};
}
