// @ts-check

/**
 * 描画に失敗したページがあれば、ビルドを止める。
 * 既定では 200 以外のページが書き出されないだけで、ビルドは成功し、ページが欠けたまま公開される。
 * @type {import("hono/ssg").SSGPlugin}
 */
export const failOnError = {
  afterResponseHook: (res) => {
    if (res.status >= 500) throw new Error("描画に失敗したページがある（原因は上のエラー）");
    return res;
  },
};
