// 開発サーバー（vite dev）と、ビルドしたもの（vite preview）の両方を、workerd の上でブラウザから確かめる。
// `pnpm test` はビルドしてからこのファイルを動かす。
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";

/** vite のサーバーを起こし、返事をするまで待つ。 */
async function start(command, port) {
  const server = spawn("node_modules/.bin/vite", [command, "--port", String(port), "--strictPort"], {
    detached: true,
    stdio: "ignore",
  });
  for (let i = 0; ; i++) {
    if (await fetch(`http://localhost:${port}/`).then((r) => r.ok, () => false)) return server;
    if (i > 60) throw new Error(`vite ${command} が起動しない`);
    await new Promise((done) => setTimeout(done, 500));
  }
}

/** ファイルを書き換えて、終わったら元に戻す。 */
async function edit(file, from, to, run) {
  const original = readFileSync(file, "utf8");
  assert.ok(original.includes(from), `${file} に ${from} が無い`);
  try {
    writeFileSync(file, original.replace(from, to));
    await run();
  } finally {
    writeFileSync(file, original);
  }
}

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
  // サーバーだけのコンポーネント
  { path: "/lessons/hello", selector: ".toc", property: "borderLeftColor", value: "rgb(0, 96, 192)", unused: ["tabular-nums", ".editor"] },
  // アイランド
  { path: "/counter", selector: ".counter output", property: "fontVariantNumeric", value: "tabular-nums", unused: [".toc", ".editor"] },
  { path: "/", selector: "body", property: "maxWidth", value: "768px", unused: [".toc", "tabular-nums", ".editor"] },
];

async function check(type, kind, origin) {
  const browser = await type.launch();
  const page = await browser.newPage();
  const errors = [];
  const js = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("response", (r) => {
    if (r.headers()["content-type"]?.includes("javascript")) js.push(new URL(r.url()).pathname);
  });

  const open = async (path) => {
    js.length = 0;
    const res = await page.goto(origin + path, { waitUntil: "networkidle" });
    assert.equal(res.status(), 200, path);
  };
  const isReact = (p) => /react|editor/.test(p);
  const isIsland = (p) => /counter|jsx[\\/-]dom|dom-/.test(p);
  const h1 = (text) => page.waitForFunction((t) => document.querySelector("h1")?.textContent === t, text, { timeout: 15000 });

  // 一覧。島も React の画面も無い
  await open("/");
  assert.deepEqual(await page.locator(".links a").allTextContents(), ["教材: hello", "島と Durable Object", "React の画面"]);
  assert.equal(js.some(isReact), false, "一覧に React が届いた");
  assert.equal(js.some(isIsland), false, "一覧に島の JS が届いた");
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).maxWidth), "768px", "CSS が読み込まれていない");

  // 教材（プロジェクトの外の MDX）。YAML の frontmatter、見出し、相対パスの画像
  await open("/lessons/hello");
  assert.equal(await page.title(), "はじめての教材");
  assert.equal(await page.locator("article > h1").textContent(), "はじめての教材");
  assert.deepEqual(await page.locator(".toc a").allTextContents(), ["図", "コード"]);
  assert.doesNotMatch(await page.locator("article").textContent(), /title:/, "frontmatter が本文に出た");
  assert.equal(await page.locator("pre.astro-code").count(), 1, "コードが色付けされていない");
  const images = await page.locator("article img").evaluateAll((imgs) =>
    imgs.map((img) => ({
      alt: img.alt,
      src: img.getAttribute("src"),
      naturalWidth: img.naturalWidth,
      attributes: ["width", "height", "loading", "decoding"].map((name) => img.getAttribute(name)),
    })),
  );
  assert.deepEqual(images.map((i) => i.alt), ["四角の図", "赤い写真", "赤い点"]);
  assert.deepEqual(images.map((i) => i.attributes), [
    ["40", "20", "lazy", "async"],
    ["96", "64", "lazy", "async"],
    ["12", "8", "lazy", "async"],
  ]);
  for (const image of images) {
    assert.ok(image.naturalWidth > 0, `${image.alt} が読み込めない: ${image.src}`);
  }
  if (kind === "build") {
    assert.match(images[0].src, /^\/assets\/box-[\w-]+\.svg$/);
    assert.match(images[1].src, /^\/assets\/photo-[\w-]+\.webp$/);
    assert.match(images[2].src, /^data:image\/webp;base64,/, "4 KB 未満の画像が埋め込まれていない");
  }
  assert.equal(js.some(isReact) || js.some(isIsland), false, "教材に島か React の JS が届いた");

  // 島と Durable Object。島の数は DO が持ち、読み込み直しても残る
  await open("/counter");
  await page.waitForSelector("hono-island[data-started]");
  // 島が import した CSS が、ビルドしたあとも当たる
  assert.equal(await page.locator(".counter output").evaluate((el) => getComputedStyle(el).fontVariantNumeric), "tabular-nums", "島の CSS が当たっていない");
  const count = Number(await page.locator(".counter output").textContent());
  await page.getByRole("button", { name: "増やす" }).click();
  await page.waitForFunction((n) => document.querySelector(".counter output")?.textContent === String(n), count + 1);
  await open("/counter");
  assert.equal(await page.locator(".counter output").textContent(), String(count + 1), "DO の数が残っていない");
  assert.deepEqual(await (await fetch(`${origin}/api/counter/page`)).json(), { count: count + 1 });
  assert.equal(js.some(isReact), false, "島のページに React が届いた");

  // React の画面。入口の JS が import した CSS が、ビルドしたあとも当たる
  await open("/editor");
  const textarea = page.locator(".editor textarea");
  await textarea.waitFor();
  assert.equal(await page.locator(".editor .steps").textContent(), "文字を書き換えると、下に文字数が出る。");
  assert.equal(await page.locator(".editor output").textContent(), "5 文字");
  await textarea.fill("Hono");
  assert.equal(await page.locator(".editor output").textContent(), "4 文字");
  assert.equal(await textarea.evaluate((el) => getComputedStyle(el).outlineColor), "rgb(0, 128, 0)", "React の画面の CSS が当たっていない");
  assert.equal(js.some(isIsland), false, "React の画面に島の JS が届いた");
  if (kind === "build") assert.equal(await page.locator('link[href="/assets/editor.css"]').count(), 1);
  // 置き場所の要素は箱を作らないので、React の画面は親の flex の高さに収まる（中身の高さまで伸びない）
  const [frame, editor] = await page.locator(".frame, .editor").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
  assert.equal(editor, frame - 2, "React の画面が親の高さに収まっていない"); // .frame の枠線の上下 1px

  if (kind === "dev") {
    // Worker の側のファイルを変えると、ページが再読み込みされる。島も React の画面も無いページでも届く（ViteClient）
    await open("/");
    await edit("src/routes/pages.tsx", "<h1>Cloudflare の見本</h1>", "<h1>Cloudflare の見本（変更）</h1>", () =>
      h1("Cloudflare の見本（変更）"),
    );
    await h1("Cloudflare の見本");
    // プロジェクトの外の MDX を変えても再読み込みされる
    await open("/lessons/hello");
    await edit("../cloudflare-content/lessons/hello.mdx", "title: はじめての教材", "title: はじめての教材（変更）", () =>
      h1("はじめての教材（変更）"),
    );
    await h1("はじめての教材");
  }

  await checkFirstView(type, origin, firstViews);
  assert.deepEqual(errors, []);
  console.log(`ok ${type.name()} ${kind}`);
  await browser.close();
}

const preview = await start("preview", 4811);
const dev = await start("dev", 4812);
try {
  for (const type of [chromium, webkit]) {
    await check(type, "dev", "http://localhost:4812");
    await check(type, "build", "http://localhost:4811");
  }
} finally {
  process.kill(-dev.pid);
  process.kill(-preview.pid);
}
