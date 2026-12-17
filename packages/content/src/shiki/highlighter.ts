/*
 * 元: @astrojs/internal-helpers 0.10.2 の dist/shiki.js と dist/shiki-engine-default.js
 * MIT License, Copyright (c) 2021 Fred K. Schott。全文は packages/content/LICENSE-astro
 *
 * 変えたところ:
 * - 正規表現のエンジンの読み込みを、Cloudflare Workers（workerd）用と分ける仕組みを捨てた。
 *   色付けはビルドのとき（Node）にだけ走るため
 * - codeToHtml と、キャッシュを消す関数（clearShikiHighlighterCache）を捨てた。外から使うのは codeToHast だけ
 * - 出力の pre の class は Astro と同じ astro-code のまま。Astro 版と同じ HTML を出すため
 */
import type { Root } from "hast";
import {
	type BuiltinTheme,
	createCssVariablesTheme,
	createHighlighter,
	type HighlighterCoreOptions,
	isSpecialLang,
	type LanguageRegistration,
	type ShikiTransformer,
	type ThemeRegistration,
	type ThemeRegistrationRaw,
} from "shiki";
import { createOnigurumaEngine } from "shiki/engine/oniguruma";

export type ThemePresets = BuiltinTheme | "css-variables";
type Theme = ThemePresets | ThemeRegistration | ThemeRegistrationRaw;

export type CreateShikiHighlighterOptions = {
	langs?: LanguageRegistration[];
	theme?: Theme;
	themes?: Record<string, Theme>;
	langAlias?: HighlighterCoreOptions["langAlias"];
};

export type ShikiHighlightOptions = {
	/** pre で包まず、code の要素だけを返す。 */
	inline?: boolean;
	/**
	 * 長い行の折り返し。
	 * - true: 折り返す
	 * - false / 省略: 折り返さず横にスクロールする
	 * - null: overflow の style を付けない
	 */
	wrap?: boolean | null;
	/** themes を渡したとき、既定の色に使うテーマの名前。 */
	defaultColor?: "light" | "dark" | string | false;
	/** 出力の hast を書き換える Shiki の transformer。 */
	transformers?: ShikiTransformer[];
	/** pre に足す属性。 */
	attributes?: Record<string, string>;
	/** コードフェンスの言語名のあとに書いた文字列。transformer が this.options.meta.__raw で読む。 */
	meta?: string;
};

export type ShikiHighlighter = {
	codeToHast(code: string, lang?: string, options?: ShikiHighlightOptions): Promise<Root>;
};

let _cssVariablesTheme: ReturnType<typeof createCssVariablesTheme> | undefined;
const cssVariablesTheme = () =>
	(_cssVariablesTheme ??= createCssVariablesTheme({ variablePrefix: "--astro-code-" }));

/** 同じテーマと別名の組なら、Shiki の読み込みを 1 回で済ませる。 */
const cachedHighlighters = new Map<string, ReturnType<typeof createShikiHighlighterInternal>>();

export function createShikiHighlighter(
	options?: CreateShikiHighlighterOptions,
): Promise<ShikiHighlighter> {
	const key = getCacheKey(options);
	let highlighterPromise = cachedHighlighters.get(key);
	if (!highlighterPromise) {
		highlighterPromise = createShikiHighlighterInternal(options);
		cachedHighlighters.set(key, highlighterPromise);
	}
	return ensureLanguagesLoaded(highlighterPromise, options?.langs);
}

function getCacheKey(options: CreateShikiHighlighterOptions | undefined): string {
	const keyCache: unknown[] = [];
	const { theme, themes, langAlias } = options ?? {};
	if (theme) keyCache.push(theme);
	if (themes) keyCache.push(Object.entries(themes).sort());
	if (langAlias) keyCache.push(Object.entries(langAlias).sort());
	return keyCache.length > 0 ? JSON.stringify(keyCache) : "";
}

type InternalHighlighter = Awaited<ReturnType<typeof createShikiHighlighterInternal>>;

async function ensureLanguagesLoaded(
	promise: Promise<InternalHighlighter>,
	langs: LanguageRegistration[] | undefined,
): Promise<InternalHighlighter> {
	const highlighter = await promise;
	if (!langs) return highlighter;

	const loadedLanguages = highlighter.getLoadedLanguages();
	for (const lang of langs) {
		if (typeof lang === "string" && (isSpecialLang(lang) || loadedLanguages.includes(lang))) {
			continue;
		}
		await highlighter.loadLanguage(lang);
	}
	return highlighter;
}

let shikiEngine: ReturnType<typeof createOnigurumaEngine> | undefined;

async function createShikiHighlighterInternal({
	langs = [],
	theme = "github-dark",
	themes = {},
	langAlias = {},
}: CreateShikiHighlighterOptions = {}) {
	const resolvedTheme = theme === "css-variables" ? cssVariablesTheme() : theme;
	shikiEngine ??= createOnigurumaEngine(import("shiki/wasm"));

	const highlighter = await createHighlighter({
		langs: ["plaintext", ...langs],
		langAlias,
		themes: Object.values(themes).length ? Object.values(themes) : [resolvedTheme],
		engine: await shikiEngine,
	});

	async function codeToHast(
		code: string,
		lang = "plaintext",
		options: ShikiHighlightOptions = {},
	): Promise<Root> {
		const resolvedLang = langAlias[lang] ?? lang;
		const loadedLanguages = highlighter.getLoadedLanguages();
		if (!isSpecialLang(lang) && !loadedLanguages.includes(resolvedLang)) {
			try {
				await highlighter.loadLanguage(resolvedLang as Parameters<typeof highlighter.loadLanguage>[0]);
			} catch {
				const langStr =
					lang === resolvedLang ? `"${lang}"` : `"${lang}" (aliased to "${resolvedLang}")`;
				console.warn(`[Shiki] The language ${langStr} doesn't exist, falling back to "plaintext".`);
				lang = "plaintext";
			}
		}

		code = code.replace(/(?:\r\n|\r|\n)$/, "");
		const themeOptions = Object.values(themes).length
			? { themes }
			: { theme: resolvedTheme };
		const inline = options.inline ?? false;

		return highlighter.codeToHast(code, {
			...(themeOptions as { theme: ThemeRegistration }),
			defaultColor: options.defaultColor,
			lang,
			meta: options.meta ? { __raw: options.meta } : undefined,
			transformers: [
				{
					pre(node) {
						if (inline) node.tagName = "code";

						const {
							class: attributesClass,
							style: attributesStyle,
							...rest
						} = options.attributes ?? {};
						Object.assign(node.properties, rest);

						const classValue =
							(normalizePropAsString(node.properties.class) ?? "") +
							(attributesClass ? ` ${attributesClass}` : "");
						const styleValue =
							(normalizePropAsString(node.properties.style) ?? "") +
							(attributesStyle ? `; ${attributesStyle}` : "");

						node.properties.class = classValue.replace(/shiki/g, "astro-code");
						node.properties.dataLanguage = lang;

						if (options.wrap === false || options.wrap === undefined) {
							node.properties.style = styleValue + "; overflow-x: auto;";
						} else if (options.wrap === true) {
							node.properties.style =
								styleValue + "; overflow-x: auto; white-space: pre-wrap; word-wrap: break-word;";
						}
					},
					line(node) {
						// diff の行頭の + / - は選べないようにして、コピーに混ざらないようにする
						if (resolvedLang !== "diff") return;

						const innerSpanNode = node.children[0];
						const innerSpanTextNode =
							innerSpanNode?.type === "element" && innerSpanNode.children?.[0];
						if (innerSpanTextNode && innerSpanTextNode.type === "text") {
							const start = innerSpanTextNode.value[0];
							if (start === "+" || start === "-") {
								innerSpanTextNode.value = innerSpanTextNode.value.slice(1);
								innerSpanNode.children.unshift({
									type: "element",
									tagName: "span",
									properties: { style: "user-select: none;" },
									children: [{ type: "text", value: start }],
								});
							}
						}
					},
					code(node) {
						if (inline) return node.children[0] as typeof node;
					},
				},
				...(options.transformers ?? []),
			],
		});
	}

	return {
		codeToHast,
		loadLanguage: highlighter.loadLanguage.bind(highlighter),
		getLoadedLanguages: highlighter.getLoadedLanguages.bind(highlighter),
	};
}

function normalizePropAsString(value: unknown): string | undefined {
	return Array.isArray(value) ? value.join(" ") : (value as string | undefined);
}
