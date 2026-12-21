import { describe, expect, test } from "vite-plus/test";
import { jsx } from "hono/jsx";
import { wrapIsland } from "./server";

const Hello = ({ name }: { name: string }) => jsx("p", {}, `こんにちは、${name}`);

describe("wrapIsland", () => {
  test("部品を描き、名前・条件・props をタグに残す", () => {
    const Island = wrapIsland("/src/hello.island.tsx", { default: Hello, start: "visible" });
    expect(String(jsx(Island, { name: "<旭>" }))).toBe(
      '<hono-island name="/src/hello.island.tsx" start="visible" props="{&quot;name&quot;:&quot;&lt;旭&gt;&quot;}" style="display:contents"><p>こんにちは、&lt;旭&gt;</p></hono-island>',
    );
  });

  test("start を省略すると load", () => {
    const Island = wrapIsland("/a.island.tsx", { default: Hello });
    expect(String(jsx(Island, { name: "a" }))).toContain('start="load"');
  });

  test("不正な start は止める", () => {
    expect(() => wrapIsland("/a.island.tsx", { default: Hello, start: "click" as never })).toThrow("start が不正");
  });

  test("Date は { $date: ISO 文字列 } にして残す", () => {
    const Island = wrapIsland("/a.island.tsx", { default: () => null });
    expect(String(jsx(Island, { at: new Date("2026-12-21T00:00:00.000Z") }))).toContain(
      'props="{&quot;at&quot;:{&quot;$date&quot;:&quot;2026-12-21T00:00:00.000Z&quot;}}"',
    );
  });

  test("JSON にできない props は止める", () => {
    const Island = wrapIsland("/a.island.tsx", { default: Hello });
    expect(() => String(jsx(Island, { onClick: () => {} }))).toThrow("/a.island.tsx の props.onClick");
  });
});
