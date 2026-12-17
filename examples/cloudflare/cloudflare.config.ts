import { bindings, defineConfig, exports } from "cf/config";

// @cloudflare/vite-plugin が読む Worker の設定。静的なファイルの置き場所は書かない
// （@cloudflare/vite-plugin が client の環境の出力を assets にする）
export default defineConfig({
  worker: {
    name: "example-cloudflare",
    compatibilityDate: "2026-11-01",
    // import して渡すと、この設定ファイルの型チェックが Worker の中身まで読むので、パスで書く
    entrypoint: "./src/index.ts",
    env: {
      COUNTER: bindings.durableObject({ worker: "example-cloudflare", exportName: "Counter" }),
    },
    exports: {
      Counter: exports.durableObject({ storage: "sqlite" }),
    },
  },
});
