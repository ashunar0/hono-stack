/** @jsxImportSource hono/jsx */
import type { Child } from "hono/jsx";
import { assertJson } from "../shared/json";

type Props<P> = {
  /** 置き場所の要素の id。React 側の mountReactScreen にも同じ id を渡す。 */
  id: string;
  /** React の画面に渡す値。JSON にできる値だけ。 */
  props: P;
  /** React の画面を起動する JS の URL。 */
  src: string;
  /** サーバーで描いて React の画面に渡す HTML。`<template>` に入れるので、JS が動くまでは表示されない。 */
  children?: Child;
};

/**
 * Hono のページの中に、React の画面の置き場所を出す。React のことは知らない。
 * React 側と共有するのは、id と props の型だけ（どちらも使う側のファイルに置く）。
 */
export function ReactScreen<P extends Record<string, unknown>>({ id, props, src, children }: Props<P>) {
  assertJson(props, `#${id} の props`);
  return (
    <>
      <div id={id} data-props={JSON.stringify(props)}>
        {children !== undefined && <template>{children}</template>}
      </div>
      <script type="module" src={src} />
    </>
  );
}
