# @ashunar0/hono-stack-icons

lucide のアイコンを Hono JSX で描く部品。

- **何をするか**: lucide 公式の `@lucide/icons`（React 以外のフレームワーク向けに、アイコンのデータだけを配るパッケージ）のデータを `<svg>` にする。出す要素と属性は lucide-react と同じ
- **なぜあるか**: lucide-react は React でしか使えない。全アイコンのデータを読む方法（`@iconify-json/lucide` など）は、Worker や島のバンドルにすべてのデータが入る。`@lucide/icons` はアイコンごとに別の export なので、使ったアイコンのデータだけがバンドルに入る
- **何をしないか**: 大きさの段階（`sm`、`md` など）や色のトークンは持たない。見た目は使う側の CSS か、hisui の `Icon` で決める

## インストール

`@lucide/icons` は peerDependencies。アイコンのデータは使う側が入れた `@lucide/icons` から import する。

```sh
pnpm add github:ashunar0/hono-stack#<タグ>&path:/packages/icons @lucide/icons
```

## 使い方

```tsx
import { House, Search } from "@lucide/icons";
import { LucideIcon } from "@ashunar0/hono-stack-icons";

<LucideIcon icon={House} class="size-4" />
<LucideIcon icon={Search} size={20} strokeWidth={1.5} aria-label="検索" />
```

サーバーの描画（`hono/jsx`）でも島（`hono/jsx/dom`）でも、同じ HTML になる。

| props | 既定 | 内容 |
|---|---|---|
| `icon` | （必須） | `@lucide/icons` のアイコン |
| `size` | `24` | `width` と `height` |
| `color` | `currentColor` | `stroke` |
| `strokeWidth` | `2` | `stroke-width` |
| `absoluteStrokeWidth` | `false` | `size` を変えても、画面上の線の太さを `strokeWidth` のままにする |
| `class`、`className` | | lucide の既定のクラス（`lucide lucide-house` など）のあとに付ける。両方渡すと両方付ける |
| `children` | | `<svg>` の中の最後に足す（`<title>` など） |

ほかの props（`id`、`style`、`role`、`data-*`、`aria-*` など）は、そのまま `<svg>` に付ける。

### 読み上げ

既定では飾りとみなし、`aria-hidden="true"` を付ける。`aria-*`、`role`、`title` のどれかを渡すと付けない（lucide-react と同じ判定）。意味のあるアイコンには `aria-label` を渡す。

```tsx
<button type="button">
  <LucideIcon icon={Copy} />
  コピー
</button>

<button type="button" aria-label="コピー">
  <LucideIcon icon={Copy} />
</button>
```

### hisui の Icon で包む

hisui の Hono 版の `Icon` は、子の `<svg>` に `data-scope="icon"`、`data-size` などを付けて大きさを決める部品。`LucideIcon` は受け取った props を `<svg>` に付けるので、そのまま包める。

```tsx
import { House } from "@lucide/icons";
import { LucideIcon } from "@ashunar0/hono-stack-icons";
import { Icon } from "@/shared/ui/icon";

<Icon size="sm">
  <LucideIcon icon={House} />
</Icon>
```

### アイコンを値として持つ

アイコンを props や設定に入れるときは、型に `IconData` を使う。

```ts
import { Braces, Code2 } from "@lucide/icons";
import type { IconData } from "@ashunar0/hono-stack-icons";

const courses: Record<string, { icon: IconData }> = {
  javascript: { icon: Code2 },
  typescript: { icon: Braces },
};
```

## lucide-react からの置き換え

アイコンの名前は `@lucide/icons` でも同じ（`Code2`、`Loader2` などの別名も同じ名前で export されている）。

| lucide-react | このパッケージ |
|---|---|
| `import { House } from "lucide-react"` | `import { House } from "@lucide/icons"` と `import { LucideIcon } from "@ashunar0/hono-stack-icons"` |
| `<House />` | `<LucideIcon icon={House} />` |
| `<House className="size-4" />` | `<LucideIcon icon={House} class="size-4" />`（`className` のままでも動く） |
| `<House size={16} strokeWidth={1.5} />` | `<LucideIcon icon={House} size={16} strokeWidth={1.5} />` |
| `<House aria-label="ホーム" />` | `<LucideIcon icon={House} aria-label="ホーム" />` |
| `type LucideIcon`（アイコンの部品の型） | `type IconData`（アイコンのデータの型） |
| `const Icon = item.icon; <Icon />` | `<LucideIcon icon={item.icon} />` |

lucide-react の `LucideProvider`（既定の大きさなどを上から渡す仕組み）と `DynamicIcon`（名前で読み込む部品）は無い。

## バンドルの大きさ

`@lucide/icons` と、このパッケージ（`sideEffects: false`）は、どちらも使わない export をビルドで取り除ける。`test/treeshake.test.ts` で、2 つのアイコンを使う入口をブラウザ向けとサーバー向け（依存もまとめる Worker の形）にビルドし、その 2 つのデータだけが入ることを確かめている。

## 開発

```sh
pnpm check   # 型チェック
pnpm test    # テスト（lucide-react との比較、サーバーと hono/jsx/dom の比較、バンドルの確認）
```
