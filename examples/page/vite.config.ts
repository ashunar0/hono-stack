import { honoPage } from "@ashunar0/hono-stack-page/vite";
import { defineConfig } from "vite";

// `vp build` で静的なファイルと JS を、`vp build --ssr` でリクエストごとに描く Worker を作る。
export default defineConfig({
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  plugins: [
    honoPage({
      entry: "src/index.ts",
      collectCss: true,
      assets: ["src/client.ts", "src/apps/workspace/workspace.tsx", "src/styles.css"],
    }),
  ],
});
