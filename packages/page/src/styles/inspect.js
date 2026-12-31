// @ts-check
import { isCSSRequest } from "vite";

const JSX_RUNTIME = /^hono\/jsx\/jsx(-dev)?-runtime$/;
const JSX_FUNCTIONS = new Set(["jsx", "jsxs", "jsxDEV"]);
const MAKES_HTML = /^hono\/(html|jsx)$/;
const HTML_FUNCTIONS = new Set(["html", "raw", "jsx", "createElement"]);

/** @typedef {{ source: string, css: boolean, dynamic?: boolean, tagOnly?: boolean, names?: string[] }} Import */
/** @typedef {{ start: number, end: number, text: string }} Edit */

/**
 * サーバーのモジュール（JS に変換したあと）を読んで、import の一覧と、描画したことを伝えるために書き足すものを返す。
 * @param {any} ast
 * @param {string} key
 * @param {string} code
 */
export function inspect(ast, key, code) {
  /** @type {Import[]} */
  const imports = [];
  /** @type {{ name: string, source: string, from: string }[]} */
  const reexports = [];
  /** @type {Set<string>} */
  const exports = new Set();
  /** @type {Edit[]} */
  const edits = [];
  /** @type {string[]} */
  const added = [];
  const id = JSON.stringify(key);

  /** @type {any[]} */
  const body = ast.body;
  /** @type {Map<string, string>} JSX の関数の、ファイルの中での名前 */
  const jsx = new Map();
  let html = false;
  let app = false;
  for (const node of body) {
    if (node.type !== "ImportDeclaration") continue;
    for (const { type, imported, local, start, end } of node.specifiers) {
      if (type !== "ImportSpecifier") continue;
      if (/^hono(\/(tiny|quick))?$/.test(node.source.value) && imported.name === "Hono") app = true;
      if (MAKES_HTML.test(node.source.value) && HTML_FUNCTIONS.has(imported.name)) html = true;
      if (!JSX_RUNTIME.test(node.source.value) || !JSX_FUNCTIONS.has(imported.name)) continue;
      jsx.set(local.name, `__styles_${local.name}`);
      edits.push({ start, end, text: `${imported.name} as __styles_${local.name}` });
      // 関数の宣言は巻き上げられるので、循環する import の途中で呼ばれても動く
      added.push(`function ${local.name}(...args) { return __styles.create(__styles_${local.name}, ${id}, args); }`);
    }
  }

  const { used, tags, dynamic } = references(body, new Set(jsx.keys()));
  let barrel = body.length > 0;
  /** @type {Map<string, any>} 最上位で宣言した変数と関数 */
  const declared = new Map();
  /** @type {Set<string>} */
  const importedNames = new Set();
  for (const node of body) {
    if (node.type === "ImportDeclaration") {
      const css = isCss(node.source.value);
      if (css) barrel = false;
      const names = node.specifiers.map((/** @type {any} */ each) => (each.type === "ImportDefaultSpecifier" ? "default" : each.imported?.name));
      const locals = node.specifiers.map((/** @type {any} */ each) => each.local.name);
      for (const local of locals) importedNames.add(local);
      imports.push({
        source: node.source.value,
        css,
        names: names.length > 0 && names.every(Boolean) ? names : undefined,
        tagOnly: locals.length > 0 && locals.every((/** @type {string} */ name) => (used.get(name) ?? 0) === (tags.get(name) ?? 0)),
      });
    } else if (node.type === "ExportAllDeclaration") {
      const name = node.exported?.name ?? "*";
      if (name !== "*") exports.add(name);
      imports.push({ source: node.source.value, css: false });
      reexports.push({ name, source: node.source.value, from: "*" });
    } else if (node.type === "ExportNamedDeclaration" && node.source) {
      imports.push({ source: node.source.value, css: false });
      for (const { exported, local } of node.specifiers) {
        exports.add(nameOf(exported));
        reexports.push({ name: nameOf(exported), source: node.source.value, from: nameOf(local) });
      }
    } else {
      // import した値をそのまま export するだけなら、まとめ用のファイルのまま
      if (node.type !== "ExportNamedDeclaration" || node.declaration || node.specifiers.length === 0) barrel = false;
      const declaration = node.type === "ExportNamedDeclaration" ? node.declaration : node;
      if (declaration?.type === "VariableDeclaration") for (const each of declaration.declarations) declared.set(each.id.name, each.init);
      else if (declaration?.type === "FunctionDeclaration" && declaration.id) declared.set(declaration.id.name, declaration);
    }
  }
  for (const source of dynamic) if (!isCss(source)) imports.push({ source, css: false, dynamic: true });

  const hasCss = imports.some(({ css }) => css);
  let components = false;

  /**
   * 呼び出しの直前の `@__PURE__` は、間に何かを挟むと無視され、ビルドで警告になるので、その前に書き足す。
   * @param {number} at
   */
  const beforePure = (at) => at - (/\/\*\s*[@#]__PURE__\s*\*\/\s*$/.exec(code.slice(0, at))?.[0].length ?? 0);
  /**
   * export した値を描いたときに、このファイルの CSS を読み込ませる。
   * @param {any} value
   */
  const mark = (value) => {
    if (!value) return;
    if (/Function/.test(value.type)) {
      // async の関数も、最初の await より前に伝わる
      if (value.body.type === "BlockStatement") {
        // "use strict" などの後ろに入れる
        const at = value.body.body.find((/** @type {any} */ each) => !each.directive)?.start ?? value.body.end - 1;
        edits.push({ start: at, end: at, text: `__styles.use(${id}); ` });
      } else {
        const start = beforePure(value.body.start);
        const { end } = value.body;
        edits.push({ start, end: start, text: `(__styles.use(${id}), ` }, { start: end, end, text: ")" });
      }
    } else if (!/Literal$/.test(value.type) && value.type !== "ClassDeclaration") {
      // memo(...) や、コンポーネントをまとめたオブジェクトなど。使わない export は、今までどおりビルドで消える
      const start = beforePure(value.start);
      edits.push({ start, end: start, text: `/*#__PURE__*/ __styles.own(` }, { start: value.end, end: value.end, text: `, ${id})` });
    }
  };
  const marks = jsx.size > 0 || hasCss;
  /** @param {string} name @param {string} [local] */
  const add = (name, local) => {
    exports.add(name);
    const component = /^[A-Z]/.test(name);
    components ||= component;
    if (!marks || (!component && name !== "default") || !local) return;
    if (declared.has(local)) {
      mark(declared.get(local));
      declared.set(local, undefined);
    } else if (hasCss && importedNames.has(local)) added.push(`__styles.own(${local}, ${id});`);
  };
  for (const node of body) {
    if (node.type === "ExportDefaultDeclaration") {
      exports.add("default");
      if (!marks) continue;
      if (node.declaration.type === "Identifier") add("default", node.declaration.name);
      else mark(node.declaration);
    } else if (node.type === "ExportNamedDeclaration" && !node.source) {
      if (node.declaration?.declarations) for (const each of node.declaration.declarations) add(each.id.name ?? "", each.id.name);
      else if (node.declaration?.id) add(node.declaration.id.name, node.declaration.id.name);
      for (const { exported, local } of node.specifiers) add(nameOf(exported), local.name);
    }
  }
  for (const { name, source, from } of reexports) {
    if (!/^[A-Z]/.test(name)) continue;
    components ||= hasCss;
    // CSS を import して、ほかのパッケージのコンポーネントを export し直すファイル
    if (!hasCss || from === "*") continue;
    const local = `__styles_export_${added.length}`;
    added.push(`import { ${from} as ${local} } from ${JSON.stringify(source)}; __styles.own(${local}, ${id});`);
  }

  return { imports, reexports, exports, jsx: jsx.size > 0, html, app, components, barrel, edits, added };
}

/** @param {string} source */
const isCss = (source) => isCSSRequest(source) && !/[?&](url|inline|raw)\b/.test(source);
/** @param {any} node */
const nameOf = (node) => node.name ?? node.value;

/**
 * 名前ごとに、使った回数と、そのうち JSX のタグとして使った回数を数える。
 * 同じ名前の別の変数も数える。タグ以外でも使っていると見なすので、CSS が増えることはあっても減らない。
 * @param {any[]} body
 * @param {Set<string>} jsx
 */
function references(body, jsx) {
  /** @type {Map<string, number>} */
  const used = new Map();
  /** @type {Map<string, number>} */
  const tags = new Map();
  /** @type {string[]} */
  const dynamic = [];
  /** @param {Map<string, number>} counts @param {string} name */
  const count = (counts, name) => counts.set(name, (counts.get(name) ?? 0) + 1);

  /** @param {any} node */
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node.type !== "string" || node.type === "ImportDeclaration") return;
    if (node.type === "Identifier") count(used, node.name);
    if (node.type === "ImportExpression" && typeof node.source.value === "string") dynamic.push(node.source.value);
    if (node.type === "CallExpression" && jsx.has(node.callee.name)) {
      let tag = node.arguments[0];
      while (tag?.type === "MemberExpression") tag = tag.object;
      if (tag?.type === "Identifier") count(tags, tag.name);
    }
    for (const name in node) {
      // `page.Content` の Content は、変数ではない
      if (name === "property" && node.type === "MemberExpression" && !node.computed) continue;
      const value = node[name];
      if (value && typeof value === "object") walk(value);
    }
  };
  walk(body);
  return { used, tags, dynamic };
}
