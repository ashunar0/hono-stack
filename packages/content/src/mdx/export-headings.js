import { valueToEstree } from "estree-util-value-to-estree";

/** @import { Program } from "estree" */
/** @import { Root, RootContent } from "hast" */
/** @import { VFile } from "vfile" */

/**
 * rehypeHeadingIds が取り出した見出しを、MDX のモジュールから `export const headings` で読めるようにする。
 * rehypeHeadingIds のあとに置く。
 */
export function rehypeExportHeadings() {
	/**
	 * @param {Root} tree
	 * @param {VFile} file
	 */
	return (tree, file) => {
		/** @type {Program} */
		const estree = {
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
		tree.children.unshift(
			/** @type {RootContent} */ (/** @type {unknown} */ ({ type: "mdxjsEsm", value: "", data: { estree } })),
		);
	};
}
