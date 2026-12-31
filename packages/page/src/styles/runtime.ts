import { raw } from "hono/html";
import { useContext } from "hono/jsx";
import { RequestContext } from "hono/jsx-renderer";
import { table } from "virtual:hono-stack-page/styles";

/**
 * CSS のファイル。css があれば HTML に埋め込む。
 * id は開発中だけ付く。Vite の client は、同じ data-vite-dev-id の `<link>` があると、JS から CSS を差し込まない。
 */
export type Style = { href?: string; css?: string; id?: string };
export type Table = {
  /** 読み込む順。 */
  files: Style[];
  /** モジュールの名前 → files の番号。中身は graph.js の analyze を参照。 */
  own: Record<string, number[]>;
  all: Record<string, number[]>;
  /** 全ページで読む CSS。 */
  every: number[];
  /** React の画面の入口の URL → files の番号。 */
  screens: Record<string, number[]>;
};

/** ページで使ったもの。`own:<モジュール>`、`all:<モジュール>`、`screen:<入口の URL>`。 */
type Page = { used: Set<string>; placed: boolean; nonce?: string; /** `<head>` を送ったあと。送った CSS が入る */ sent?: Set<string> };

const pages = new WeakMap<object, Page>();
const owners = new WeakMap<object, string>();

function currentPage(): Page | undefined {
  const context = useContext(RequestContext as never) as object | null;
  if (!context) return undefined;
  if (!pages.has(context)) pages.set(context, { used: new Set(), placed: false });
  return pages.get(context)!;
}

/** ここから下の 3 つは、プラグインがサーバーのモジュールに書き足す（inspect.js）。 */

/** コンポーネントの関数の先頭で呼ぶ。 */
export function use(key: string): void {
  if (!table || table.all[key]) currentPage()?.used.add(`all:${key}`);
}

/** 関数を書いていないコンポーネント（memo したもの、ほかのパッケージのもの）を覚えておく。 */
export function own<T>(value: T, key: string): T {
  if (!value || (table && !table.all[key])) return value;
  if (typeof value === "function") owners.set(value, key);
  // Menu.Trigger のように、コンポーネントをまとめたオブジェクト
  if (typeof value === "object" || typeof value === "function") {
    for (const [name, each] of Object.entries(value)) if (/^[A-Z]/.test(name) && typeof each === "function") owners.set(each, key);
  }
  return value;
}

type Node = { toStringToBuffer?: (buffer: [string, ...unknown[]]) => void };

/** JSX の関数の代わりに呼ぶ。 */
export function create(jsx: (...args: any[]) => any, key: string, args: any[]): unknown {
  const node = jsx(...args) as Node;
  const used: string[] = !table || table.own[key] ? [`own:${key}`] : [];
  const owner = typeof args[0] === "function" ? owners.get(args[0]) : undefined;
  if (owner) used.push(`all:${owner}`);

  const page = currentPage();
  if (page && !page.sent) for (const each of used) page.used.add(each);
  else if ((used.length > 0 || page) && node.toStringToBuffer) {
    // ルートのハンドラーの中（描き始める前）か、`<head>` を送ったあと。要素を HTML にするときに伝える
    const render = node.toStringToBuffer;
    node.toStringToBuffer = function (buffer) {
      const current = currentPage();
      for (const each of used) current?.used.add(each);
      if (current?.sent) write(buffer, late(current));
      render.call(this, buffer);
    };
  }
  return node;
}

function write(buffer: [string, ...unknown[]], html: string | Promise<string>) {
  if (typeof html === "string") buffer[0] += html;
  else buffer.unshift("", html.then((text) => raw(text)));
}

/** React の画面の入口が import した CSS。`<head>` で読み込めないときだけ、その場に置く HTML を返す。 */
export function screenStyles(src: string) {
  const page = currentPage() ?? { used: new Set<string>(), placed: false };
  page.used.add(`screen:${src}`);
  if (page.placed && !page.sent) return null;
  const html = page.placed ? late(page) : then(resolve([`screen:${src}`]), toHtml);
  return typeof html === "string" ? raw(html) : html.then((text) => raw(text));
}

/** `<head>` を送ったあと（ストリーミング）で初めて使った CSS。 */
function late(page: Page): string | Promise<string> {
  const used = [...page.used];
  page.used.clear();
  if (used.length === 0) return "";
  return then(resolve(used), (styles) => {
    const added = styles.filter((style) => !page.sent!.has(identify(style)));
    for (const style of added) page.sent!.add(identify(style));
    return toHtml(added, page.nonce);
  });
}

const identify = ({ href, css }: Style) => href ?? css!;
const then = <T, R>(value: T | Promise<T>, next: (value: T) => R): R | Promise<R> => (value instanceof Promise ? value.then(next) : next(value));

function resolve(used: string[]): Style[] | Promise<Style[]> {
  if (!table) return resolveInDev(used);
  const files = new Set(table.every);
  for (const each of used) {
    const [kind, name] = [each.slice(0, each.indexOf(":")), each.slice(each.indexOf(":") + 1)];
    for (const file of (kind === "own" ? table.own : kind === "all" ? table.all : table.screens)[name] ?? []) files.add(file);
  }
  return [...files].sort((a, b) => a - b).map((file) => table!.files[file]!);
}

async function resolveInDev(used: string[]): Promise<Style[]> {
  // 名前が実行時に決まる仮想モジュールなので、Vite の URL の形（\0 は __x00__）で書く。t は、前の結果を使わないため
  const url = `/@id/__x00__virtual:hono-stack-page/used-styles?used=${encodeURIComponent(used.join())}&t=${Date.now()}`;
  return (await import(/* @vite-ignore */ url)).default;
}

const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

function toHtml(styles: Style[], nonce?: string): string {
  let html = "";
  let embedded = "";
  let loaded = "";
  const flush = () => {
    if (embedded) html += `<style${nonce ? ` nonce="${escape(nonce)}"` : ""}>${embedded}</style>${loaded}`;
    embedded = loaded = "";
  };
  for (const { href, css, id } of styles) {
    if (css === undefined) {
      flush();
      html += `<link rel="stylesheet" href="${escape(href!)}"${id ? ` data-vite-dev-id="${escape(id)}"` : ""}/>`;
      continue;
    }
    // @import は、ほかの規則より前に書かないと無視される
    if (css.includes("@import")) flush();
    embedded += css;
    // アイランドの JS も読む CSS。読み込み済みだと Vite に伝えて、二重に読み込ませない（SvelteKit と同じ方法）
    if (href) loaded += `<link rel="stylesheet" href="${escape(href)}" disabled media="(max-width: 0)"/>`;
  }
  flush();
  return html;
}

const PLACE = "<!--hono-stack-page:styles-->";

export function Styles({ nonce }: { nonce?: string }) {
  const page = currentPage();
  // jsxRenderer を使わないページでは、描いたものがわからない。集めた CSS をすべて読み込む
  if (!page) {
    const html = table ? toHtml(table.files, nonce) : then(resolveInDev(["*"]), (styles) => toHtml(styles, nonce));
    return typeof html === "string" ? raw(html) : html.then((text) => raw(text));
  }
  page.placed = true;
  page.nonce = nonce;

  // 置く場所が無い呼び出し（ストリーミングで送り終えたあと）では、何も返さない。Promise を返すと、Hono が続きの HTML として送る
  const fill = ({ buffer }: { buffer?: [string] }) => (buffer?.[0].includes(PLACE) ? insert(buffer) : undefined);
  const insert = async (buffer: [string]) => {
    page.sent = new Set();
    const used = [...page.used];
    page.used.clear();
    const html = await then(resolve(used), (styles) => {
      for (const style of styles) page.sent!.add(identify(style));
      return toHtml(styles, nonce);
    });
    buffer[0] = buffer[0].replace(PLACE, () => html);
    return undefined;
  };
  // Promise で返すと、body を描き終えたあとに fill が呼ばれる（hono/css の Style と同じ仕組み）
  return Promise.resolve(raw(PLACE, [fill as never]));
}
