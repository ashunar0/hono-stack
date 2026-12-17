import type { DevServerOptions } from "@hono/vite-dev-server";
import type { SSGPlugin } from "hono/ssg";
import type { Plugin } from "vite";

export type HonoPageOptions = {
  /** Hono のアプリを default export するファイル。例: `src/index.ts`。 */
  entry: string;
  /** ページから読む CSS と JS（ルートからのパス）。ページの中では assetUrl に同じパスを渡す。 */
  assets: string[];
  /** @hono/vite-dev-server に渡す設定（entry 以外）。 */
  devServer?: Omit<DevServerOptions, "entry">;
  /** 静的書き出しの設定。 */
  ssg?: {
    /** Hono の SSG のプラグイン。省略すると defaultPlugin()。描画に失敗したらビルドを止めるプラグインが常に先頭に付く。 */
    plugins?: SSGPlugin[];
    extensionMap?: Record<string, string>;
  };
};

/**
 * Hono でページを描くための Vite のプラグインをまとめて返す。
 *
 * - 開発: @hono/vite-dev-server（サーバーだけのファイルを変えたら再読み込みする）
 * - `vite build`: assets を決まった名前で書き出し、ページを静的に書き出す（描画に失敗したら止める）
 * - `vite build --ssr <entry>`: `disableSSG()` のページをリクエストごとに描く Cloudflare Worker を作る
 * - どちらでも: サーバーで `*.island.tsx` を島に包む
 */
export declare function honoPage(options: HonoPageOptions): Plugin[];
