import type { SSGPlugin } from "hono/ssg";

/**
 * 描画に失敗したページがあれば、ビルドを止める。
 * 既定では 200 以外のページが書き出されないだけで、ビルドは成功し、ページが欠けたまま公開される。
 */
export const failOnError: SSGPlugin = {
  afterResponseHook: (res) => {
    if (res.status >= 500) throw new Error("描画に失敗したページがある（原因は上のエラー）");
    return res;
  },
};
