// @ts-check
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { build, createBuilder, isCSSRequest } from "vite";
import { analyze, group } from "./graph.js";
import { inspect } from "./inspect.js";

/** @import { Plugin, ResolvedConfig, ViteDevServer } from "vite" */
/** @import { Graph } from "./graph.js" */
/** @import { Table } from "./runtime" */

/** @param {string} path */
const own = (path) => fileURLToPath(new URL(path, import.meta.url));
const runtime = own("./runtime.ts");
const packageDir = own("..");

const TABLE = "virtual:hono-stack-page/styles";
const USED = "virtual:hono-stack-page/used-styles?";
const COLLECTED = "\0virtual:hono-stack-page/collected-css";
/** 対応表が決まるまで、Worker に書いておく文字列。 */
const PLACEHOLDER = "@@HONO_STACK_PAGE_STYLES@@";

/**
 * サーバーとブラウザのビルドの間で受け渡すもの。環境ごとに別のプラグインの実体が作られるので、モジュールに置く。
 * @typedef {object} State
 * @property {Graph} graph
 * @property {number} version graph を変えた回数
 * @property {ReturnType<typeof analyze> & { version: number }} [analysis]
 * @property {boolean} [probing] CSS を調べるだけのビルドの途中
 * @property {Table} [table] ブラウザ用のビルドで決めた対応表
 * @property {string[]} waiting 対応表を書き込む Worker のファイル
 */
/** @type {Map<string, State>} */
const states = new Map();
/** @param {string} root */
function stateOf(root) {
  let state = states.get(root);
  if (!state) states.set(root, (state = { graph: new Map(), version: 0, waiting: [] }));
  return state;
}
/** @param {State} state */
function analysisOf(state) {
  if (state.analysis?.version !== state.version) state.analysis = { ...analyze(state.graph), version: state.version };
  return state.analysis;
}

/** @param {string} id */
const withoutQuery = (id) => id.replace(/\?.*$/, "");
/** @param {string} text */
const digest = (text) => createHash("sha256").update(text).digest("hex").slice(0, 8);
/** @param {string} root @param {string} file */
const fromRoot = (root, file) => relative(root, file).replaceAll("\\", "/");

/**
 * サーバーが描くコンポーネントの CSS を集め、Styles で読み込めるようにする（`collectCss: true`）。
 * @param {{ entry?: string, assets: string[] }} options entry は Node.js の形だけ
 * @returns {Plugin[]}
 */
export function collectStyles(options) {
  return [serverStyles(options), clientStyles(options)];
}

/**
 * サーバーのモジュールの import を記録し、コンポーネントを描いたことが Styles に伝わるようにする。
 * @param {{ entry?: string }} options
 * @returns {Plugin}
 */
function serverStyles({ entry }) {
  /** @type {ResolvedConfig} */
  let config;
  /** @type {ViteDevServer | undefined} */
  let server;
  let dev = false;
  return {
    name: "hono-stack-page:server-styles",
    enforce: "post",
    applyToEnvironment: (environment) => environment.config.consumer === "server",
    configResolved(resolved) {
      config = resolved;
      // 静的書き出しが描画に使うサーバー（build.ssr が付く）は、開発サーバーではない
      dev = config.command === "serve" && !config.build.ssr;
    },
    configureServer(devServer) {
      server = devServer;
    },
    // 同じプロセスで続けてビルドしたときに、前回の結果を使わない
    buildApp: {
      order: "pre",
      async handler() {
        states.delete(config.root);
      },
    },
    buildStart() {
      if (entry && config.command === "build" && !stateOf(config.root).probing) states.delete(config.root);
    },
    resolveId: {
      // Vite がファイルを探すより先に差し替える
      order: "pre",
      handler(source, importer) {
        if (source === TABLE || source.startsWith(USED)) return "\0" + source;
        // 使わないプロジェクトのビルド結果を変えないよう、使うときだけ差し替える
        if (importer !== join(packageDir, "index.ts")) return;
        if (source === "./styles/styles") return runtime;
        if (source === "./react-screen/server") return own("../react-screen-with-styles.tsx");
      },
    },
    async load(id) {
      const state = stateOf(config.root);
      if (id === "\0" + TABLE) return `export const table = ${dev ? "undefined" : `JSON.parse(${tableText(state)})`};`;
      if (id.startsWith("\0" + USED) && server) {
        const used = new URLSearchParams(id.slice(USED.length + 1)).get("used") ?? "";
        return `export default ${JSON.stringify(await usedInDev(server, state, used.split(",")))};`;
      }
    },
    async transform(code, id) {
      const state = stateOf(config.root);
      if (id.startsWith(packageDir) || isCSSRequest(id) || !/\b(import|export)\b/.test(code)) return;

      const key = digest(fromRoot(config.root, id));
      const module = inspect(this.parse(code), key, code);
      if (!state.table) {
        /** @type {Map<string, string | undefined>} */
        const resolved = new Map();
        for (const { source } of [...module.imports, ...module.reexports]) {
          if (!resolved.has(source)) resolved.set(source, (await this.resolve(source, id))?.id);
        }
        state.graph.set(id, {
          ...module,
          key,
          edges: module.imports.flatMap(({ source, ...edge }) => {
            const to = resolved.get(source);
            return to ? [{ ...edge, to: edge.css ? withoutQuery(to) : to }] : [];
          }),
          reexports: module.reexports.flatMap(({ source, ...each }) => {
            const to = resolved.get(source);
            return to ? [{ ...each, to }] : [];
          }),
        });
        state.version++;
      }
      if (module.edits.length === 0 && module.added.length === 0) return;

      // 行がずれないよう、足すものは 1 行目の先頭と、元の行の中だけにする
      let output = code;
      for (const { start, end, text } of module.edits.sort((a, b) => b.start - a.start)) {
        output = output.slice(0, start) + text + output.slice(end);
      }
      return { code: `import * as __styles from ${JSON.stringify(runtime)}; ${module.added.join(" ")} ${output}`, map: null };
    },
    generateBundle: {
      order: "post",
      handler() {
        const state = stateOf(config.root);
        if (state.probing || !entry) return;
        // Worker だけをビルドし直して、CSS の import が前回の `vite build` と違うと、CSS が足りなくなる
        const built = JSON.parse(readTable(config)).imports;
        if (built !== importsOf(state, config.root)) {
          this.error("コンポーネントの CSS の import が、前回の `vite build` から変わっている。先に `vite build` を実行する");
        }
      },
    },
    writeBundle({ dir }, bundle) {
      const state = stateOf(config.root);
      if (state.probing || entry || !dir) return;
      for (const chunk of Object.values(bundle)) {
        if (chunk.type === "chunk" && chunk.code.includes(PLACEHOLDER)) state.waiting.push(join(dir, chunk.fileName));
      }
      fillTables(state);
    },
  };

  /**
   * 対応表の JSON を、JS の文字列で返す。
   * @param {State} state
   */
  function tableText(state) {
    if (state.table) return JSON.stringify(JSON.stringify(state.table));
    // Node.js の形の Worker（`vite build --ssr`）は別のプロセスなので、`vite build` が書いたファイルを読む
    if (entry && !state.probing) return JSON.stringify(JSON.stringify(JSON.parse(readTable(config)).table));
    return JSON.stringify(PLACEHOLDER);
  }
}

/** @param {ResolvedConfig} config */
const tableFile = (config) => join(config.cacheDir, "hono-stack-page-styles.json");

/** @param {ResolvedConfig} config */
function readTable(config) {
  try {
    return readFileSync(tableFile(config), "utf8");
  } catch {
    throw new Error("CSS の対応表が無い。`vite build --ssr` の前に `vite build` を実行する");
  }
}

/**
 * CSS の import が変わったかを比べるための値。
 * @param {State} state
 * @param {string} root
 */
function importsOf(state, root) {
  const { all, own, every } = analysisOf(state);
  const lines = [...state.graph].map(([id, { key }]) => [key, ...all(id).map((css) => fromRoot(root, css)), "", ...own(id).map((css) => fromRoot(root, css))]);
  return digest(JSON.stringify([every.map((css) => fromRoot(root, css)), lines.filter((line) => line.length > 2).sort()]));
}

/**
 * Worker とブラウザ用のビルドの、両方が終わったら書き込む。
 * @param {State} state
 */
function fillTables(state) {
  if (!state.table) return;
  const text = JSON.stringify(JSON.stringify(state.table));
  for (const file of state.waiting.splice(0)) {
    const code = readFileSync(file, "utf8");
    writeFileSync(file, code.replaceAll(new RegExp(`(["'\`])${PLACEHOLDER}\\1`, "g"), () => text));
  }
}

/** @param {ViteDevServer} server @param {State} state @param {string[]} used */
async function usedInDev(server, state, used) {
  const { root } = server.config;
  const analysis = analysisOf(state);
  /** @type {Map<string, string>} */
  const ids = new Map([...state.graph].map(([id, { key }]) => [key, id]));
  const css = new Set(used.includes("*") ? analysis.order : analysis.every);
  for (const each of used) {
    const [kind, name] = [each.slice(0, each.indexOf(":")), each.slice(each.indexOf(":") + 1)];
    if (kind === "screen") for (const file of await cssInBrowser(server, name)) css.add(file);
    const id = ids.get(name);
    if (id && (kind === "all" || kind === "own")) for (const file of analysis[kind](id)) css.add(file);
  }
  // React の画面だけが使う CSS は、サーバーの順番に無い。本番と同じく後ろに並べる
  const order = new Map(analysis.order.map((file, i) => [file, i]));
  return [...css]
    .sort((a, b) => (order.get(a) ?? Infinity) - (order.get(b) ?? Infinity) || 0)
    .map((file) => {
      const path = fromRoot(root, file);
      return { href: path.startsWith("..") ? `/@fs${file}` : `/${path}`, id: file };
    });
}

/**
 * ブラウザの入口から、ブラウザ用のモジュールをたどって CSS を集める。
 * @param {ViteDevServer} server
 * @param {string} entry
 */
async function cssInBrowser(server, entry) {
  const { client } = server.environments;
  /** @type {string[]} */
  const css = [];
  const seen = new Set();
  /** @param {string} url */
  const visit = async (url) => {
    // 依存を事前にまとめたファイルは CSS を含まないので、たどらない
    if (seen.has(url) || url.includes("/node_modules/.vite/")) return;
    seen.add(url);
    if (!isCSSRequest(url)) await client.transformRequest(url);
    const node = await client.moduleGraph.getModuleByUrl(url);
    if (node?.file && isCSSRequest(url)) css.push(node.file);
    else for (const { url } of node?.importedModules ?? []) await visit(url);
  };
  await visit(entry);
  return css;
}

/**
 * 集めた CSS を、ブラウザ用のビルドで書き出し、画面との対応表を作る。
 * @param {{ entry?: string, assets: string[] }} options
 * @returns {Plugin}
 */
function clientStyles({ entry, assets }) {
  /** @type {ResolvedConfig} */
  let config;
  /** @type {Map<string, string>} CSS → まとめたファイルの名前 */
  let names = new Map();
  /** @type {Map<string, string[]>} まとめたファイルの名前 → CSS */
  let groups = new Map();
  return {
    name: "hono-stack-page:client-styles",
    // 静的書き出しがページを描く前に、対応表を作る。@hono/vite-ssg も post なので、先に並べる
    enforce: "post",
    apply: (_, env) => env.command === "build" && !env.isSsrBuild,
    applyToEnvironment: (environment) => environment.name === "client",
    config: () => ({
      environments: {
        client: {
          build: {
            rolldownOptions: {
              output: {
                codeSplitting: {
                  groups: [
                    {
                      test: (/** @type {string} */ id) => names.has(id),
                      name: (/** @type {string} */ id) => names.get(id) ?? null,
                      debugName: "hono-stack-page:styles",
                      priority: Number.MAX_SAFE_INTEGER,
                      minSize: 0,
                      minShareCount: 1,
                    },
                  ],
                },
              },
            },
          },
        },
      },
    }),
    configResolved(resolved) {
      config = resolved;
    },
    // 最初の入口にして、まとめた CSS の中の順番を、ここで import する順にする
    options: ({ input = [], ...options }) => ({
      ...options,
      input: typeof input === "object" && !Array.isArray(input) ? { [COLLECTED]: COLLECTED, ...input } : [COLLECTED, ...[input].flat()],
    }),
    async buildStart() {
      const state = stateOf(config.root);
      state.table = undefined;
      // @cloudflare/vite-plugin は Worker を先にビルドするので、その結果を使う。順番が逆でも、ここで調べるので動く
      if (state.graph.size > 0 && !entry) return;
      states.set(config.root, { graph: new Map(), version: 0, waiting: [] });
      await probe(config, entry);
    },
    resolveId: (source) => (source === COLLECTED ? COLLECTED : undefined),
    load(id) {
      if (id !== COLLECTED) return;
      // CSS Modules は、値を使わないと出力から外れる。この入口は最後に消す。
      // ほかの CSS でも値を使うと、中身のない JS が残って、ブラウザのリクエストが増える
      const files = analysisOf(stateOf(config.root)).order;
      const used = files.flatMap((file, i) => (/\.module\.\w+$/.test(file) ? [`css${i}`] : []));
      const imports = files.map((file, i) => `import ${used.includes(`css${i}`) ? `* as css${i} from ` : ""}${JSON.stringify(file)};`);
      return `${imports.join("\n")}\nconsole.log(${used.join(", ")});`;
    },
    buildEnd(error) {
      if (error) return;
      const analysis = analysisOf(stateOf(config.root));
      /** @param {string} id */
      const cssIn = (id) => {
        const seen = new Set();
        /** @param {string} id */
        const visit = (id) => {
          if (seen.has(id)) return;
          seen.add(id);
          this.getModuleInfo(id)?.importedIds.forEach(visit);
        };
        visit(id);
        return new Set(analysis.order.filter((css) => seen.has(css)));
      };
      const entries = assets.filter((path) => !isCSSRequest(path)).map((path) => join(config.root, path));
      const fixed = new Set(assets.map((path) => basename(path).replace(/\.\w+$/, "")));
      names = new Map();
      groups = new Map();
      for (const { users, css } of group(analysis, new Map(entries.map((id) => [id, cssIn(id)])))) {
        const [user] = users;
        const base = users.size === 1 && user !== "*" ? nameOf(/** @type {string} */ (user)) : "shared";
        // JS のチャンクの CSS と区別するため、-page を付ける。assets に書いたファイルの名前には、ハッシュが付かないので避ける
        let name = `${base}-page`;
        for (let i = 2; groups.has(name) || fixed.has(name); i++) name = `${base}-page-${i}`;
        groups.set(name, css);
        for (const each of css) names.set(each, name);
      }
    },
    renderChunk(_, chunk) {
      const expected = groups.get(chunk.name);
      const actual = chunk.moduleIds.filter((id) => names.has(id));
      if (expected && actual.join() !== expected.join()) {
        this.error(`CSS を import した順にまとめられなかった: ${expected.join(", ")}`);
      }
    },
    generateBundle(_, bundle) {
      const state = stateOf(config.root);
      const { all, own, every } = analysisOf(state);
      const url = (/** @type {string} */ file) => (config.base.startsWith("/") || config.base.includes("://") ? config.base : "/") + file;

      const chunks = Object.values(bundle).filter((file) => file.type === "chunk");
      for (const chunk of chunks) {
        // 集めるための入口と、クラス名の対応表（CSS Modules）だけの JS は、ブラウザでは使わない
        const imported = chunks.some(({ imports, dynamicImports, facadeModuleId }) => facadeModuleId !== COLLECTED && [...imports, ...dynamicImports].includes(chunk.fileName));
        const onlyCss = chunk.moduleIds.length > 0 && chunk.moduleIds.every((id) => names.has(id));
        if (chunk.facadeModuleId === COLLECTED || (onlyCss && !imported)) delete bundle[chunk.fileName];
      }
      const rest = Object.values(bundle).filter((file) => file.type === "chunk");
      const inBrowser = new Set(rest.flatMap((chunk) => [...(chunk.viteMetadata?.importedCss ?? [])]));

      /** @type {Table} */
      const table = { files: [], own: {}, all: {}, every: [], screens: {} };
      /** @type {Map<string, number>} CSS → files の番号 */
      const numbers = new Map();
      /** @type {Map<string, number>} 書き出したファイル → files の番号 */
      const written = new Map();
      for (const [name, css] of groups) {
        const asset = Object.values(bundle).find((file) => file.type === "asset" && file.names.includes(`${name}.css`));
        if (asset?.type !== "asset") {
          // 中身がコメントだけの CSS は、Vite が書き出さない。それ以外で無ければ、気づかないうちに見た目が崩れる
          const lost = css.find((file) => readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").trim());
          if (lost) this.error(`CSS を書き出せなかった: ${lost}`);
          continue;
        }
        const text = String(asset.source);
        const href = url(asset.fileName);
        const embed = shouldEmbed(config, asset.fileName, text);
        const shared = inBrowser.has(asset.fileName);
        if (!written.has(asset.fileName)) {
          written.set(asset.fileName, table.files.length);
          table.files.push(!embed ? { href } : shared ? { href, css: text } : { css: text });
        }
        for (const each of css) numbers.set(each, /** @type {number} */ (written.get(asset.fileName)));
        if (embed && !shared) delete bundle[asset.fileName];
      }
      /** @param {string[]} css */
      const toNumbers = (css) => [...new Set(css.flatMap((each) => numbers.get(each) ?? []))];
      table.every = toNumbers(every);
      for (const [id, { key }] of state.graph) {
        if (all(id).length > 0) table.all[key] = toNumbers(all(id));
        if (own(id).length > 0) table.own[key] = toNumbers(own(id));
      }
      for (const chunk of rest) {
        if (!chunk.isEntry) continue;
        table.screens[url(chunk.fileName)] = staticCss(bundle, chunk.fileName).map((file) => {
          if (!written.has(file)) {
            written.set(file, table.files.length);
            table.files.push({ href: url(file) });
          }
          return /** @type {number} */ (written.get(file));
        });
      }

      state.table = table;
      if (entry) {
        mkdirSync(config.cacheDir, { recursive: true });
        writeFileSync(tableFile(config), JSON.stringify({ imports: importsOf(state, config.root), table }));
      }
    },
    writeBundle() {
      fillTables(stateOf(config.root));
    },
  };
}

/**
 * サーバーのビルドを、書き出さずに 1 回行って、CSS の import を調べる。
 * @param {ResolvedConfig} config
 * @param {string} [entry]
 */
async function probe(config, entry) {
  const state = stateOf(config.root);
  const { inlineConfig } = config;
  const options = /** @type {const} */ ({ ...inlineConfig, root: config.root, mode: config.mode, logLevel: "error" });
  const onlyCheck = { ...inlineConfig.build, write: false, minify: false };
  state.probing = true;
  try {
    if (entry) {
      // honoStackPageProbe は、ssg/plugin.js の workerBuild を動かさないための目印
      await build(/** @type {import("vite").InlineConfig} */ ({ ...options, build: { ...onlyCheck, ssr: entry }, honoStackPageProbe: true }));
      return;
    }
    const builder = await createBuilder({ ...options, build: onlyCheck }, null);
    for (const environment of Object.values(builder.environments)) {
      if (environment.config.consumer === "server" && environment.config.build.rolldownOptions.input) await builder.build(environment);
    }
  } finally {
    state.probing = false;
  }
}

/**
 * Astro の build.inlineStylesheets: "auto" と同じ基準。
 * @param {ResolvedConfig} config
 * @param {string} file
 * @param {string} css
 */
function shouldEmbed(config, file, css) {
  // <style> の中に書けないもの
  if (/<\/style/i.test(css)) return false;
  const { assetsInlineLimit } = config.build;
  const limit = typeof assetsInlineLimit === "function" ? (assetsInlineLimit(file, Buffer.from(css)) ?? 4096) : Number(assetsInlineLimit);
  return typeof limit === "boolean" ? limit : Buffer.byteLength(css) < limit;
}

/**
 * `components/post-list/index.tsx` → `post-list`。
 * @param {string} id
 */
function nameOf(id) {
  const [name] = basename(withoutQuery(id)).split(".");
  return name === "index" ? basename(dirname(id)) : /** @type {string} */ (name);
}

/**
 * 入口と、入口が静的に import する JS の CSS。依存先が先。
 * @param {any} bundle
 * @param {string} entry
 * @returns {string[]}
 */
function staticCss(bundle, entry) {
  const seen = new Set();
  /** @type {Set<string>} */
  const css = new Set();
  /** @param {string} file */
  const visit = (file) => {
    const chunk = bundle[file];
    if (!chunk?.imports || seen.has(file)) return;
    seen.add(file);
    chunk.imports.forEach(visit);
    for (const each of chunk.viteMetadata?.importedCss ?? []) css.add(each);
  };
  visit(entry);
  return [...css];
}
