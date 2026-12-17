import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { builtUrl, pageAssets } from "./plugin.js";
import { assetUrl } from "./url";

const paths = [
  ["src/client.ts", "/assets/client.js"],
  ["src/apps/workspace/workspace.tsx", "/assets/workspace.js"],
  ["src/styles.css", "/assets/styles.css"],
];

describe("builtUrl と assetUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  test.each(paths)("ビルドしたあとは %s → %s（2 つが同じ名前を返す）", (path, url) => {
    vi.stubEnv("DEV", false);
    expect(builtUrl(path)).toBe(url);
    expect(assetUrl(path)).toBe(url);
  });

  test("開発中は Vite が変換したものを指す", () => {
    vi.stubEnv("DEV", true);
    expect(assetUrl("src/client.ts")).toBe("/src/client.ts");
  });
});

describe("pageAssets", () => {
  test("書き出すと同じ名前になるファイルは止める", () => {
    expect(() => pageAssets(["src/a/index.ts", "src/b/index.tsx"])).toThrow("/assets/index.js");
  });
});
