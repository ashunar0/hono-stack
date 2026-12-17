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
import { createCssVariablesTheme, createHighlighter, isSpecialLang } from "shiki";
import { createOnigurumaEngine } from "shiki/engine/oniguruma";

/** @import { Root } from "hast" */
/** @import { BuiltinTheme, HighlighterCoreOptions, LanguageRegistration, ShikiTransformer, ThemeRegistration, ThemeRegistrationRaw } from "shiki" */

/** @typedef {BuiltinTheme | "css-variables"} ThemePresets */
/** @typedef {ThemePresets | ThemeRegistration | ThemeRegistrationRaw} Theme */

/**
 * @typedef {object} CreateShikiHighlighterOptions
 * @property {LanguageRegistration[]} [langs]
 * @property {Theme} [theme]
 * @property {Record<string, Theme>} [themes]
 * @property {HighlighterCoreOptions["langAlias"]} [langAlias]
 */

/**
 * @typedef {object} ShikiHighlightOptions
 * @property {boolean} [inline] pre で包まず、code の要素だけを返す。
 * @property {boolean | null} [wrap]
 *   長い行の折り返し。true: 折り返す / false・省略: 折り返さず横にスクロールする / null: overflow の style を付けない
 * @property {"light" | "dark" | string | false} [defaultColor] themes を渡したとき、既定の色に使うテーマの名前。
 * @property {ShikiTransformer[]} [transformers] 出力の hast を書き換える Shiki の transformer。
 * @property {Record<string, string>} [attributes] pre に足す属性。
 * @property {string} [meta] コードフェンスの言語名のあとに書いた文字列。transformer が this.options.meta.__raw で読む。
 */

/**
 * @typedef {object} ShikiHighlighter
 * @property {(code: string, lang?: string, options?: ShikiHighlightOptions) => Promise<Root>} codeToHast
 */

/** @type {ReturnType<typeof createCssVariablesTheme> | undefined} */
let _cssVariablesTheme;
const cssVariablesTheme = () =>
	(_cssVariablesTheme ??= createCssVariablesTheme({ variablePrefix: "--astro-code-" }));

/**
 * 同じテーマと別名の組なら、Shiki の読み込みを 1 回で済ませる。
 * @type {Map<string, ReturnType<typeof createShikiHighlighterInternal>>}
 */
const cachedHighlighters = new Map();

/**
 * @param {CreateShikiHighlighterOptions} [options]
 * @returns {Promise<ShikiHighlighter>}
 */
export function createShikiHighlighter(options) {
	const key = getCacheKey(options);
	let highlighterPromise = cachedHighlighters.get(key);
	if (!highlighterPromise) {
		highlighterPromise = createShikiHighlighterInternal(options);
		cachedHighlighters.set(key, highlighterPromise);
	}
	return ensureLanguagesLoaded(highlighterPromise, options?.langs);
}

/** @param {CreateShikiHighlighterOptions | undefined} options */
function getCacheKey(options) {
	/** @type {unknown[]} */
	const keyCache = [];
	const { theme, themes, langAlias } = options ?? {};
	if (theme) keyCache.push(theme);
	if (themes) keyCache.push(Object.entries(themes).sort());
	if (langAlias) keyCache.push(Object.entries(langAlias).sort());
	return keyCache.length > 0 ? JSON.stringify(keyCache) : "";
}

/** @typedef {Awaited<ReturnType<typeof createShikiHighlighterInternal>>} InternalHighlighter */

/**
 * @param {Promise<InternalHighlighter>} promise
 * @param {LanguageRegistration[] | undefined} langs
 */
async function ensureLanguagesLoaded(promise, langs) {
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

/** @type {ReturnType<typeof createOnigurumaEngine> | undefined} */
let shikiEngine;

/** @param {CreateShikiHighlighterOptions} [options] */
async function createShikiHighlighterInternal({
	langs = [],
	theme = "github-dark",
	themes = {},
	langAlias = {},
} = {}) {
	const resolvedTheme = theme === "css-variables" ? cssVariablesTheme() : theme;
	shikiEngine ??= createOnigurumaEngine(import("shiki/wasm"));

	const highlighter = await createHighlighter({
		langs: ["plaintext", ...langs],
		langAlias,
		themes: Object.values(themes).length ? Object.values(themes) : [resolvedTheme],
		engine: await shikiEngine,
	});

	/**
	 * @param {string} code
	 * @param {string} [lang]
	 * @param {ShikiHighlightOptions} [options]
	 * @returns {Promise<Root>}
	 */
	async function codeToHast(code, lang = "plaintext", options = {}) {
		const resolvedLang = langAlias[lang] ?? lang;
		const loadedLanguages = highlighter.getLoadedLanguages();
		if (!isSpecialLang(lang) && !loadedLanguages.includes(resolvedLang)) {
			try {
				await highlighter.loadLanguage(/** @type {any} */ (resolvedLang));
			} catch {
				const langStr =
					lang === resolvedLang ? `"${lang}"` : `"${lang}" (aliased to "${resolvedLang}")`;
				console.warn(`[Shiki] The language ${langStr} doesn't exist, falling back to "plaintext".`);
				lang = "plaintext";
			}
		}

		code = code.replace(/(?:\r\n|\r|\n)$/, "");
		const themeOptions = Object.values(themes).length ? { themes } : { theme: resolvedTheme };
		const inline = options.inline ?? false;

		return highlighter.codeToHast(code, {
			.../** @type {{ theme: ThemeRegistration }} */ (themeOptions),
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
						if (inline) return /** @type {typeof node} */ (node.children[0]);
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

/**
 * @param {unknown} value
 * @returns {string | undefined}
 */
function normalizePropAsString(value) {
	return Array.isArray(value) ? value.join(" ") : /** @type {string | undefined} */ (value);
}
