import type { Plugin } from "vite";
import { builtUrl } from "./name";

/**
 * ページから読む CSS と JS を、決まった名前（`assets/<ファイル名>`）で書き出す。
 * HTML が assetUrl で同じ名前を指すので、名前にハッシュを付けない。
 */
export function pageAssets(inputs: string[]): Plugin {
  const urls = inputs.map(builtUrl);
  const duplicate = urls.find((url, i) => urls.indexOf(url) !== i);
  if (duplicate) throw new Error(`書き出すと同じ名前になるファイルがある: ${duplicate}`);
  const fixed = new Set(urls.map((url) => url.split("/").at(-1)));

  return {
    name: "hono-stack-page:assets",
    apply: (_, env) => env.command === "build" && !env.isSsrBuild,
    config: () => ({
      build: {
        rollupOptions: {
          input: inputs,
          output: {
            entryFileNames: "assets/[name].js",
            chunkFileNames: "assets/[name]-[hash].js",
            // 入口の CSS だけ決まった名前にし、画像やフォントなどはハッシュを付ける
            assetFileNames: ({ names }) =>
              names.some((name) => fixed.has(name)) ? "assets/[name][extname]" : "assets/[name]-[hash][extname]",
          },
        },
      },
    }),
  };
}
