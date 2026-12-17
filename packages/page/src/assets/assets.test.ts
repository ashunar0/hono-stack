import { describe, expect, test } from "vite-plus/test";
import { builtUrl } from "./name";
import { pageAssets } from "./plugin";

describe("builtUrl", () => {
  test.each([
    ["src/client.ts", "/assets/client.js"],
    ["src/apps/workspace/workspace.tsx", "/assets/workspace.js"],
    ["src/styles.css", "/assets/styles.css"],
  ])("%s → %s", (path, url) => {
    expect(builtUrl(path)).toBe(url);
  });
});

describe("pageAssets", () => {
  test("書き出すと同じ名前になるファイルは止める", () => {
    expect(() => pageAssets(["src/a/index.ts", "src/b/index.tsx"])).toThrow("/assets/index.js");
  });
});
