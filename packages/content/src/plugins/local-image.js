/*
 * 元: ashunar0-site-hono（ashunar0/ashunar0-site-hono）の src/infrastructure/markdown/local-image.ts
 */

/**
 * 表示に使う画像の URL と大きさ。
 * @typedef {{ src: string; width: number; height: number }} ResolvedImage
 */

/**
 * @typedef {object} LocalImageOptions
 * @property {(src: string) => Promise<ResolvedImage>} resolveImage
 *   相対パスで書かれた画像（例: ./media/a.png）の、表示に使う URL と大きさを返す。
 */

/**
 * hast の必要な部分だけ。unified の型を引くほどの構造ではない。
 * @typedef {{ type: string; tagName?: string; properties?: Record<string, unknown>; children?: Node[] }} Node
 */

/**
 * @param {Node} node
 * @returns {Node[]}
 */
function localImagesIn(node) {
	const src = node.tagName === "img" ? node.properties?.src : undefined;
	const isLocal = typeof src === "string" && src.startsWith(".");
	return [...(isLocal ? [node] : []), ...(node.children ?? []).flatMap(localImagesIn)];
}

/**
 * 相対パス（./media/a.png）で書かれた画像を、表示用の URL に差し替える。
 * width / height を付けるのは、読み込みで本文がずれないようにするため。
 *
 * @param {LocalImageOptions} options
 */
export function rehypeLocalImage({ resolveImage }) {
	/** @param {Node} tree */
	return async (tree) => {
		await Promise.all(
			localImagesIn(tree).map(async (node) => {
				const { src, width, height } = await resolveImage(String(node.properties?.src));
				const alt = node.properties?.alt ?? "";
				node.properties = { alt, loading: "lazy", decoding: "async", width, height, src };
			}),
		);
	};
}
