/**
 * ブラウザで島を起動する描画の仕組み。どの仕組みで起動するかは、ここだけが知っている。
 * 今は Hono JSX（hono/jsx/dom）だけ。React で起動する島を足すときは、ここで島ごとに振り分ける。
 */
export async function renderIsland(
  element: HTMLElement,
  load: () => Promise<unknown>,
  props: Record<string, unknown>,
): Promise<void> {
  // 島のあるページにだけ Hono のランタイムが届くよう、ここで初めて読み込む
  const [{ render, createElement }, module] = await Promise.all([
    import("hono/jsx/dom"),
    load() as Promise<{ default: (props: any) => any }>,
  ]);
  render(createElement(module.default as never, props) as never, element);
}
