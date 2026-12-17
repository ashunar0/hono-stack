import ssg from "@hono/vite-ssg";
import { defaultPlugin, type SSGPlugin } from "hono/ssg";
import type { Plugin } from "vite";
import { failOnError } from "./fail-on-error";

export type StaticPagesOptions = {
  entry: string;
  /** Hono の SSG のプラグイン。省略すると defaultPlugin()。failOnError は常に先頭に付く。 */
  plugins?: SSGPlugin[];
  extensionMap?: Record<string, string>;
};

/**
 * 1 回目のビルドで、ページを静的なファイルに書き出す。`disableSSG()` を付けたルートは書き出さない。
 * 2 回目のビルド（`--ssr`）では動かない。そちらは workerBuild が受け持つ。
 */
export function staticPages({ plugins = [defaultPlugin()], ...options }: StaticPagesOptions): Plugin {
  return {
    ...ssg({ ...options, plugins: [failOnError, ...plugins] }),
    apply: (_, env) => env.command === "build" && !env.isSsrBuild,
  };
}

/**
 * 2 回目のビルド（`vite build --ssr <entry>`）で、リクエストごとに描くための Cloudflare Worker を作る。
 * Worker には node_modules が無いので、依存もすべて 1 つにまとめる。
 */
export function workerBuild(): Plugin {
  return {
    name: "hono-stack-page:worker",
    apply: (_, env) => env.command === "build" && Boolean(env.isSsrBuild),
    config: () => ({ ssr: { noExternal: true, target: "webworker" } }),
  };
}
