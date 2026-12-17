/*
 * 元: ashunar0-site-hono（ashunar0/ashunar0-site-hono）の src/infrastructure/markdown/plain-text.ts
 *
 * 検索の索引に入れる文章を取り出す。
 *
 * 変えたところ: 元は HTML にする処理をまるごと走らせて途中の木を拾っていた。
 * ここでは remark-parse と GFM で木を作るだけにし、同期の関数にした。取り出す文章は同じ
 */
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

/** mdast の必要な部分だけ。unified の型を引くほどの構造ではない。 */
interface Node {
	type: string;
	url?: string;
	value?: string;
	children?: Node[];
}

/** 文の途中に現れるもの。前後をつなげて 1 つの文にする。 */
const INLINE = new Set(["text", "inlineCode", "emphasis", "strong", "delete", "link"]);

function textOf(node: Node): string {
	// 記事に直接書いた SVG などのタグは、文章ではないので除く
	if (node.type === "html") return "";
	if (!node.children) return node.value ?? (node.type === "break" ? " " : "");

	const text = node.children
		.map((child) => (INLINE.has(child.type) ? textOf(child) : ` ${textOf(child)} `))
		.join("");
	// 裸の URL はリンクカードなどになり、文字としては読まれない
	return node.type === "link" && text === node.url ? "" : text;
}

/** Markdown から、記号やタグを除いた文章だけを取り出す。 */
export function toPlainText(markdown: string): string {
	// 引用符などは置き換えない（smartypants を使わない）。書いたとおりの語で当たらなくなる
	const processor = unified().use(remarkParse).use(remarkGfm);
	const tree = processor.runSync(processor.parse(markdown)) as Node;
	return textOf(tree).replace(/\s+/g, " ").trim();
}
