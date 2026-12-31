// @ts-check
import { isCSSRequest } from "vite";

/**
 * サーバーだけで使うファイル（画面や MDX）が変わったら、ページを再読み込みする。
 * @hono/vite-dev-server 0.26.1 の既定の判定は mod.ssrModule を見るが、
 * Vite+ 1.4.0 ではこの時点で空になっていて、再読み込みされない。
 * @param {import("vite").HmrContext} context
 * @returns {import("vite").ModuleNode[] | void}
 */
export function reloadOnServerChange({ server, file, modules }) {
  // id の無い項目は数えない。Tailwind v4 の Vite プラグインは、クラスを拾うために読む tsx を
  // CSS の依存としてクライアントのグラフに入れる（id が null、type が asset）。これを数えると、
  // サーバーだけで使う画面でも「ブラウザが読んでいる」と判定され、再読み込みされない
  const inBrowser = [...(server.environments.client.moduleGraph.getModulesByFile(file) ?? [])].some(
    (mod) => mod.id,
  );
  // ブラウザが読んでいるファイルは、Vite の HMR に任せる
  if (modules.length === 0 || inBrowser) return;
  server.hot.send({ type: "full-reload" });
  return [];
}

/**
 * @cloudflare/vite-plugin と並べる形の再読み込み。Worker の側（client 以外の環境）のモジュールが変わったら、
 * ページを再読み込みする。HTML は Worker が作るので、ブラウザ側の HMR だけでは画面が変わらない。
 * ブラウザが読んでいるファイル（島など）でも再読み込みする。サーバーが描く HTML も変わるため。
 * @param {{ collectCss?: boolean }} [options] CSS を集めるときは、ページが `<link>` で読んでいる CSS を Vite が差し替えるので、
 *   再読み込みしない。CSS Modules は、クラス名が変わると HTML も変わるので再読み込みする
 * @returns {import("vite").Plugin}
 */
export function reloadOnWorkerChange({ collectCss = false } = {}) {
  return {
    name: "hono-stack-page:reload",
    apply: "serve",
    hotUpdate({ file, modules, server }) {
      if (this.environment.name === "client" || modules.length === 0) return;
      if (collectCss && isCSSRequest(file) && !/\.module\.\w+$/.test(file)) return;
      server.environments.client.hot.send({ type: "full-reload" });
    },
  };
}
