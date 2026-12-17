/*
 * 元: ashunar0-site-hono（ashunar0/ashunar0-site-hono）の src/infrastructure/markdown/local-image.ts
 */

/** 表示に使う画像の URL と大きさ。 */
export type ResolvedImage = { src: string; width: number; height: number };

export type LocalImageOptions = {
	/** 相対パスで書かれた画像（例: ./media/a.png）の、表示に使う URL と大きさを返す。 */
	resolveImage: (src: string) => Promise<ResolvedImage>;
};

/** hast の必要な部分だけ。unified の型を引くほどの構造ではない。 */
interface Node {
	type: string;
	tagName?: string;
	properties?: Record<string, unknown>;
	children?: Node[];
}

function localImagesIn(node: Node): Node[] {
	const src = node.tagName === "img" ? node.properties?.src : undefined;
	const isLocal = typeof src === "string" && src.startsWith(".");
	return [...(isLocal ? [node] : []), ...(node.children ?? []).flatMap(localImagesIn)];
}

/**
 * 相対パス（./media/a.png）で書かれた画像を、表示用の URL に差し替える。
 * width / height を付けるのは、読み込みで本文がずれないようにするため。
 */
export function rehypeLocalImage({ resolveImage }: LocalImageOptions) {
	return async (tree: Node) => {
		await Promise.all(
			localImagesIn(tree).map(async (node) => {
				const { src, width, height } = await resolveImage(String(node.properties?.src));
				const alt = node.properties?.alt ?? "";
				node.properties = { alt, loading: "lazy", decoding: "async", width, height, src };
			}),
		);
	};
}
