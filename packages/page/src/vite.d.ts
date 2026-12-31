import type { DevServerOptions } from "@hono/vite-dev-server";
import type { SSGPlugin } from "hono/ssg";
import type { PluginOption } from "vite";

/** 開発サーバーと静的書き出しを honoPage が持つ形（ページは Node の上で描く）。 */
export type HonoPageNodeOptions = {
  runtime?: "node";
  /** Hono のアプリを default export するファイル。例: `src/index.ts`。 */
  entry: string;
  /** ページから読む CSS と JS（ルートからのパス）。ページの中では assetUrl に同じパスを渡す。 */
  assets: string[];
  /** ページで使うコンポーネントが import した CSS を集め、レイアウトの Styles で読み込む。 */
  collectCss?: boolean;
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
 * @cloudflare/vite-plugin と並べる形（ページは開発中も workerd の上で描く）。
 * 開発サーバー・ビルド・プレビューは @cloudflare/vite-plugin が持ち、Worker の入口は cloudflare.config.ts に書く。
 */
export type HonoPageCloudflareOptions = {
  runtime: "cloudflare";
  /** ページから読む CSS と JS（ルートからのパス）。ページの中では assetUrl に同じパスを渡す。 */
  assets: string[];
  /** ページで使うコンポーネントが import した CSS を集め、レイアウトの Styles で読み込む。 */
  collectCss?: boolean;
};

export type HonoPageOptions = HonoPageNodeOptions | HonoPageCloudflareOptions;

/**
 * Hono でページを描くための Vite のプラグインをまとめて返す。
 *
 * どちらの形でも: サーバーで `*.island.tsx` を島に包む。hono をプロジェクトの hono から探す（resolve.dedupe）。
 * 開発サーバーの起動時に、assets からたどれる依存と hono/jsx を事前バンドルする（optimizeDeps）
 *
 * `runtime` を省いたとき（Node）:
 * - 開発: @hono/vite-dev-server（サーバーだけのファイルを変えたら再読み込みする）
 * - `vite build`: assets を決まった名前で書き出し、ページを静的に書き出す（描画に失敗したら止める）
 * - `vite build --ssr <entry>`: `disableSSG()` のページをリクエストごとに描く Cloudflare Worker を作る
 *
 * `runtime: "cloudflare"`:
 * - 開発: Worker の側のファイルを変えたら再読み込みする
 * - `vite build`: assets を client の環境にだけ、決まった名前で書き出す
 */
export declare function honoPage(options: HonoPageOptions): PluginOption[];
