import type { Program } from "estree";
import { valueToEstree } from "estree-util-value-to-estree";
import type { Root, RootContent } from "hast";
import type { VFile } from "vfile";

/**
 * rehypeHeadingIds が取り出した見出しを、MDX のモジュールから `export const headings` で読めるようにする。
 * rehypeHeadingIds のあとに置く。
 */
export function rehypeExportHeadings() {
	return (tree: Root, file: VFile) => {
		const estree: Program = {
			type: "Program",
			sourceType: "module",
			body: [
				{
					type: "ExportNamedDeclaration",
					specifiers: [],
					attributes: [],
					declaration: {
						type: "VariableDeclaration",
						kind: "const",
						declarations: [
							{
								type: "VariableDeclarator",
								id: { type: "Identifier", name: "headings" },
								init: valueToEstree(file.data.headings ?? []),
							},
						],
					},
				},
			],
		};
		// mdxjsEsm は MDX だけにある節で、hast の型には無い
		tree.children.unshift({ type: "mdxjsEsm", value: "", data: { estree } } as unknown as RootContent);
	};
}
