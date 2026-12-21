import { jsx, type FC } from "hono/jsx";
import { stringifyJson } from "../shared/json";
import { STARTS, type Start } from "./start";

type Island = { default: FC<any>; start?: Start };

/**
 * 部品をサーバーで描き、ブラウザで起動するための名前・props・条件をタグに残す。
 * plugin.ts が作るモジュールから呼ばれる。使う側が直接呼ぶことはない。
 */
export function wrapIsland(name: string, island: Island): FC<Record<string, unknown>> {
  const { default: Component, start = "load" } = island;
  if (!STARTS.includes(start)) throw new Error(`${name} の start が不正: ${start}`);

  return (props) => {
    const json = stringifyJson(props, `${name} の props`);
    return jsx(
      "hono-island",
      { name, start, props: json, style: "display:contents" },
      jsx(Component, props),
    );
  };
}
