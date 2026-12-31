import { fileURLToPath } from "node:url";
import { mdxOptions } from "@ashunar0/hono-stack-content/config";
import { honoPage } from "@ashunar0/hono-stack-page/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import mdx from "@mdx-js/rollup";
import { defineConfig } from "vite";

const src = fileURLToPath(new URL("./src", import.meta.url));
// 教材は別のリポジトリにある想定で、プロジェクトの外（隣のフォルダ）に置いている
const content = fileURLToPath(new URL("../cloudflare-content", import.meta.url));

// 開発サーバー・ビルド・プレビューは @cloudflare/vite-plugin が workerd で動かす。
// honoPage は島、ページから読む JS と CSS の書き出し、再読み込みだけを受け持つ
export default defineConfig({
  resolve: { alias: { "@": src, "@content": content } },
  // プロジェクトの外（教材）のファイルも返せるようにする。allow を書くと既定が消えるので、プロジェクトも並べる
  server: { fs: { allow: [fileURLToPath(new URL(".", import.meta.url)), content] } },
  plugins: [
    { enforce: "pre", ...mdx({ jsxImportSource: "hono/jsx", ...mdxOptions({ frontmatter: true, importImages: true }) }) },
    honoPage({
      runtime: "cloudflare",
      collectCss: true,
      assets: ["src/client.ts", "src/apps/editor/editor.tsx", "src/styles.css"],
    }),
    cloudflare(),
  ],
});
