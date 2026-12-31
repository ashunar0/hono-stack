// 開発サーバーと、ビルドしたもの（静的なファイル + Worker）の両方をブラウザで確かめる。
// `pnpm test` はビルドしてからこのファイルを動かす。hono-islands の test/run.mjs を元にしている。
import { spawnSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { createServer } from "vite";

// 描画に失敗したページがあると、ビルドが止まる
{
  const outDir = mkdtempSync(join(tmpdir(), "broken-"));
  const build = spawnSync("node_modules/.bin/vp", ["build", "--outDir", outDir], {
    env: { ...process.env, VITE_BROKEN_PAGE: "1" },
    encoding: "utf8",
  });
  assert.notEqual(build.status, 0, "描画に失敗したページがあるのにビルドが通った");
  assert.match(build.stdout + build.stderr, /描画に失敗したページがある/);
  console.log("ok 描画に失敗したページでビルドが止まる");
}

// 本番と同じ構成。dist のファイルと Worker を、ローカルの Workers 環境で動かす
const worker = spawn("node_modules/.bin/wrangler", ["dev", "--port", "4801"], { detached: true, stdio: "ignore" });
for (let i = 0; ; i++) {
  if (await fetch("http://localhost:4801/").then((r) => r.ok, () => false)) break;
  if (i > 60) throw new Error("wrangler dev が起動しない");
  await new Promise((done) => setTimeout(done, 500));
}
const dev = await createServer({ server: { port: 4802, strictPort: true }, logLevel: "warn" });
await dev.listen();

/**
 * JavaScript を止めた最初の表示で、コンポーネントが import した CSS が付いている。
 * unused は、そのページで使わないコンポーネントの CSS の一部。
 */
async function checkFirstView(type, origin, pages) {
  const browser = await type.launch();
  for (const { path, selector, property, value, unused } of pages) {
    // CSS の中身を読めるよう、キャッシュのない状態で開く
    const page = await browser.newPage({ javaScriptEnabled: false });
    const sheets = [];
    page.on("response", (r) => r.request().resourceType() === "stylesheet" && sheets.push(r.text()));
    const res = await page.goto(origin + path, { waitUntil: "networkidle" });
    const css = (await res.text()) + (await Promise.all(sheets)).join();
    const actual = await page.locator(selector).first().evaluate((el, name) => getComputedStyle(el)[name], property);
    assert.equal(actual, value, `${path} の ${selector} に CSS が付いていない`);
    for (const each of unused) assert.equal(css.includes(each), false, `${path} に、使わない CSS（${each}）がある`);
    await page.close();
  }
  await browser.close();
}

const firstViews = [
  // サーバーだけのコンポーネント（2 つめは CSS Modules）
  { path: "/", selector: ".lesson-list p", property: "marginTop", value: "0px", unused: [".quiz", ".workspace-frame", ".code-block"] },
  { path: "/lessons/jsx", selector: "aside", property: "borderLeftWidth", value: "4px", unused: [".quiz", ".workspace-frame", ".lesson-list"] },
  // アイランド
  { path: "/lessons/signal", selector: ".quiz", property: "borderTopWidth", value: "1px", unused: [".workspace-frame", ".lesson-list"] },
  // React の画面。中身は JavaScript が描くので、置き場所の枠の CSS だけを見る
  { path: "/workspace/button", selector: ".workspace-frame", property: "display", value: "flex", unused: [".quiz", ".lesson-list"] },
  // リクエストごとに描く画面
  { path: "/me", selector: "body", property: "marginTop", value: "0px", unused: [".quiz", ".workspace-frame", ".lesson-list"] },
];

async function check(type, kind, origin) {
  const browser = await type.launch();
  const page = await browser.newPage();
  const errors = [];
  const js = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("404") && errors.push(m.text()));
  page.on("response", async (r) => { if (r.headers()["content-type"]?.includes("javascript")) js.push(new URL(r.url()).pathname); });

  const open = async (path) => {
    js.length = 0;
    const res = await page.goto(origin + path, { waitUntil: "networkidle" });
    assert.equal(res.status(), 200, path);
  };
  const isReact = (p) => /react|workspace/.test(p);
  const isIsland = (p) => /quiz|score|counter|solved|jsx[\\/-]dom|dom-/.test(p);
  const press = (name) => page.getByRole("button", { name, exact: true }).click();

  // 一覧
  await open("/");
  assert.deepEqual(await page.locator(".lesson-list a").allTextContents(), ["JSX で HTML を書く", "signal で状態を持つ"]);
  assert.equal(js.some(isReact), false, "一覧に React が届いた");
  assert.equal(js.some(isIsland), false, "一覧に島の JS が届いた");
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).maxWidth), "none", "CSS が読み込まれていない");

  // 島のない教材
  await page.getByRole("link", { name: "JSX で HTML を書く" }).click();
  await page.waitForLoadState("networkidle");
  assert.equal(await page.title(), "JSX で HTML を書く");
  assert.equal(js.some(isIsland), false, "島のない教材に島の JS が届いた");
  assert.equal(js.some(isReact), false, "教材に React が届いた");

  // 島のある教材。load の 2 つと idle の 1 つが起動し、visible の正解数は画面に入るまで読み込まない
  await page.setViewportSize({ width: 800, height: 400 });
  await open("/lessons/signal");
  await page.waitForFunction(() => document.querySelectorAll("[data-started]").length === 3);
  assert.equal(await page.locator("hono-island[start=idle][data-started]").count(), 1, "idle の島が起動していない");
  assert.equal(js.some((p) => /score/.test(p)), false, "画面に入る前に読み込まれた");
  // idle の島
  await page.locator(".counter button").click();
  await page.locator(".counter button").click();
  assert.equal(await page.locator(".counter output").textContent(), "2");
  // 島が import した CSS が、ビルドしたあとも当たる
  assert.equal(await page.locator(".counter output").evaluate((el) => getComputedStyle(el).fontVariantNumeric), "tabular-nums", "島の CSS が当たっていない");
  // 起動前に正解しておいても、起動したときに反映される（signal の共有）
  await page.locator(".quiz").first().getByRole("button", { name: "count.value++" }).click();
  assert.equal(await page.locator("hono-island[start=visible][data-started]").count(), 0);
  await page.locator(".score").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelectorAll("[data-started]").length === 4);
  const score = () => page.locator(".score").textContent();
  assert.equal(await score(), "正解数: 1 / 2");
  await press("count++");
  assert.equal(await page.locator(".quiz output").first().textContent(), "不正解です");
  assert.equal(await score(), "正解数: 0 / 2");
  await page.locator(".quiz").first().getByRole("button", { name: "count.value++" }).click();
  await press("同じ signal を import する");
  assert.equal(await page.locator(".quiz output").first().textContent(), "正解です");
  assert.equal(await score(), "正解数: 2 / 2");
  await press("props で渡す");
  assert.equal(await score(), "正解数: 1 / 2");
  assert.equal(js.some((p) => /message|code-block|content|features/.test(p)), false, "本文の JS が届いた");
  assert.equal(js.some(isReact), false, "島のある教材に React が届いた");

  // React の画面
  await open("/lessons/jsx");
  await page.getByRole("link", { name: "ワークスペースで練習する" }).click();
  const editor = page.getByRole("textbox");
  await editor.waitFor();
  assert.equal(await page.locator(".workspace section figure.code-block").count(), 1, "サーバーが描いた手順が表示されていない");
  const preview = page.frameLocator("iframe");
  assert.equal(await preview.locator("#text").textContent(), "こんにちは");
  await press("script.js");
  await editor.fill(`document.querySelector("#button").addEventListener("click", () => { document.querySelector("#text").textContent = "</script>変更後"; });`);
  await preview.locator("#button").click();
  assert.equal(await preview.locator("#text").textContent(), "</script>変更後");
  await press("index.html");
  assert.match(await editor.inputValue(), /こんにちは/, "タブの切り替えでコードが失われた");
  assert.equal(js.some(isIsland), false, "React の画面に島の JS が届いた");
  // 置き場所の要素は箱を作らないので、React の画面は親の flex の高さに収まる（中身の高さまで伸びない）
  const [frame, workspace] = await page.locator(".workspace-frame, .workspace").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
  assert.equal(workspace, frame, "React の画面が親の高さに収まっていない");

  // リクエストごとに描く画面
  await open("/me");
  assert.match(await page.locator("main").textContent(), /名前が登録されていません/);
  await page.getByLabel("名前").fill("<b>旭</b>");
  await press("保存");
  await page.getByText("ようこそ、<b>旭</b>さん").waitFor();
  await page.reload();
  assert.equal(await page.getByText("ようこそ、<b>旭</b>さん").count(), 1, "再読み込みで名前が消えた");
  assert.equal(js.some((p) => isIsland(p) || isReact(p)), false);
  const post = (name, from) => fetch(`${origin}/me`, { method: "POST", redirect: "manual", headers: { origin: from }, body: new URLSearchParams({ name }) });
  assert.equal((await post("a", origin)).status, 303);
  assert.equal((await post("あ".repeat(21), origin)).status, 400);
  assert.equal((await post("a", "https://evil.example")).status, 403, "別のサイトからの送信が通った");
  assert.equal((await fetch(`${origin}/none`)).status, 404);

  if (kind === "build") {
    // ETag が付くのは静的なファイルだけ。どちらが返したかの目印にする
    const isFile = async (path) => (await fetch(origin + path)).headers.has("etag");
    assert.deepEqual(await Promise.all(["/", "/lessons/signal", "/workspace/button", "/me"].map(isFile)), [true, true, true, false]);
    assert.equal(existsSync("dist/me.html"), false, "リクエストごとに描く画面が書き出された");
  }

  if (kind === "dev") {
    // サーバーだけで使うファイルを変えると、ページが再読み込みされる
    const file = "src/content/lessons/jsx.tsx";
    const original = readFileSync(file, "utf8");
    await open("/lessons/jsx");
    try {
      writeFileSync(file, original.replace("JSX で HTML を書く", "JSX で HTML を書く（変更）"));
      await page.waitForFunction(() => document.querySelector("h1")?.textContent === "JSX で HTML を書く（変更）", null, { timeout: 10000 });
    } finally {
      writeFileSync(file, original);
    }
    await page.waitForFunction(() => document.querySelector("h1")?.textContent === "JSX で HTML を書く", null, { timeout: 10000 });
  }

  await checkFirstView(type, origin, firstViews);
  assert.deepEqual(errors, []);
  console.log(`ok ${type.name()} ${kind}`);
  await browser.close();
}
try {
  for (const type of [chromium, webkit]) {
    await check(type, "dev", "http://localhost:4802");
    await check(type, "build", "http://localhost:4801");
  }
} finally { await dev.close(); process.kill(-worker.pid); }
