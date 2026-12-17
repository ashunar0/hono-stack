// @ts-check
import { relative } from "node:path";
import { fileURLToPath } from "node:url";

const ISLAND = /\.island\.tsx$/;
const WRAPPED = "?island";
const serverModule = fileURLToPath(new URL("./server.ts", import.meta.url));

/**
 * サーバーで `*.island.tsx` を import したら、元の部品を包んだモジュールを代わりに返す。
 * 元のファイルは書き換えない。ブラウザ側では何もしない。
 * @returns {import("vite").Plugin}
 */
export function islands() {
  let root = "";
  return {
    name: "hono-stack-page:islands",
    enforce: "pre",
    configResolved(config) {
      root = config.root;
    },
    async resolveId(source, importer, options) {
      if (!options.ssr || !source.includes(".island")) return;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!resolved || !ISLAND.test(resolved.id)) return;
      // 包んだモジュールからの import だけは、元の部品に通す
      return importer?.endsWith(WRAPPED) ? resolved : resolved.id + WRAPPED;
    },
    load(id) {
      if (!id.endsWith(WRAPPED)) return;
      const file = id.slice(0, -WRAPPED.length);
      // ブラウザ側の import.meta.glob("/src/**/*.island.tsx") のキーと同じ形（ルートからの / 始まり）にする
      const name = "/" + relative(root, file).replaceAll("\\", "/");
      return [
        `import * as island from ${JSON.stringify(file)};`,
        `import { wrapIsland } from ${JSON.stringify(serverModule)};`,
        `export default wrapIsland(${JSON.stringify(name)}, island);`,
      ].join("\n");
    },
  };
}
