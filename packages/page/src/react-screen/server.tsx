/** @jsxImportSource hono/jsx */
import type { Child } from "hono/jsx";
import { stringifyJson } from "../shared/json";

type Props<P> = {
  /** 置き場所の要素の id。React 側の mountReactScreen にも同じ id を渡す。 */
  id: string;
  /** React の画面に渡す値。JSON にできる値と Date だけ。Date は React の画面でも Date で受け取れる。 */
  props: P;
  /** React の画面を起動する JS の URL。assetUrl で作る。 */
  src: string;
  /**
   * 入口の JS が CSS を import しているとき true。ビルドしたあとだけ、入口と同じ名前の CSS（`/assets/<名前>.css`）を読む。
   * ビルドすると、入口が import した CSS は別のファイルに分かれて出て、ページが読まないと当たらない（開発中は JS が差し込む）。
   */
  css?: boolean;
  /** サーバーで描いて React の画面に渡す HTML。`<template>` に入れるので、JS が動くまでは表示されない。 */
  children?: Child;
};

/**
 * Hono のページの中に、React の画面の置き場所を出す。React のことは知らない。
 * React 側と共有するのは、id と props の型だけ（どちらも使う側のファイルに置く）。
 */
export function ReactScreen<P extends Record<string, unknown>>({ id, props, src, css, children }: Props<P>) {
  const json = stringifyJson(props, `#${id} の props`);
  return (
    <>
      {css && import.meta.env.PROD && <link rel="stylesheet" href={src.replace(/\.js$/, ".css")} />}
      {/* 島のタグと同じく箱を作らず、React の画面がページのレイアウト（flex、grid、height: 100%）にそのまま乗るようにする */}
      <div id={id} data-props={json} style="display:contents">
        {children !== undefined && <template>{children}</template>}
      </div>
      <script type="module" src={src} />
    </>
  );
}
