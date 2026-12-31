// @ts-check

/**
 * @typedef {object} Edge import の 1 つ。書いた順に並ぶ
 * @property {string} to 解決したあとの id
 * @property {boolean} [css] CSS の import
 * @property {boolean} [dynamic] `import()`
 * @property {boolean} [tagOnly] import した値を、JSX のタグとしてだけ使っている
 * @property {string[]} [names] import した名前。`import * as x` と、名前を書かない import では付かない
 *
 * @typedef {object} Module サーバーのモジュール
 * @property {string} key 描画したコンポーネントを伝えるための名前
 * @property {Edge[]} edges
 * @property {boolean} jsx JSX を書いている
 * @property {boolean} components 名前が大文字で始まるもの（コンポーネント）を export している
 * @property {boolean} html `hono/html` などで、JSX を使わずに HTML を作る
 * @property {boolean} app `new Hono()` でルートを書いている
 * @property {boolean} barrel export し直すだけのファイル
 * @property {Set<string>} exports export している名前
 * @property {{ name: string, to: string, from: string }[]} reexports name が "*" のものは `export *`
 *
 * @typedef {Map<string, Module>} Graph
 */

/**
 * import をたどって、コンポーネントごとに必要な CSS を決める。
 *
 * - all: ファイルの import をすべてたどった CSS。export したコンポーネントを描いたら読み込む
 * - own: ファイルに書いた JSX が使う CSS。JSX のタグにしか使わない import（ほかのコンポーネント）は、それを描いた
 *   ときに読み込むので含めない。1 つのファイルに複数のルートを書いても、ルートごとに分かれる。
 *   import した別のルートのファイルも、そのファイルの JSX を描いたときに読み込むので含めない
 * - every: どの画面で使うか決められない CSS。全ページで読み込む
 * @param {Graph} graph
 */
export function analyze(graph) {
  const order = cssOrder(graph);
  const reach = reachesCss(graph);

  /** @param {string} start @param {boolean} [ownOnly] */
  const collect = (start, ownOnly) => {
    /** @type {Set<string>} */
    const css = new Set();
    const seen = new Set();
    /** @param {string} id */
    const visit = (id) => {
      if (seen.has(id) || !reach.has(id)) return;
      seen.add(id);
      if (ownOnly && id !== start && graph.get(id)?.app) return;
      for (const edge of graph.get(id)?.edges ?? []) {
        if (edge.dynamic || (ownOnly && edge.tagOnly)) continue;
        if (edge.css) css.add(edge.to);
        else targets(graph, edge).forEach(visit);
      }
    };
    visit(start);
    return sorted(css);
  };
  /** @param {Iterable<string>} css */
  const sorted = (css) => [...css].sort((a, b) => /** @type {number} */ (order.get(a)) - /** @type {number} */ (order.get(b)));
  const all = memo((id) => collect(id));
  const own = memo((id) => collect(id, true));

  // 入口から、コンポーネントに着くまでたどる。着いたコンポーネントが画面やレイアウトになる
  /** @type {Set<string>} */
  const every = new Set();
  /** @type {Set<string>} */
  const screens = new Set();
  /** @type {Set<string>} */
  const routes = new Set();
  /** @param {string} id */
  const visit = (id) => {
    const module = graph.get(id);
    if (!module || routes.has(id)) return;
    if (module.components) return void screens.add(id);
    routes.add(id);
    if (!module.jsx) for (const { css, to } of module.edges) if (css) every.add(to);
    if (module.html) for (const css of own(id)) every.add(css);
    for (const edge of module.edges) {
      if (edge.css) continue;
      for (const to of targets(graph, edge)) edge.tagOnly ? screens.add(to) : visit(to);
    }
  };
  entries(graph).forEach(visit);

  return { order: [...order.keys()], all, own, every: sorted(every), screens: [...screens], routes: [...routes] };
}

/**
 * 1 つのファイルにまとめる CSS を決める。使う画面の組み合わせが同じ CSS をまとめるので、画面で使わない CSS は入らない。
 * まとめると CSS の順番が import した順と変わる場合は、ファイルを分ける。
 * @param {ReturnType<typeof analyze>} analysis
 * @param {Map<string, Set<string>>} clientEntries ブラウザの入口（React の画面）と、入口が読む CSS
 */
export function group({ order, all, own, every, screens, routes }, clientEntries = new Map()) {
  /** @type {Map<string, Set<string>>} */
  const users = new Map(order.map((css) => [css, new Set()]));
  /** @param {string} user @param {Iterable<string>} css */
  const use = (user, css) => {
    for (const each of css) users.get(each)?.add(user);
  };
  for (const id of screens) use(id, all(id));
  for (const id of routes) use(id, own(id));
  for (const [id, css] of clientEntries) use(id, css);
  // 全ページで読む CSS は、ほかに誰が使っていても同じ 1 つにまとめられる
  for (const css of every) users.set(css, new Set(["*"]));

  /** @type {{ users: Set<string>, css: string[] }[]} */
  const groups = [];
  for (const css of order) {
    const mine = /** @type {Set<string>} */ (users.get(css));
    const same = groups.findLastIndex((each) => each.users.size === mine.size && [...mine].every((user) => each.users.has(user)));
    // 間にあるファイルを同じ画面が読むなら、まとめると順番が入れ替わる
    const passes = groups.slice(same + 1).some((each) => overlaps(each.users, mine));
    if (same >= 0 && !passes) /** @type {typeof groups[number]} */ (groups[same]).css.push(css);
    else groups.push({ users: mine, css: [css] });
  }
  return groups;
}

/** @param {Set<string>} a @param {Set<string>} b */
const overlaps = (a, b) => a.has("*") || b.has("*") || [...a].some((user) => b.has(user));

/** @param {(id: string) => string[]} compute */
function memo(compute) {
  /** @type {Map<string, string[]>} */
  const cache = new Map();
  return (/** @type {string} */ id) => {
    if (!cache.has(id)) cache.set(id, compute(id));
    return /** @type {string[]} */ (cache.get(id));
  };
}

/**
 * ほかのモジュールから import されていないもの。
 * @param {Graph} graph
 */
function entries(graph) {
  const imported = new Set([...graph.values()].flatMap(({ edges }) => edges.map(({ to }) => to)));
  return [...graph.keys()].filter((id) => !imported.has(id));
}

/**
 * CSS の順番。モジュールを評価する順（import した順で、依存先が先）と同じ。
 * @param {Graph} graph
 */
function cssOrder(graph) {
  /** @type {Map<string, number>} */
  const order = new Map();
  const seen = new Set();
  /** @type {string[]} */
  const later = [];
  /** @param {string} id */
  const visit = (id) => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const { to, css, dynamic } of graph.get(id)?.edges ?? []) {
      if (dynamic) later.push(to);
      else if (!css) visit(to);
      else if (!order.has(to)) order.set(to, order.size);
    }
  };
  entries(graph).forEach(visit);
  for (const id of later) visit(id);
  // 循環していて、入口からたどれないもの
  for (const id of graph.keys()) visit(id);
  return order;
}

/**
 * CSS にたどり着くモジュールだけを残し、たどる範囲を減らす。
 * @param {Graph} graph
 */
function reachesCss(graph) {
  /** @type {Map<string, string[]>} */
  const importers = new Map();
  /** @type {Set<string>} */
  const reach = new Set();
  for (const [id, { edges }] of graph) {
    for (const { to, css } of edges) {
      if (css) reach.add(id);
      else importers.get(to)?.push(id) ?? importers.set(to, [id]);
    }
  }
  // Set は、for of の途中で足したものも回る
  for (const id of reach) for (const importer of importers.get(id) ?? []) reach.add(importer);
  return reach;
}

/**
 * import の先。`import { Button } from "./ui"` の ./ui が export し直すだけのファイルなら、Button を書いたファイルを返す。
 * @param {Graph} graph
 * @param {Edge} edge
 * @returns {string[]}
 */
function targets(graph, { to, names }) {
  return names ? names.flatMap((name) => find(graph, to, name, new Set()) ?? [to]) : [to];
}

/** @param {Graph} graph @param {string} id @param {string} name @param {Set<string>} seen @returns {string[] | undefined} */
function find(graph, id, name, seen) {
  const module = graph.get(id);
  if (!module?.barrel || seen.has(id)) return module?.exports.has(name) ? [id] : undefined;
  seen.add(id);
  for (const each of module.reexports) {
    if (each.name === name) return each.from === "*" ? [each.to] : (find(graph, each.to, each.from, seen) ?? [each.to]);
  }
  for (const each of module.reexports) {
    const found = each.name === "*" ? find(graph, each.to, name, seen) : undefined;
    if (found) return found;
  }
}
