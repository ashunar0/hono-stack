// @ts-check
// vite.config.ts から読むファイルは JS で書く。Vite は設定ファイルの import を Node にそのまま読ませるので、
// TS だと読み込めない（とくに node_modules の中にあるとき）。型は vite.d.ts に書く。
import devServer from "@hono/vite-dev-server";
import { pageAssets } from "./assets/plugin.js";
import { reloadOnServerChange } from "./dev-server/reload.js";
import { islands } from "./islands/plugin.js";
import { staticPages, workerBuild } from "./ssg/plugin.js";

/** @param {import("./vite").HonoPageOptions} options */
export function honoPage({ entry, assets, devServer: devOptions, ssg }) {
  return [
    islands(),
    pageAssets(assets),
    devServer({ handleHotUpdate: reloadOnServerChange, ...devOptions, entry }),
    staticPages({ ...ssg, entry }),
    workerBuild(),
  ];
}
