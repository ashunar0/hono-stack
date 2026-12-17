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
 * 入口を、決まった名前（`assets/<ファイル名>`）で書き出す Rolldown の設定。
 * HTML が assetUrl で同じ名前を指すので、名前にハッシュを付けない。
 * CSS は、入口に書いた CSS と、入口の JS が import した CSS（`<入口の名前>.css`）を決まった名前にする。
 * @param {string[]} inputs
 */
function fixedNames(inputs) {
  const urls = inputs.map(builtUrl);
  const duplicate = urls.find((url, i) => urls.indexOf(url) !== i);
  if (duplicate) throw new Error(`書き出すと同じ名前になるファイルがある: ${duplicate}`);
  const fixed = new Set(urls.map((url) => /** @type {string} */ (url.split("/").at(-1)).replace(/\.js$/, ".css")));

  return {
    input: inputs,
    output: {
      entryFileNames: "assets/[name].js",
      chunkFileNames: "assets/[name]-[hash].js",
      // 入口の CSS だけ決まった名前にし、画像やフォントなどはハッシュを付ける
      /** @param {{ names: string[] }} asset */
      assetFileNames: ({ names }) =>
        names.some((name) => fixed.has(name)) ? "assets/[name][extname]" : "assets/[name]-[hash][extname]",
    },
  };
}

/**
 * ページから読む CSS と JS を、決まった名前で書き出す（`vite build`。サーバーは静的書き出しが描く形）。
 * @param {string[]} inputs
 * @returns {import("vite").Plugin}
 */
export function pageAssets(inputs) {
  const rollupOptions = fixedNames(inputs);
  return {
    name: "hono-stack-page:assets",
    apply: (_, env) => env.command === "build" && !env.isSsrBuild,
    config: () => ({ build: { rollupOptions } }),
  };
}

/**
 * ページから読む CSS と JS を、決まった名前で client の環境にだけ書き出す（@cloudflare/vite-plugin と並べる形）。
 * build.rollupOptions に書くと、Worker の環境の入口まで差し替わるため。
 * @param {string[]} inputs
 * @returns {import("vite").Plugin}
 */
export function clientAssets(inputs) {
  const rolldownOptions = fixedNames(inputs);
  return {
    name: "hono-stack-page:assets",
    apply: "build",
    config: () => ({ environments: { client: { build: { rolldownOptions } } } }),
  };
}
