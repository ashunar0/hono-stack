import devServer, { type DevServerOptions } from "@hono/vite-dev-server";
import type { Plugin } from "vite";
import { pageAssets } from "./assets/plugin";
import { reloadOnServerChange } from "./dev-server/reload";
import { islands } from "./islands/plugin";
import { staticPages, workerBuild, type StaticPagesOptions } from "./ssg/plugin";

export type HonoPageOptions = {
  /** Hono のアプリを default export するファイル。例: `src/index.ts`。 */
  entry: string;
  /** ページから読む CSS と JS（ルートからのパス）。ページの中では assetUrl に同じパスを渡す。 */
  assets: string[];
  /** @hono/vite-dev-server に渡す設定（entry 以外）。 */
  devServer?: Omit<DevServerOptions, "entry">;
  /** 静的書き出しの設定（entry 以外）。 */
  ssg?: Omit<StaticPagesOptions, "entry">;
};

/**
 * Hono でページを描くための Vite のプラグインをまとめて返す。
 *
 * - 開発: @hono/vite-dev-server（サーバーだけのファイルを変えたら再読み込みする）
 * - `vite build`: assets を決まった名前で書き出し、ページを静的に書き出す（描画に失敗したら止める）
 * - `vite build --ssr <entry>`: `disableSSG()` のページをリクエストごとに描く Worker を作る
 * - どちらでも: サーバーで `*.island.tsx` を島に包む
 */
export function honoPage({ entry, assets, devServer: devOptions, ssg }: HonoPageOptions): Plugin[] {
  return [
    islands(),
    pageAssets(assets),
    devServer({ handleHotUpdate: reloadOnServerChange, ...devOptions, entry }),
    staticPages({ ...ssg, entry }),
    workerBuild(),
  ];
}
