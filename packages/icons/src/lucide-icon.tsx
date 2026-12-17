/** @jsxImportSource hono/jsx */
import { jsx } from "hono/jsx";
import type { Child, JSX, JSXNode } from "hono/jsx";

/** アイコンの図形の 1 要素。`[タグ名, 属性, 子]`。lucide の `LucideIconNode` と同じ形 */
export type IconNode =
	| readonly [tag: string, attributes: Readonly<Record<string, unknown>>]
	| readonly [tag: string, attributes: Readonly<Record<string, unknown>>, children: readonly IconNode[]];

/**
 * 1 つのアイコンのデータ。`@lucide/icons` が export する値（`House` など）をそのまま渡せる。
 * `@lucide/icons` の型は版によって少しずつ違うので、ここでは使う部分だけを書く
 */
export type IconData = {
	name?: string;
	node: readonly IconNode[];
	aliases?: readonly string[];
	size?: number;
	width?: number;
	height?: number;
};

export type LucideIconProps = {
	/** 描くアイコン。`import { House } from "@lucide/icons"` */
	icon: IconData;
	/** 幅と高さ。既定は 24 */
	size?: number | string;
	/** 線の色（`stroke`）。既定は `currentColor` */
	color?: string;
	/** 線の太さ。既定は 2 */
	strokeWidth?: number | string;
	/** `size` を変えても、画面上の線の太さを `strokeWidth` のままにする */
	absoluteStrokeWidth?: boolean;
	class?: string;
	/** lucide-react から移すときのため。`class` と合わせて付ける */
	className?: string;
	/** `<svg>` の中の最後に足す要素（`<title>` など） */
	children?: Child;
} & JSX.HTMLAttributes;

const DEFAULT_SIZE = 24;
const DEFAULT_STROKE_WIDTH = 2;

/**
 * lucide のアイコンのデータを `<svg>` にする。lucide-react の `<House />` と同じ要素と属性を出す。
 *
 * aria の属性、`role`、`title` のどれも無いときは、飾りとみなして `aria-hidden="true"` を付ける。
 * それ以外の props（`id`、`style`、`data-*` など）は、そのまま `<svg>` に付ける
 */
export function LucideIcon({
	icon,
	size = DEFAULT_SIZE,
	color = "currentColor",
	strokeWidth = DEFAULT_STROKE_WIDTH,
	absoluteStrokeWidth = false,
	class: classProp,
	className,
	children,
	...rest
}: LucideIconProps) {
	const viewBoxWidth = icon.size ?? icon.width ?? DEFAULT_SIZE;
	const viewBoxHeight = icon.size ?? icon.height ?? DEFAULT_SIZE;
	const scaled = (Number(strokeWidth) * viewBoxWidth) / Number(size);
	// size が "1rem" のように数でないときは割れないので、strokeWidth のままにする（lucide と同じ）
	const stroke = absoluteStrokeWidth && Number.isFinite(scaled) ? scaled : strokeWidth;

	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width={size}
			height={size}
			viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
			fill="none"
			stroke={color}
			stroke-width={stroke}
			stroke-linecap="round"
			stroke-linejoin="round"
			class={mergeClasses(
				"lucide",
				icon.name && `lucide-${icon.name}`,
				...(icon.aliases ?? []).map((alias) => `lucide-${alias}`),
				classProp,
				className,
			)}
			aria-hidden={hasA11yProp(rest) ? undefined : "true"}
			{...rest}
		>
			{icon.node.map(toElement)}
			{children}
		</svg>
	);
}

function toElement([tag, attributes, children]: IconNode): JSXNode {
	// key は lucide が React のために入れている値で、属性ではない。jsx() は props から key を取り除く
	return jsx(tag, { ...attributes }, ...(children ?? []).map(toElement));
}

/** 空白で区切ったクラスを、重複を除いて順に並べる（lucide の mergeClasses と同じ） */
function mergeClasses(...classes: (string | undefined | false)[]): string {
	const tokens = new Set<string>();
	for (const value of classes) {
		if (!value) continue;
		for (const token of value.split(/\s+/)) if (token) tokens.add(token);
	}
	return [...tokens].join(" ");
}

/** 読み上げ向けの属性が付いているか（lucide の hasA11yProp と同じ判定） */
function hasA11yProp(props: Record<string, unknown>): boolean {
	return Object.entries(props).some(
		([key, value]) =>
			(key.startsWith("aria-") || key === "role" || key === "title") && value != null,
	);
}
