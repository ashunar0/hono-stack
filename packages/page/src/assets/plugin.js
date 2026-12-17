// @ts-check

/**
 * ビルドしたあとの URL。`src/client.ts` → `/assets/client.js`。
 * url.ts の assetUrl にも同じ処理がある（vite.config.ts から読むファイルは TS を import できないため）。
 * @param {string} path
 */
export function builtUrl(path) {
  const file = /** @type {string} */ (path.split("/").at(-1));
  return "/assets/" + file.replace(/\.(tsx?|jsx?|mts|mjs)$/, ".js");
}

/**
 * ページから読む CSS と JS を、決まった名前（`assets/<ファイル名>`）で書き出す。
 * HTML が assetUrl で同じ名前を指すので、名前にハッシュを付けない。
 * @param {string[]} inputs
 * @returns {import("vite").Plugin}
 */
export function pageAssets(inputs) {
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
