/** @jsxImportSource react */
import { useLayoutEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { parseJson } from "../shared/json";

/**
 * ReactScreen が出した置き場所に、React の画面を起動する。
 * render には、サーバーが渡した props と、`<template>` に入っていた HTML が渡る。
 */
export function mountReactScreen<P>(id: string, render: (props: P, html: DocumentFragment) => ReactNode): Root {
  const element = document.getElementById(id);
  if (!element?.dataset.props) throw new Error(`React の画面の置き場所が無い: #${id}`);

  const props = parseJson<P>(element.dataset.props);
  // 起動すると中身が React に置き換わるので、その前に取り出す
  const html = element.querySelector<HTMLTemplateElement>(":scope > template")?.content ?? new DocumentFragment();

  const root = createRoot(element);
  root.render(render(props, html));
  return root;
}

/** サーバーが描いた HTML を置く要素。中身は React で管理しない。 */
export function ServerHtml({ html, ...props }: { html: DocumentFragment } & Omit<ComponentProps<"div">, "children">) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => ref.current!.replaceChildren(html.cloneNode(true)), [html]);
  return <div {...props} ref={ref} />;
}
