# @ashunar0/hono-stack-icons

Lucide のアイコンを表示する Hono JSX コンポーネント。

- **機能**: Lucide 公式の `@lucide/icons`（React 以外のフレームワーク向けに、アイコンのデータだけを提供するパッケージ）のデータを `<svg>` として出力する。出力する要素と属性は lucide-react と同じ
- **開発の背景**: lucide-react は React でしか使えない。また、全アイコンのデータを読み込む方法（`@iconify-json/lucide` など）では、Worker やアイランドのバンドルに全アイコンのデータが含まれてしまう。`@lucide/icons` はアイコンごとに export が分かれているので、使用したアイコンのデータだけがバンドルに含まれる
- **対象外**: サイズのバリエーション（`sm`、`md` など）やカラートークンは提供しない。見た目は利用側の CSS か、hisui の `Icon` で指定する

## インストール

`@lucide/icons` は peerDependencies なので、あわせてインストールする。アイコンのデータも `@lucide/icons` から import する。

```sh
pnpm add "github:ashunar0/hono-stack#<タグ>&path:/packages/icons" @lucide/icons
```

## 使い方

```tsx
import { House, Search } from "@lucide/icons";
import { LucideIcon } from "@ashunar0/hono-stack-icons";

<LucideIcon icon={House} class="size-4" />
<LucideIcon icon={Search} size={20} strokeWidth={1.5} aria-label="検索" />
```

サーバー（`hono/jsx`）でもアイランド（`hono/jsx/dom`）でも、同じ HTML を出力する。

| props | デフォルト値 | 説明 |
|---|---|---|
| `icon` | （必須） | `@lucide/icons` のアイコン |
| `size` | `24` | `width` と `height` |
| `color` | `currentColor` | `stroke` |
| `strokeWidth` | `2` | `stroke-width` |
| `absoluteStrokeWidth` | `false` | `true` にすると、`size` を変えても、画面上の線の太さが `strokeWidth` のまま変わらない |
| `class`、`className` | | Lucide のデフォルトのクラス（`lucide lucide-house` など）の後ろに追加する。両方を指定した場合は、どちらも追加する |
| `children` | | `<svg>` の末尾に追加する要素（`<title>` など） |

その他の props（`id`、`style`、`role`、`data-*`、`aria-*` など）は、そのまま `<svg>` の属性になる。

### アクセシビリティ

デフォルトでは装飾用のアイコンとして扱い、`aria-hidden="true"` を付ける。`aria-*`、`role`、`title` のいずれかを指定した場合は付けない（lucide-react と同じ判定）。アイコンだけで意味を伝える場合は、`aria-label` を指定する。

```tsx
<button type="button">
  <LucideIcon icon={Copy} />
  コピー
</button>

<button type="button" aria-label="コピー">
  <LucideIcon icon={Copy} />
</button>
```

### hisui の Icon との併用

hisui の Hono 版の `Icon` は、子要素の `<svg>` に `data-scope="icon"` や `data-size` などを付けてサイズを指定するコンポーネント。`LucideIcon` は受け取った props を `<svg>` に渡すので、そのまま `Icon` でラップできる。

```tsx
import { House } from "@lucide/icons";
import { LucideIcon } from "@ashunar0/hono-stack-icons";
import { Icon } from "@/shared/ui/icon";

<Icon size="sm">
  <LucideIcon icon={House} />
</Icon>
```

### アイコンの型

アイコンを props や設定オブジェクトで受け渡す場合は、`IconData` 型を使う。

```ts
import { Braces, Code2 } from "@lucide/icons";
import type { IconData } from "@ashunar0/hono-stack-icons";

const courses: Record<string, { icon: IconData }> = {
  javascript: { icon: Code2 },
  typescript: { icon: Braces },
};
```

## lucide-react からの移行

アイコン名は `@lucide/icons` でも同じ。`Code2` や `Loader2` などのエイリアスも、同じ名前で export されている。

| lucide-react | hono-stack-icons |
|---|---|
| `import { House } from "lucide-react"` | `import { House } from "@lucide/icons"` と `import { LucideIcon } from "@ashunar0/hono-stack-icons"` |
| `<House />` | `<LucideIcon icon={House} />` |
| `<House className="size-4" />` | `<LucideIcon icon={House} class="size-4" />`（`className` のままでも動作する） |
| `<House size={16} strokeWidth={1.5} />` | `<LucideIcon icon={House} size={16} strokeWidth={1.5} />` |
| `<House aria-label="ホーム" />` | `<LucideIcon icon={House} aria-label="ホーム" />` |
| `type LucideIcon`（アイコンコンポーネントの型） | `type IconData`（アイコンのデータの型） |
| `const Icon = item.icon; <Icon />` | `<LucideIcon icon={item.icon} />` |

lucide-react の `LucideProvider`（サイズなどのデフォルト値を一括で指定するコンポーネント）と `DynamicIcon`（アイコン名を指定して読み込むコンポーネント）には対応していない。

## バンドルサイズ

`@lucide/icons` とこのパッケージ（`sideEffects: false`）は、どちらも tree shaking に対応している。`test/treeshake.test.ts` では、2 つのアイコンを使うコードをブラウザ向けとサーバー向け（Worker と同じく依存関係もバンドルする設定）にビルドし、その 2 つのデータだけがバンドルに含まれることを確認している。

## 開発

```sh
pnpm check   # 型チェック
pnpm test    # テスト（lucide-react との比較、サーバーと hono/jsx/dom の比較、バンドルの確認）
```
