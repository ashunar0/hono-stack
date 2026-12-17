/*
 * MDX の Markdown の画像（`![](media/a.webp)`）の相対パスを import に変え、Vite の asset にする。
 * ビルドするとハッシュ付きの名前で assets/ に書き出され、src はその URL になる（Astro の MDX と同じ動き）。
 */
import { find, html } from "property-information";
import { visit } from "unist-util-visit";

/** @import { Program } from "estree" */
/** @import { Root, RootContent, Element } from "hast" */

/** スキーム（https: や data:）、`/`、`#` で始まらない src。 */
const RELATIVE = /^(?![a-z][a-z\d+.-]*:|\/|#)./i;

/** @param {Program["body"][number]} statement */
const program = (statement) => /** @type {Program} */ ({ type: "Program", sourceType: "module", body: [statement] });

/**
 * img の属性を MDX の JSX の属性にする。className 以外は HTML の属性の名前で書く（Hono JSX はどちらも受ける）。
 * @param {string} key
 * @param {unknown} value
 */
function attribute(key, value) {
	const info = find(html, key);
	const text = Array.isArray(value) ? value.join(info.commaSeparated ? ", " : " ") : String(value);
	return { type: "mdxJsxAttribute", name: key === "className" ? key : info.attribute, value: value === true ? null : text };
}

/**
 * 相対パスの画像を import した値で描く rehype プラグイン（MDX 専用）。画像の要素を MDX の JSX（`<img src={...} />`）に置き換える。
 */
export function rehypeImportImages() {
	/** @param {Root} tree */
	return (tree) => {
		/** @type {Map<string, string>} */
		const imports = new Map();

		visit(tree, "element", (node, index, parent) => {
			const src = node.properties.src;
			if (node.tagName !== "img" || typeof src !== "string" || !RELATIVE.test(src) || !parent || index === undefined) return;

			const path = decodeURI(src);
			const specifier = /^\.\.?\//.test(path) ? path : `./${path}`;
			const name = imports.get(specifier) ?? `_image${imports.size}`;
			imports.set(specifier, name);

			const expression = program({ type: "ExpressionStatement", expression: { type: "Identifier", name } });
			const attributes = [
				{ type: "mdxJsxAttribute", name: "src", value: { type: "mdxJsxAttributeValueExpression", value: name, data: { estree: expression } } },
				...Object.entries(node.properties)
					.filter(([key, value]) => key !== "src" && value != null && value !== false)
					.map(([key, value]) => attribute(key, value)),
			];
			// mdxJsxTextElement は MDX だけにある節で、hast の型には無い
			parent.children[index] = /** @type {Element} */ (
				/** @type {unknown} */ ({ type: "mdxJsxTextElement", name: "img", attributes, children: [] })
			);
		});

		for (const [specifier, name] of imports) {
			/** @type {Program} */
			const estree = program({
				type: "ImportDeclaration",
				specifiers: [{ type: "ImportDefaultSpecifier", local: { type: "Identifier", name } }],
				source: { type: "Literal", value: specifier },
				attributes: [],
			});
			tree.children.unshift(/** @type {RootContent} */ (/** @type {unknown} */ ({ type: "mdxjsEsm", value: "", data: { estree } })));
		}
	};
}
