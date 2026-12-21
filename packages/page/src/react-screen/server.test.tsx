/** @jsxImportSource hono/jsx */
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { ReactScreen } from "./server";

describe("ReactScreen", () => {
  test("置き場所・props・サーバーの HTML・script を出す", () => {
    const html = String(
      <ReactScreen id="app" props={{ files: ["<a>"] }} src="/assets/app.js">
        <p>手順</p>
      </ReactScreen>,
    );
    expect(html).toBe(
      '<div id="app" data-props="{&quot;files&quot;:[&quot;&lt;a&gt;&quot;]}" style="display:contents"><template><p>手順</p></template></div><script type="module" src="/assets/app.js"></script>',
    );
  });

  test("children が無ければ template を出さない", () => {
    expect(String(<ReactScreen id="app" props={{}} src="/a.js" />)).not.toContain("template");
  });

  describe("css", () => {
    afterEach(() => vi.unstubAllEnvs());

    test("ビルドしたあとは、入口と同じ名前の CSS を読む", () => {
      vi.stubEnv("PROD", true);
      expect(String(<ReactScreen id="app" props={{}} src="/assets/editor.js" css />)).toContain(
        '<link rel="stylesheet" href="/assets/editor.css"/>',
      );
    });

    test("開発中は読まない（入口の JS が差し込む）", () => {
      vi.stubEnv("PROD", false);
      expect(String(<ReactScreen id="app" props={{}} src="/src/editor.tsx" css />)).not.toContain("<link");
    });
  });

  test("Date は { $date: ISO 文字列 } にして残す", () => {
    expect(String(<ReactScreen id="app" props={{ at: new Date("2026-12-21T00:00:00.000Z") }} src="/a.js" />)).toContain(
      'data-props="{&quot;at&quot;:{&quot;$date&quot;:&quot;2026-12-21T00:00:00.000Z&quot;}}"',
    );
  });

  test("JSON にできない props は止める", () => {
    expect(() => String(<ReactScreen id="app" props={{ onClick: () => {} }} src="/a.js" />)).toThrow("#app の props.onClick");
  });
});
