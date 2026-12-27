import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

const packageDir = realpathSync(fileURLToPath(new URL("../..", import.meta.url)));

/**
 * @hono/vite-ssg は、描画用の開発サーバーを vite.config を読み込んで作る。
 * 本番と同じ経路を通すため、設定はインラインで渡さず、ファイルに書く。
 */
describe("CSS を import した島の静的書き出し", () => {
  let root: string;
  let cwd: string;
  const write = (path: string, text: string) => writeFileSync(join(root, path), text);

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "island-css-")));
    for (const dir of ["src", "node_modules/@ashunar0"]) mkdirSync(join(root, dir), { recursive: true });
    symlinkSync(packageDir, join(root, "node_modules/@ashunar0/hono-stack-page"));
    symlinkSync(join(packageDir, "node_modules/hono"), join(root, "node_modules/hono"));
    write("package.json", `{ "type": "module" }`);
    write("tsconfig.json", `{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "hono/jsx" } }`);
    write(
      "vite.config.js",
      `import { honoPage } from "@ashunar0/hono-stack-page/vite";
       export default { logLevel: "silent", plugins: [honoPage({ entry: "src/index.tsx", assets: ["src/client.ts"] })] };`,
    );
    write(
      "src/client.ts",
      `import { startIslands } from "@ashunar0/hono-stack-page/client";
       void startIslands(import.meta.glob("/src/**/*.island.tsx"));`,
    );
    write(
      "src/index.tsx",
      `import { Hono } from "hono";
       import { assetUrl } from "@ashunar0/hono-stack-page";
       import Box from "./box.island";
       const app = new Hono();
       app.get("/", (c) => c.html(<html><head><script type="module" src={assetUrl("src/client.ts")} /></head><body><Box /></body></html>));
       export default app;`,
    );
    // @hono/vite-ssg は root を渡さずに開発サーバーを作るので、実行するディレクトリをプロジェクトにそろえる
    cwd = process.cwd();
    process.chdir(root);
    // Vitest は NODE_ENV を test にする。そのままだと import.meta.env.DEV が true になり、assetUrl が開発中の URL を返す
    vi.stubEnv("NODE_ENV", "production");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    process.chdir(cwd);
    rmSync(root, { recursive: true, force: true });
  });

  const read = (path: string) => readFileSync(join(root, "dist", path), "utf8");
  const asset = (pattern: RegExp) => {
    const name = readdirSync(join(root, "dist/assets")).find((file) => pattern.test(file));
    if (!name) throw new Error(`書き出されていない: ${pattern}`);
    return `assets/${name}`;
  };

  test("ビルドが通り、ページが読む JS から島の CSS をたどれる", async () => {
    write("src/box.css", `.box { color: red; }`);
    write("src/box.island.tsx", `import "./box.css"; export default function Box() { return <p class="box">box</p>; }`);
    await build();

    expect(read("index.html")).toContain(`<p class="box">box</p>`);
    expect(read("index.html")).toContain(`src="/assets/client.js"`);
    const css = asset(/^box.*\.css$/);
    expect(read(css)).toContain(".box{color:red}");
    // 島の CSS は、島の JS と一緒に client.js が読み込む
    expect(read("assets/client.js")).toContain(css);
  });

  test("CSS Modules のクラス名が、HTML と書き出した CSS で一致する", async () => {
    write("src/box.module.css", `.box { color: red; }`);
    write(
      "src/box.island.tsx",
      `import styles from "./box.module.css"; export default function Box() { return <p class={styles.box}>box</p>; }`,
    );
    await build();

    const name = read("index.html").match(/<p class="([^"]+)">box<\/p>/)?.[1];
    expect(name).toBeTruthy();
    expect(read(asset(/^box.*\.css$/))).toContain(`.${name}{color:red}`);
  });
});
