import { parseSync } from "vite";
import { describe, expect, test } from "vite-plus/test";
import { analyze, group, type Graph } from "./graph.js";
import { inspect } from "./inspect.js";

/** ファイルの一覧から graph を作る。JSX は、ビルドと同じく関数の呼び出しに変換してから渡す */
function graphOf(files: Record<string, string>): Graph {
  const graph: Graph = new Map();
  for (const [file, source] of Object.entries(files)) {
    const code = source.includes("jsx(") ? `import { jsx } from "hono/jsx/jsx-runtime"; ${source}` : source;
    const { imports, reexports, ...module } = inspect(parseSync(`${file}.js`, code).program, file, code);
    graph.set(file, {
      ...module,
      key: file,
      edges: imports.map(({ source, ...edge }) => ({ ...edge, to: source })),
      reexports: reexports.map(({ source, ...each }) => ({ ...each, to: source })),
    });
  }
  return graph;
}

const card = `import "card.css"; export const Card = () => jsx("div", {});`;
const button = `import "button.css"; export function Button() { return jsx("button", {}); }`;
const home = `import { Card } from "card"; import "home.css"; export const Home = () => jsx(Card, {});`;

describe("必要な CSS", () => {
  test("コンポーネントは、import をたどった CSS を、import した順（依存先が先）で使う", () => {
    const { all } = analyze(graphOf({ app: `import { Home } from "home"; jsx(Home, {})`, home, card }));
    expect(all("home")).toEqual(["card.css", "home.css"]);
  });

  test("1 つのファイルに複数のルートを書いても、タグに使っただけの画面の CSS は混ざらない", () => {
    const app = `import { Card } from "card"; import { Button } from "button"; import "app.css"; f(() => jsx(Card, {})); f(() => jsx(Button, {}));`;
    const { own, every } = analyze(graphOf({ app, card, button }));
    expect(own("app")).toEqual(["app.css"]);
    expect(every).toEqual([]);
  });

  test("レイアウトを書いたファイルが別のルートのファイルを import しても、その CSS は混ざらない", () => {
    const app = `import { posts } from "posts"; import "app.css"; f(() => jsx("html", {})); g(posts);`;
    const posts = `import { Hono } from "hono"; import "posts.css"; export const posts = new Hono().get("/", () => jsx("p", {}));`;
    const { own, every } = analyze(graphOf({ app, posts }));
    expect(own("app")).toEqual(["app.css"]);
    expect(own("posts")).toEqual(["posts.css"]);
    expect(every).toEqual([]);
  });

  test("タグ以外でも使ったコンポーネントの CSS は、減らさずに入れる", () => {
    const app = `import { Card } from "card"; f(() => jsx("main", { Content: Card }));`;
    expect(analyze(graphOf({ app, card })).own("app")).toEqual(["card.css"]);
  });

  test("export し直すだけのファイルを経由しても、使うコンポーネントの CSS だけになる", () => {
    const files = {
      app: `import { Home } from "home"; jsx(Home, {})`,
      home: `import { Card } from "ui"; export const Home = () => jsx(Card, {});`,
      ui: `export * from "button"; export { Card } from "card";`,
      card,
      button,
    };
    expect(analyze(graphOf(files)).all("home")).toEqual(["card.css"]);
    // 名前がわからない import では、すべて入れる
    const all = analyze(graphOf({ ...files, home: `import * as Ui from "ui"; export const Home = () => jsx(Ui.Card, {});` })).all("home");
    expect(all).toEqual(["button.css", "card.css"]);
  });

  test("コンポーネントを通らずに読み込む CSS は、全ページに入れる", () => {
    const app = `import "global.css"; import posts from "posts"; import { box } from "box"; export default f(posts, box);`;
    const posts = `import { Card } from "card"; import "posts.css"; export default f(() => jsx(Card, {}));`;
    const box = `import styles from "box.module.css"; export const box = () => "<p class=" + styles.box + ">";`;
    const { every, own } = analyze(graphOf({ app, posts, box, card }));
    expect(every).toEqual(["global.css", "box.module.css"]);
    expect(own("posts")).toEqual(["posts.css"]);
  });

  test("html で HTML を作るルートのファイルの CSS は、全ページに入れる", () => {
    const app = `import { html } from "hono/html"; import "app.css"; f(() => jsx("p", {})); f(() => html\`<p>\`);`;
    expect(analyze(graphOf({ app })).every).toEqual(["app.css"]);
  });

  test("循環する import があっても止まらない", () => {
    const a = `import { B } from "b"; import "a.css"; export const A = () => jsx(B, {});`;
    const b = `import { A } from "a"; import "b.css"; export const B = () => jsx(A, {});`;
    const { all } = analyze(graphOf({ app: `import { A } from "a"; jsx(A, {})`, a, b }));
    expect(all("a")).toEqual(["b.css", "a.css"]);
    expect(all("b")).toEqual(["b.css", "a.css"]);
  });
});

describe("ファイルのまとめ方", () => {
  const groups = (files: Record<string, string>) => group(analyze(graphOf(files))).map(({ css }) => css);
  const screen = (name: string, ...imports: string[]) =>
    `${imports.map((each) => `import "${each}.css";`).join("")} export const ${name} = () => jsx("p", {});`;
  const app = `import { A } from "a"; import { B } from "b"; f(() => jsx(A, {})); f(() => jsx(B, {}));`;

  test("画面ごとに 1 つ、両方の画面で使う分は別の 1 つにまとめる", () => {
    const files = { app, a: screen("A", "x", "y", "a1", "a2"), b: screen("B", "x", "y", "b1", "b2") };
    expect(groups(files)).toEqual([["x.css", "y.css"], ["a1.css", "a2.css"], ["b1.css", "b2.css"]]);
  });

  test("まとめると順番が変わるときは、分ける", () => {
    const files = { app, a: screen("A", "x", "a1", "y"), b: screen("B", "x", "y") };
    expect(groups(files)).toEqual([["x.css"], ["a1.css"], ["y.css"]]);
  });

  test("全ページで読む CSS は、画面でも使っていても 1 つにまとめる", () => {
    const files = { app: `import "x.css"; import "y.css"; ${app}`, a: screen("A", "y", "a1"), b: screen("B", "b1") };
    // JSX を書いたファイルなので、最上位の import でも全ページには入れない
    const entry = { ...files, main: `import "x.css"; import "y.css"; import app from "app"; export default app;` };
    expect(groups(entry)).toEqual([["x.css", "y.css"], ["a1.css"], ["b1.css"]]);
  });
});

describe("書き足すもの", () => {
  const edited = (source: string) => {
    const code = `import { jsx } from "hono/jsx/jsx-runtime"; ${source}`;
    const { edits, added } = inspect(parseSync("a.js", code).program, "k", code);
    let output = code;
    for (const { start, end, text } of edits.sort((a, b) => b.start - a.start)) output = output.slice(0, start) + text + output.slice(end);
    parseSync("a.js", added.join(" ") + output).errors.forEach((error) => expect.fail(error.message));
    return output.slice(output.indexOf(";") + 2);
  };

  test("コンポーネントの関数の先頭で伝える", () => {
    expect(edited(`export function A() { "use x"; return jsx("p", {}); }`)).toBe(`export function A() { "use x"; __styles.use("k"); return jsx("p", {}); }`);
    expect(edited(`export const A = () => jsx("p", {});`)).toBe(`export const A = () => (__styles.use("k"), jsx("p", {}));`);
    expect(edited(`const A = () => jsx("p", {}); export { A };`)).toBe(`const A = () => (__styles.use("k"), jsx("p", {})); export { A };`);
    expect(edited(`export const A = () => /* @__PURE__ */ jsx("p", {});`)).toBe(`export const A = () => (__styles.use("k"), /* @__PURE__ */ jsx("p", {}));`);
    expect(edited(`export default function () { return jsx("p", {}); }`)).toContain(`{ __styles.use("k"); return`);
  });

  test("関数でないものは、使わなければビルドで消える形で覚える", () => {
    expect(edited(`export const A = memo(() => jsx("p", {}));`)).toBe(`export const A = /*#__PURE__*/ __styles.own(memo(() => jsx("p", {})), "k");`);
    expect(edited(`export const a = f(() => jsx("p", {}));`)).toBe(`export const a = f(() => jsx("p", {}));`);
  });
});
