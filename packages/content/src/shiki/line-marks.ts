/*
 * 元: gs-textbook（ashunar0/gs-textbook）の astro.config.mjs の lineMarks
 */
import type { ShikiTransformer } from "shiki";

/**
 * 行末の `// [!code ++]` / `// [!code highlight]` を読んで、行に class を付ける。
 * コメントは `//`・ブロックコメント・`<!-- -->` のどれで書いてもよい。
 *
 * `@shikijs/transformers` の印は、色付けのあとで「コメントとして色が付いた部分」
 * から探すので、JSX のタグの間やテンプレートリテラルの中では効かない（そこの
 * `//` は文字として色が付く）。ここでは色付けの前に生の行から印を取り除くので、
 * どこに書いても効く。手前の空白ごと消すので、コピーにも残らない。
 *
 * 付く class:
 * - `// [!code ++]` の行に `diff add`、pre に `has-diff`
 * - `// [!code highlight]` の行に `highlighted`、pre に `has-highlighted`
 */
const MARK = /\s*(?:\/\/|\/\*|<!--)\s*\[!code (\+\+|highlight)\]\s*(?:\*\/|-->)?\s*$/;

type Mark = "++" | "highlight";

const MARK_CLASS: Record<Mark, string[]> = { "++": ["diff", "add"], highlight: ["highlighted"] };

/**
 * 1 回の描画で読んだ印（行番号 → 印）。preprocess で読み、line / pre で使う。
 * `this.meta` はその 1 回の描画にだけ付いてくるので、それを鍵にする
 */
const marksOf = new WeakMap<object, Map<number, Mark>>();

export const lineMarks: ShikiTransformer = {
	name: "line-marks",
	preprocess(code) {
		const marks = new Map<number, Mark>();
		const lines = code.split("\n").map((line, i) => {
			const m = line.match(MARK);
			if (!m) return line;
			marks.set(i + 1, m[1] as Mark);
			return line.slice(0, m.index);
		});
		marksOf.set(this.meta, marks);
		return lines.join("\n");
	},
	line(node, line) {
		const mark = marksOf.get(this.meta)?.get(line);
		if (mark) this.addClassToHast(node, MARK_CLASS[mark]);
	},
	pre(node) {
		const marks = [...(marksOf.get(this.meta)?.values() ?? [])];
		if (marks.includes("++")) this.addClassToHast(node, "has-diff");
		if (marks.includes("highlight")) this.addClassToHast(node, "has-highlighted");
	},
};
