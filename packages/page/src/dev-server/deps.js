// @ts-check

/**
 * 島の描画に使う hono/jsx のモジュール。まとめて事前バンドルし、内部の状態（constants.js など）を 1 つにそろえる。
 */
const HONO_JSX = ["hono/jsx", "hono/jsx/dom", "hono/jsx/jsx-dev-runtime", "hono/jsx/signal"];

/**
 * 島が使う依存を、開発サーバーの起動時に事前バンドルする。
 *
 * Vite は index.html か input から依存を探すが、開発中の honoPage にはどちらも無い。そのままだと、最初の表示の途中で
 * 島の依存が見つかり、事前バンドルをやり直す。このとき Vite は、`@ashunar0/hono-stack-page/client` のチャンクに
 * 入っている hono/jsx/dom が変わっても再読み込みしない。古い dom と新しい signal が混ざり、島の文字が消える。
 *
 * - include: hono/jsx を、使う前からまとめてバンドルしておく。起動したあとで最初の島を足しても混ざらない
 * - entries: assets から島をたどり、島が使うほかの依存も起動時に見つける。最初の表示の途中でやり直さない
 *
 * 利用者が書いた entries と include には、Vite が後ろに足す（上書きしない）。
 * @param {string[]} assets
 * @returns {import("vite").Plugin}
 */
export function optimizeIslandDeps(assets) {
  return {
    name: "hono-stack-page:optimize-deps",
    apply: "serve",
    config({ optimizeDeps: { noDiscovery, exclude = [] } = {} }) {
      // 依存を自動で探さない設定（Vitest の既定もこれ）では、何も足さない。include を足すと事前バンドルが有効になる
      if (noDiscovery) return;
      return {
        optimizeDeps: {
          // entries は glob として読まれるので、`[slug]` などの記号をエスケープする
          entries: assets.map((path) => path.replace(/[\\()[\]{}!*?@+|]/g, "\\$&")),
          // Vite は include を exclude より優先するので、除外されているものは足さない
          include: HONO_JSX.filter((id) => !exclude.some((name) => id === name || id.startsWith(`${name}/`))),
        },
      };
    },
  };
}
