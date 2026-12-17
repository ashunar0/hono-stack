/** @jsxImportSource hono/jsx */
import { describe, expect, test } from "vite-plus/test";
import { ReactScreen } from "./server";

describe("ReactScreen", () => {
  test("置き場所・props・サーバーの HTML・script を出す", () => {
    const html = String(
      <ReactScreen id="app" props={{ files: ["<a>"] }} src="/assets/app.js">
        <p>手順</p>
      </ReactScreen>,
    );
    expect(html).toBe(
      '<div id="app" data-props="{&quot;files&quot;:[&quot;&lt;a&gt;&quot;]}"><template><p>手順</p></template></div><script type="module" src="/assets/app.js"></script>',
    );
  });

  test("children が無ければ template を出さない", () => {
    expect(String(<ReactScreen id="app" props={{}} src="/a.js" />)).not.toContain("template");
  });

  test("JSON にできない props は止める", () => {
    expect(() => String(<ReactScreen id="app" props={{ at: new Date() }} src="/a.js" />)).toThrow("#app の props.at");
  });
});
