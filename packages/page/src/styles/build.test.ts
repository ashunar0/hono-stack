import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "vite";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

const packageDir = realpathSync(fileURLToPath(new URL("../..", import.meta.url)));

/** `vite build`（静的書き出し）と `vite build --ssr`（Worker）を、本番と同じく設定ファイルから動かす。 */
describe("collectCss: true のビルド", () => {
  let root: string;
  let cwd: string;
  const write = (path: string, text: string) => writeFileSync(join(root, path), text);
  const read = (path: string) => readFileSync(join(root, "dist", path), "utf8");
  const config = (collect: string) =>
    write(
      "vite.config.js",
      `import { honoPage } from "@ashunar0/hono-stack-page/vite";
       export default { logLevel: "silent", plugins: [honoPage({ entry: "src/index.tsx", assets: ["src/client.ts", "src/app.css"], ${collect} })] };`,
    );

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "collect-css-")));
    for (const dir of ["src", "node_modules/@ashunar0"]) mkdirSync(join(root, dir), { recursive: true });
    symlinkSync(packageDir, join(root, "node_modules/@ashunar0/hono-stack-page"));
    symlinkSync(join(packageDir, "node_modules/hono"), join(root, "node_modules/hono"));
    write("package.json", `{ "type": "module" }`);
    write("tsconfig.json", `{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "hono/jsx" } }`);
    config("collectCss: true");
    write("src/client.ts", `import { startIslands } from "@ashunar0/hono-stack-page/client"; void startIslands(import.meta.glob("/src/**/*.island.tsx"));`);
    write("src/app.css", `body { margin: 0; }`);
    write("src/card.css", `.card { color: red; }`);
    write("src/card.tsx", `import "./card.css"; export const Card = () => <p class="card">card</p>;`);
    write("src/box.module.css", `.box { color: blue; }`);
    write("src/box.island.tsx", `import styles from "./box.module.css"; export default function Box() { return <p class={styles.box}>box</p>; }`);
    write("src/unused.css", `.unused { color: green; }`);
    write("src/unused.tsx", `import "./unused.css"; export const Unused = () => <p class="unused">unused</p>;`);
    write(
      "src/index.tsx",
      `import { Hono } from "hono";
       import { jsxRenderer } from "hono/jsx-renderer";
       import { disableSSG } from "hono/ssg";
       import { assetUrl, Styles } from "@ashunar0/hono-stack-page";
       import { Card } from "./card";
       import Box from "./box.island";
       import { Unused } from "./unused";
       const app = new Hono();
       app.use(jsxRenderer(({ children }) => <html><head><Styles /><link rel="stylesheet" href={assetUrl("src/app.css")} /></head><body>{children}</body></html>));
       app.get("/", (c) => c.render(<Card />));
       app.get("/box", (c) => c.render(<Box />));
       app.get("/plain", (c) => c.render(<p>plain</p>));
       app.get("/ssr", disableSSG(), (c) => c.render(<Card />));
       app.get("/never", disableSSG(), (c) => c.render(<Unused />));
       export default app;`,
    );
    cwd = process.cwd();
    process.chdir(root);
    vi.stubEnv("NODE_ENV", "production");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    process.chdir(cwd);
    rmSync(root, { recursive: true, force: true });
  });

  test("ページで使うコンポーネントの CSS だけが、アプリの CSS より前に入る", async () => {
    await build();
    const home = read("index.html");
    expect(home).toMatch(/<style>\.card\{color:red\}\s*<\/style><link rel="stylesheet" href="\/assets\/app\.css"\/>/);
    expect(home).not.toMatch(/blue|unused/);
    expect(read("plain.html")).not.toMatch(/<style|page-/);

    // CSS Modules のクラス名が、HTML と CSS で一致する
    const box = read("box.html");
    const name = box.match(/<p class="([^"]+)">box<\/p>/)?.[1];
    expect(name).toBeTruthy();
    expect(box).toContain(`.${name}{color:#00f}`);
    expect(box).not.toContain(".card");
  });

  test("4 KB 以上の CSS は、名前にハッシュを付けたファイルにする", async () => {
    write("src/card.css", Array.from({ length: 300 }, (_, i) => `.card-${i} { margin: ${i}px; }`).join("\n"));
    await build();
    const href = read("index.html").match(/href="(\/assets\/[^"]+-page-[\w-]+\.css)"/)?.[1];
    expect(href).toBeTruthy();
    expect(read(href!)).toContain(".card-299");

    // 中身が変わると、名前も変わる
    write("src/card.css", readFileSync(join(root, "src/card.css"), "utf8").replace("299px", "300px"));
    await build();
    expect(read("index.html")).not.toContain(href);
  });

  test("Worker（--ssr）も同じ CSS を読む。import が変わっていたら、ビルドを止める", async () => {
    await build();
    await build({ build: { ssr: "src/index.tsx", outDir: "dist-worker" } });
    const file = readdirSync(join(root, "dist-worker")).find((name) => name.endsWith(".js"))!;
    const { default: worker } = await import(pathToFileURL(join(root, "dist-worker", file)).href);
    const html = await (await worker.request("/ssr")).text();
    expect(html).toMatch(/<style>\.card\{color:red\}\s*<\/style>/);

    write("src/card.tsx", `import "./card.css"; import "./unused.css"; export const Card = () => <p class="card">card</p>;`);
    await expect(build({ build: { ssr: "src/index.tsx", outDir: "dist-worker" } })).rejects.toThrow(/先に `vite build` を実行する/);
  });

  test("バンドルできない依存（.node）を使っていても、静的書き出しができる", async () => {
    mkdirSync(join(root, "node_modules/native"));
    write("node_modules/native/package.json", `{ "name": "native", "main": "index.js" }`);
    write("node_modules/native/index.js", `try { require("./native.node"); } catch {} exports.text = "native";`);
    writeFileSync(join(root, "node_modules/native/native.node"), Buffer.from([0xcf, 0xfa, 0xed, 0xfe]));
    write("src/card.tsx", `import "./card.css"; import native from "native"; export const Card = () => <p class="card">{native.text}</p>;`);
    await build();
    expect(read("index.html")).toContain(`<p class="card">native</p>`);
    expect(read("index.html")).toContain(".card{color:red}");
  });

  test("collectCss を書かずに Styles を使うと、ビルドを止める", async () => {
    config("");
    await expect(build()).rejects.toThrow();
    expect(existsSync(join(root, "node_modules/.vite/hono-stack-page-styles.json"))).toBe(false);
  });
});
