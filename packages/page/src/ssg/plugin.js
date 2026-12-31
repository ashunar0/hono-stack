// @ts-check
import ssg from "@hono/vite-ssg";
import { defaultPlugin } from "hono/ssg";
import { failOnError } from "./fail-on-error.js";

/**
 * @typedef {object} StaticPagesOptions
 * @property {string} entry
 * @property {import("hono/ssg").SSGPlugin[]} [plugins] Hono の SSG のプラグイン。省略すると defaultPlugin()。failOnError は常に先頭に付く。
 * @property {Record<string, string>} [extensionMap]
 */

/**
 * 1 回目のビルドで、ページを静的なファイルに書き出す。`disableSSG()` を付けたルートは書き出さない。
 * 2 回目のビルド（`--ssr`）では動かない。そちらは workerBuild が受け持つ。
 * @param {StaticPagesOptions} options
 * @returns {import("vite").Plugin}
 */
export function staticPages({ plugins = [defaultPlugin()], ...options }) {
  return {
    ...ssg({ ...options, plugins: [failOnError, ...plugins] }),
    apply: (_, env) => env.command === "build" && !env.isSsrBuild,
  };
}

/**
 * @hono/vite-ssg がページの描画に使う開発サーバーで、プラグインの buildStart を実行しておく。
 *
 * Vite は buildStart を、サーバーが listen するときか、middlewareMode ならサーバーを作るときに実行する。
 * @hono/vite-ssg 0.3.3 は、listen せず middlewareMode も指定せずに ssrLoadModule を呼ぶので、buildStart が一度も
 * 実行されない。CSS を処理するプラグインは buildStart で用意する Map を使うため、サーバーで描くモジュール
 * （島など）が CSS を import していると、ビルドが止まる。
 *
 * このサーバーも vite.config を読み込むので、プラグインを足せばここから手を入れられる。build.ssr を付けて作られるのを
 * 目印にする。ふつうの開発サーバーで動いても、Vite は buildStart を 1 回しか実行しないので困らない。
 * @returns {import("vite").Plugin}
 */
export function startSsgServer() {
  return {
    name: "hono-stack-page:start-ssg-server",
    apply: (config, env) => env.command === "serve" && Boolean(config.build?.ssr),
    configureServer: {
      // configureServer で受け取った server を buildStart で使うプラグインがあるので、最後に動かす
      order: "post",
      handler: (server) => server.environments.client.pluginContainer.buildStart(),
    },
  };
}

/**
 * 2 回目のビルド（`vite build --ssr <entry>`）で、リクエストごとに描くための Cloudflare Worker を作る。
 * Worker には node_modules が無いので、依存もすべて 1 つにまとめる。
 * CSS を調べるだけのビルド（styles/plugin.js の probe）では動かさない。まとめられない依存（.node など）を使う
 * 静的なサイトでも調べられるようにするため。
 * @returns {import("vite").Plugin}
 */
export function workerBuild() {
  return {
    name: "hono-stack-page:worker",
    apply: (config, env) => env.command === "build" && Boolean(env.isSsrBuild) && !("honoStackPageProbe" in config),
    config: () => ({ ssr: { noExternal: true, target: "webworker" } }),
  };
}
