/*
 * config.js の型。手で書いている。
 * 中身の JS の JSDoc と食い違わないことは test/config-types.ts の型チェックで確かめる。
 */
import type { Root as HastRoot } from "hast";
import type { Root as MdastRoot } from "mdast";
import type {
	BuiltinTheme,
	HighlighterCoreOptions,
	LanguageRegistration,
	ShikiTransformer,
	ThemeRegistration,
	ThemeRegistrationRaw,
} from "shiki";
import type { PluggableList } from "unified";

/** 目次に使う見出し。slug は見出しの要素に付けた id。 */
export type MarkdownHeading = { depth: number; slug: string; text: string };

declare module "vfile" {
	interface DataMap {
		/** 見出しの id を付けるプラグインが取り出した見出し。 */
		headings: MarkdownHeading[];
	}
}

type Theme = BuiltinTheme | "css-variables" | ThemeRegistration | ThemeRegistrationRaw;

export type ShikiConfig = {
	langs?: LanguageRegistration[];
	theme?: Theme;
	themes?: Record<string, Theme>;
	langAlias?: HighlighterCoreOptions["langAlias"];
	/**
	 * 長い行の折り返し。true: 折り返す / false・省略: 折り返さず横にスクロールする / null: overflow の style を付けない
	 */
	wrap?: boolean | null;
	/** themes を渡したとき、既定の色に使うテーマの名前。 */
	defaultColor?: "light" | "dark" | string | false;
	/** 出力の hast を書き換える Shiki の transformer。 */
	transformers?: ShikiTransformer[];
	/** 色付けしない言語。math は常に色付けしない。 */
	excludeLangs?: string[];
};

/** remark-smartypants の設定。 */
type SmartypantsOptions = NonNullable<Parameters<typeof import("remark-smartypants").default>[0]>;

export type ContentPluginOptions = {
	/** GitHub の表記（表、取り消し線、URL の自動リンクなど）。既定は有効。 */
	gfm?: boolean;
	/** 引用符やダッシュを組版用の文字に置き換える。既定は有効。 */
	smartypants?: boolean | SmartypantsOptions;
	/** Shiki でコードを色付けする設定。false で色付けしない。既定はテーマ github-dark。 */
	shiki?: ShikiConfig | false;
	/** GFM と smartypants のあとに足す remark プラグイン。 */
	remarkPlugins?: PluggableList;
	/** Shiki のあと、見出しの id の前に足す rehype プラグイン。 */
	rehypePlugins?: PluggableList;
};

export type ContentPlugins = {
	/** remark-parse のあと、remark-rehype の前に使う。 */
	remarkPlugins: PluggableList;
	/** remark-rehype のあとに使う。最後が見出しの id と取り出し。 */
	rehypePlugins: PluggableList;
};

/**
 * remark-rehype の前と後に並べるプラグインの組。.md（createMarkdownProcessor）と MDX（mdxOptions）が使う。
 * mdx は、見出しの中の式（{...}）を中身の文字のまま目次に入れるか（true）、{ を ${ にするか（false、Astro の .md と同じ）。
 */
export function contentPlugins(options: ContentPluginOptions, mode: { mdx: boolean }): ContentPlugins;

/** MDX だけにある設定。 */
export type MdxOnlyOptions = {
	/**
	 * 先頭の YAML の frontmatter（`---`）を `export const meta` にする。既定は無効（`export const meta` を自分で書く）。
	 * YAML は .md の parseFrontmatter と同じ js-yaml で読む。frontmatter の無いファイルの meta は undefined。
	 */
	frontmatter?: boolean;
	/**
	 * 相対パスの画像（`![](media/a.webp)`）を import に変え、Vite の asset にする。既定は無効。
	 * 画像のファイルから読んだ width・height と、loading="lazy"・decoding="async" も付ける。
	 */
	importImages?: boolean;
};

export type MdxContentOptions = ContentPluginOptions & MdxOnlyOptions;

export type MdxOptions = {
	remarkPlugins: PluggableList;
	rehypePlugins: PluggableList;
	remarkRehypeOptions: { allowDangerousHtml: true };
};

/**
 * MDX の compile（@mdx-js/rollup、@mdx-js/mdx）に渡す設定を作る。.md と同じプラグインの組を使う。
 * 見出しの一覧は、MDX のモジュールから `export const headings` として読める。
 *
 *   mdx({ jsxImportSource: "hono/jsx", ...mdxOptions({ shiki: { theme: "github-dark" } }) })
 *   mdx({ jsxImportSource: "hono/jsx", ...mdxOptions({ frontmatter: true, importImages: true }) })
 */
export function mdxOptions(options?: MdxContentOptions): MdxOptions;

/**
 * Shiki の transformer。行末の `// [!code ++]` の行に `diff add`、`// [!code highlight]` の行に
 * `highlighted` の class を付け、印を消す。pre には `has-diff` / `has-highlighted` が付く。
 */
export const lineMarks: ShikiTransformer;

/** title の付いた単独の画像を figure と figcaption にする remark プラグイン。 */
export function remarkFigure(): (tree: MdastRoot) => void;

/** リンクカードに出す中身。image はサムネイル、favicon は favicon の画像の URL。 */
export type LinkPreview = {
	url: string;
	title: string;
	description?: string;
	image?: string;
	host: string;
	favicon: string;
};

export type LinkCardOptions = {
	/** URL だけの段落に出すカードの中身。undefined なら普通のリンクのまま残す。 */
	previewLink: (url: string) => Promise<LinkPreview | undefined>;
	/** 出力する HTML の class 名。省略すると link-card と tweet-embed。 */
	classNames?: LinkCardClassNames;
};

/**
 * card はカードの a の class。中の要素は `${card}__text` のように、これに __ を付けた名前になる。
 * tweet は X の埋め込みを包む div の class。
 */
export type LinkCardClassNames = { card?: string; tweet?: string };

/**
 * URL だけの段落をリンクカード（既定は a.link-card）に、X の投稿の URL を埋め込み（既定は div.tweet-embed）にする remark プラグイン。
 * 見た目の CSS と、X の埋め込みを動かす widgets.js は使う側で読み込む。
 */
export function remarkLinkCard(options: LinkCardOptions): (tree: MdastRoot) => Promise<void>;

/** 表示に使う画像の URL と大きさ。 */
export type ResolvedImage = { src: string; width: number; height: number };

export type LocalImageOptions = {
	/** 相対パスで書かれた画像（例: ./media/a.png）の、表示に使う URL と大きさを返す。 */
	resolveImage: (src: string) => Promise<ResolvedImage>;
};

/** 相対パスの画像の src を resolveImage が返す URL に替え、width・height・loading="lazy" を付ける rehype プラグイン。 */
export function rehypeLocalImage(options: LocalImageOptions): (tree: HastRoot) => Promise<void>;
