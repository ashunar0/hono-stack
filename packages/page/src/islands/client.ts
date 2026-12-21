import { parseJson } from "../shared/json";
import { renderIsland } from "./render";
import type { Start } from "./start";

/** `import.meta.glob("/src/**\/*.island.tsx")` の戻り値。キーはルートからの / 始まりのパス。 */
export type IslandModules = Record<string, () => Promise<unknown>>;

/** 島を起動する条件がそろうまで待つ。 */
function ready(element: HTMLElement): Promise<void> {
  const start = element.getAttribute("start") as Start;
  return new Promise((resolve) => {
    if (start === "idle" && "requestIdleCallback" in window) {
      requestIdleCallback(() => resolve());
    } else if (start === "visible" && element.firstElementChild) {
      const observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        resolve();
      });
      // 島のタグは display: contents で大きさがないので、中の要素を見る
      for (const child of element.children) observer.observe(child);
    } else {
      resolve();
    }
  });
}

/**
 * ページにある島を探し、その島の JS だけを読み込んで動かす。
 * 引数は使う側で `import.meta.glob` に書く（Vite は glob の引数に文字列しか受け付けないため）。
 */
export async function startIslands(modules: IslandModules): Promise<void> {
  const relative = Object.keys(modules).find((key) => !key.startsWith("/"));
  if (relative) throw new Error(`import.meta.glob は / から始まるパスで書く: ${relative}`);

  const elements = [...document.querySelectorAll<HTMLElement>("hono-island")]
    // 島の中の島は、外側の島が描く
    .filter((element) => !element.parentElement?.closest("hono-island"));

  await Promise.all(
    elements.map(async (element) => {
      const name = element.getAttribute("name")!;
      const load = modules[name];
      if (!load) throw new Error(`島が見つからない: ${name}`);

      await ready(element);
      await renderIsland(element, load, parseJson(element.getAttribute("props")!));
      element.dataset.started = "";
    }),
  );
}
