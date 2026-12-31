// @ts-check
// vite.config.ts から読むファイルは JS で書く。Vite は設定ファイルの import を Node にそのまま読ませるので、
// TS だと読み込めない（とくに node_modules の中にあるとき）。型は vite.d.ts に書く。
import { clientAssets, pageAssets } from "./assets/plugin.js";
import { optimizeIslandDeps } from "./dev-server/deps.js";
import { reloadOnServerChange, reloadOnWorkerChange } from "./dev-server/reload.js";
import { islands } from "./islands/plugin.js";
import { collectStyles } from "./styles/plugin.js";

/** @import { PluginOption } from "vite" */

/** @param {import("./vite").HonoPageOptions} options */
export function honoPage(options) {
  /** @type {PluginOption[]} */
  const common = [islands(), dedupeHono(), optimizeIslandDeps(options.assets)];
  if (options.collectCss) {
    common.push(collectStyles({ entry: options.runtime === "cloudflare" ? undefined : options.entry, assets: options.assets }));
  }
  if (options.runtime === "cloudflare") {
    return [...common, clientAssets(options.assets), reloadOnWorkerChange({ collectCss: options.collectCss })];
  }
  const { entry, assets, devServer: devOptions, ssg } = options;
  return [
    ...common,
    pageAssets(assets),
    // @hono/vite-dev-server と @hono/vite-ssg は、この形のときだけ要る（optional な peerDependencies）。
    // cloudflare の形では入れなくて済むよう、ここで読む
    import("@hono/vite-dev-server").then(({ default: devServer }) =>
      devServer({ handleHotUpdate: reloadOnServerChange, ...devOptions, entry }),
    ),
    import("./ssg/plugin.js").then(({ staticPages, startSsgServer, workerBuild }) => [
      staticPages({ ...ssg, entry }),
      startSsgServer(),
      workerBuild(),
    ]),
  ];
}

/**
 * hono をプロジェクトの hono から探す。プロジェクトの外（別のリポジトリの教材など）の MDX が足す
 * `hono/jsx/jsx-runtime` の import は、MDX の隣に node_modules が無いと解決できず、ビルドが止まる。
 * 開発中は依存の事前バンドルで通ってしまうので、ビルドして初めて気づく。
 * @returns {import("vite").Plugin}
 */
function dedupeHono() {
  return { name: "hono-stack-page:dedupe-hono", config: () => ({ resolve: { dedupe: ["hono"] } }) };
}
