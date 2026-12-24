/*
 * line-marks.js の型。手で書いている。
 * 中身の JS の JSDoc と食い違わないことは test/config-types.ts の型チェックで確かめる。
 */
import type { ShikiTransformer } from "shiki";

/**
 * 行末のマーカーに一致する正規表現。手前の空白も含む。1 つ目のグループは `++` か `highlight`。
 * `lineMarks` と同じ規則でマーカーを探すときに使う（エディタでマーカーを隠すなど）。
 */
export const LINE_MARK: RegExp;

/**
 * Shiki の transformer。行末の `// [!code ++]` の行に `diff add`、`// [!code highlight]` の行に
 * `highlighted` の class を付け、印を消す。pre には `has-diff` / `has-highlighted` が付く。
 */
export const lineMarks: ShikiTransformer;
