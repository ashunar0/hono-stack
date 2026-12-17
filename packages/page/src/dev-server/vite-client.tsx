/** @jsxImportSource hono/jsx */

/**
 * 開発中だけ、Vite の HMR の client（`/@vite/client`）を読む。ビルドしたあとは何も出さない。レイアウトの `<head>` に置く。
 * @cloudflare/vite-plugin は Worker が返す HTML に手を入れないので、これが無いと、島も React の画面も無いページは
 * 再読み込みの知らせを受け取れない。@hono/vite-dev-server の形で置いても、同じ URL は 1 回しか読まれないので困らない。
 */
export function ViteClient() {
  return import.meta.env.DEV ? <script type="module" src="/@vite/client" /> : null;
}
