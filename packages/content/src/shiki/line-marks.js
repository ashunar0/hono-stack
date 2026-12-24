/*
 * 元: gs-textbook（ashunar0/gs-textbook）の astro.config.mjs の lineMarks
 */
/** @import { ShikiTransformer } from "shiki" */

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
// 空白が長く続く行でも遅くならない形にしてある。空白の途中からは探さず、`\s*` を 2 つ続けて並べない
export const LINE_MARK = /(?<!\s)\s*(?:\/\/|\/\*|<!--)\s*\[!code (\+\+|highlight)\]\s*(?:(?:\*\/|-->)\s*)?$/;

/** @typedef {"++" | "highlight"} Mark */

/** @type {Record<Mark, string[]>} */
const MARK_CLASS = { "++": ["diff", "add"], highlight: ["highlighted"] };

/**
 * 1 回の描画で読んだ印（行番号 → 印）。preprocess で読み、line / pre で使う。
 * `this.meta` はその 1 回の描画にだけ付いてくるので、それを鍵にする
 * @type {WeakMap<object, Map<number, Mark>>}
 */
const marksOf = new WeakMap();

/** @type {ShikiTransformer} */
export const lineMarks = {
	name: "line-marks",
	preprocess(code) {
		/** @type {Map<number, Mark>} */
		const marks = new Map();
		const lines = code.split("\n").map((line, i) => {
			const m = line.match(LINE_MARK);
			if (!m) return line;
			marks.set(i + 1, /** @type {Mark} */ (m[1]));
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
