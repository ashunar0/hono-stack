// @ts-check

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
