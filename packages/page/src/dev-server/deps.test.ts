import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, mergeConfig, type UserConfig, type ViteDevServer } from "vite";
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";
import { honoPage } from "../vite.js";
import { optimizeIslandDeps } from "./deps.js";

const packageDir = fileURLToPath(new URL("../..", import.meta.url));

/**
 * GitHub からインストールしたときと同じく、パッケージの実体が node_modules にあるプロジェクト。
 * ワークスペースのリンクだとパッケージ自体は事前バンドルされず、この問題は起きない。
 */
describe("開発サーバーの事前バンドル", () => {
  let root: string;
  let server: ViteDevServer | undefined;

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "island-deps-")));
    const installed = join(root, "node_modules/@ashunar0/hono-stack-page");
    mkdirSync(installed, { recursive: true });
    for (const name of ["src", "package.json"]) cpSync(join(packageDir, name), join(installed, name), { recursive: true });
    symlinkSync(realpathSync(join(packageDir, "node_modules/hono")), join(root, "node_modules/hono"));
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "package.json"), `{ "type": "module" }`);
    writeFileSync(join(root, "tsconfig.json"), `{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "hono/jsx" } }`);
    writeFileSync(
      join(root, "src/client.ts"),
      `import { startIslands } from "@ashunar0/hono-stack-page/client";
       void startIslands(import.meta.glob("/src/**/*.island.tsx"));`,
    );
  });

  afterEach(async () => {
    await server?.close();
    server = undefined;
    rmSync(root, { recursive: true, force: true });
  });

  const addIsland = (imports = "") =>
    writeFileSync(
      join(root, "src/counter.island.tsx"),
      `import { signal } from "hono/jsx/signal"; ${imports}
       export default function Counter() { const count = signal(0); return <button>{count}</button>; }`,
    );

  const start = async () => {
    server = await createServer({
      root,
      configFile: false,
      logLevel: "silent",
      server: { middlewareMode: true, ws: false, watch: null },
      plugins: [honoPage({ runtime: "cloudflare", assets: ["src/client.ts"] })],
    });
    await server.environments.client.waitForRequestsIdle();
  };

  /** ブラウザと同じ順に、src/client.ts から import を 1 つずつたどる。`?v=` の付いた URL は、ブラウザと同じくキャッシュを使う。 */
  const cache = new Map<string, string>();
  const openPage = async () => {
    const loaded = new Map<string, string>();
    const load = async (url: string) => {
      if (loaded.has(url)) return;
      const code = cache.get(url) ?? (await server!.environments.client.transformRequest(url))!.code;
      if (url.includes("?v=")) cache.set(url, code);
      loaded.set(url, code);
      for (const [, next] of code.matchAll(/(?:from|import)\s*\(?\s*"(\/[^"]+)"/g)) await load(next!);
    };
    await load("/src/client.ts");
    return loaded;
  };

  /** hono/jsx/constants.js の入っているファイル。2 つ以上あると、signal と描画が別々の状態を見る。 */
  const honoCopies = (loaded: Map<string, string>) =>
    [...loaded].filter(([, code]) => /signalHook = \{\}/.test(code)).map(([url]) => url);

  test("キャッシュが無い状態の最初の表示で、hono/jsx が 1 組だけ読み込まれる", async () => {
    addIsland();
    await start();
    const loaded = await openPage();
    expect([...loaded.keys()]).toContain("/src/counter.island.tsx");
    expect(honoCopies(loaded)).toHaveLength(1);
  });

  test("起動したあとで最初の島を足しても、hono/jsx が 1 組だけ読み込まれる", async () => {
    await start();
    await openPage();
    addIsland();
    server!.environments.client.moduleGraph.invalidateAll();
    const loaded = await openPage();
    expect([...loaded.keys()]).toContain("/src/counter.island.tsx");
    expect(honoCopies(loaded)).toHaveLength(1);
  });

  test("島が使うほかの依存も、ページを開く前に見つける", async () => {
    const lib = join(root, "node_modules/some-lib");
    mkdirSync(lib);
    writeFileSync(join(lib, "package.json"), `{ "name": "some-lib", "type": "module", "exports": "./index.js" }`);
    writeFileSync(join(lib, "index.js"), `export const value = 1;`);
    addIsland(`import { value } from "some-lib"; console.log(value);`);
    await start();
    await expect.poll(() => Object.keys(server!.environments.client.depsOptimizer!.metadata.optimized)).toContain("some-lib");
  });
});

describe("optimizeIslandDeps", () => {
  const optimizeDeps = (assets: string[], user?: UserConfig["optimizeDeps"]) =>
    (optimizeIslandDeps(assets).config as (config: UserConfig) => UserConfig | undefined)({ optimizeDeps: user })?.optimizeDeps;

  test("assets の glob の記号をエスケープする", () => {
    expect(optimizeDeps(["src/apps/[id]/app.tsx"])?.entries).toEqual(["src/apps/\\[id\\]/app.tsx"]);
  });

  test("exclude に書かれた依存は include に足さない", () => {
    expect(optimizeDeps([], { exclude: ["hono/jsx/signal"] })?.include).not.toContain("hono/jsx/signal");
    expect(optimizeDeps([], { exclude: ["hono"] })?.include).toEqual([]);
  });

  test("利用者が書いた entries と include は残る", () => {
    const plugin = optimizeIslandDeps(["src/client.ts"]);
    const user = { optimizeDeps: { entries: "src/other.ts", include: ["some-lib"] } };
    const merged = mergeConfig(user, (plugin.config as (config: UserConfig) => UserConfig)(user)).optimizeDeps;
    expect(merged.entries).toEqual(["src/other.ts", "src/client.ts"]);
    expect(merged.include).toEqual(["some-lib", "hono/jsx", "hono/jsx/dom", "hono/jsx/jsx-dev-runtime", "hono/jsx/signal"]);
  });

  test("noDiscovery のときは何も足さない", () => {
    expect(optimizeDeps(["src/client.ts"], { noDiscovery: true })).toBeUndefined();
  });
});
