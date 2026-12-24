/*
 * コードの行のマーカー（`// [!code ++]` など）だけを使うときのエントリーポイント（"./line-marks"）。
 *
 * "./config" から読み込むと Shiki のすべての言語がバンドルに入るので、Worker やブラウザのコードではこちらを使う。
 * 型は line-marks.d.ts に手で書く。
 */
export { LINE_MARK, lineMarks } from "./shiki/line-marks.js";
