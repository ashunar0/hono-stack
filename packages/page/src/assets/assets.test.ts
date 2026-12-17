import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { builtUrl, clientAssets, pageAssets } from "./plugin.js";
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

describe("書き出す名前", () => {
  const inputs = ["src/client.ts", "src/apps/editor/editor.tsx", "src/styles.css"];
  const names = (plugin: ReturnType<typeof pageAssets>, client: boolean) => {
    const config = (plugin.config as () => any)();
    const options = client ? config.environments.client.build.rolldownOptions : config.build.rollupOptions;
    return (name: string) => options.output.assetFileNames({ names: [name] });
  };

  test.each([false, true])("入口の CSS と、入口の JS が import した CSS は決まった名前にする（client の環境だけ: %s）", (client) => {
    const name = names(client ? clientAssets(inputs) : pageAssets(inputs), client);
    expect(name("styles.css")).toBe("assets/[name][extname]");
    expect(name("editor.css")).toBe("assets/[name][extname]");
    expect(name("logo.svg")).toBe("assets/[name]-[hash][extname]");
    expect(name("chunk.css")).toBe("assets/[name]-[hash][extname]");
  });

  test("clientAssets は client の環境にだけ書き、build には書かない", () => {
    const config = (clientAssets(inputs).config as () => any)();
    expect(config.build).toBeUndefined();
    expect(config.environments.client.build.rolldownOptions.input).toEqual(inputs);
  });
});
