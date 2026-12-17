/*
 * 元: @astrojs/internal-helpers 0.10.2 の dist/frontmatter.js
 * MIT License, Copyright (c) 2021 Fred K. Schott。全文は packages/content/LICENSE-astro
 *
 * 変えたところ:
 * - parseFrontmatter だけを写した。extractFrontmatter と isFrontmatterValid は外に出さない
 */
import yaml from "js-yaml";
import * as toml from "smol-toml";

export type ParseFrontmatterOptions = {
	/**
	 * 返す content に frontmatter をどう残すか。
	 * - preserve: そのまま残す
	 * - remove: 取り除く（既定）
	 * - empty-with-spaces: 空白に置き換える（行・列・位置がずれない）
	 * - empty-with-lines: 改行だけを残す（行・列がずれない）
	 */
	frontmatter: "preserve" | "remove" | "empty-with-spaces" | "empty-with-lines";
};

export type ParseFrontmatterResult = {
	frontmatter: Record<string, unknown>;
	rawFrontmatter: string;
	content: string;
};

const frontmatterRE = /(?:^\uFEFF?|^\s*\n)(?:---|\+\+\+)([\s\S]*?\n)(?:---|\+\+\+)/;
const frontmatterTypeRE = /(?:^\uFEFF?|^\s*\n)(---|\+\+\+)/;

function extractFrontmatter(code: string): string | undefined {
	return frontmatterRE.exec(code)?.[1];
}

function getFrontmatterParser(code: string): [string, (raw: string) => unknown] {
	return frontmatterTypeRE.exec(code)?.[1] === "+++" ? ["+++", toml.parse] : ["---", yaml.load];
}

/**
 * 先頭の frontmatter（`---` で囲めば YAML、`+++` で囲めば TOML）を読み、本文と分ける。
 * frontmatter が無ければ空のオブジェクトを返す。書式が壊れていれば投げる。
 */
export function parseFrontmatter(
	code: string,
	options?: ParseFrontmatterOptions,
): ParseFrontmatterResult {
	const rawFrontmatter = extractFrontmatter(code);
	if (rawFrontmatter == null) {
		return { frontmatter: {}, rawFrontmatter: "", content: code };
	}

	const [delims, parser] = getFrontmatterParser(code);
	const parsed = parser(rawFrontmatter);
	const frontmatter = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};

	const block = `${delims}${rawFrontmatter}${delims}`;
	let content: string;
	switch (options?.frontmatter ?? "remove") {
		case "preserve":
			content = code;
			break;
		case "remove":
			content = code.replace(block, "");
			break;
		case "empty-with-spaces":
			content = code.replace(block, `   ${rawFrontmatter.replace(/[^\r\n]/g, " ")}   `);
			break;
		case "empty-with-lines":
			content = code.replace(block, rawFrontmatter.replace(/[^\r\n]/g, ""));
			break;
	}

	return { frontmatter, rawFrontmatter, content };
}
