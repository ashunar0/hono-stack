// @ts-check

/**
 * サーバーだけで使うファイル（画面や MDX）が変わったら、ページを再読み込みする。
 * @hono/vite-dev-server 0.26.1 の既定の判定は mod.ssrModule を見るが、
 * Vite+ 1.4.0 ではこの時点で空になっていて、再読み込みされない。
 * @param {import("vite").HmrContext} context
 * @returns {import("vite").ModuleNode[] | void}
 */
export function reloadOnServerChange({ server, file, modules }) {
  const inBrowser = server.environments.client.moduleGraph.getModulesByFile(file)?.size;
  // ブラウザが読んでいるファイルは、Vite の HMR に任せる
  if (modules.length === 0 || inBrowser) return;
  server.hot.send({ type: "full-reload" });
  return [];
}
