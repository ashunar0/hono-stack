import * as icons from "@lucide/icons";
import { House, Search } from "@lucide/icons";
import { build, type Rolldown } from "vite";
import { describe, expect, test } from "vitest";

const entry = new URL("./treeshake/entry.tsx", import.meta.url).pathname;

/** 入口をビルドして、出てきた JS をつないだ文字列を返す */
async function bundle(ssr: boolean): Promise<string> {
	const result = await build({
		configFile: false,
		logLevel: "silent",
		ssr: ssr ? { noExternal: true } : undefined,
		build: {
			write: false,
			ssr: ssr ? entry : undefined,
			minify: false,
			rollupOptions: ssr ? undefined : { input: entry, preserveEntrySignatures: "exports-only" },
		},
	});
	const outputs = (Array.isArray(result) ? result : [result]) as Rolldown.RolldownOutput[];
	return outputs
		.flatMap((output) => output.output)
		.map((chunk) => (chunk.type === "chunk" ? chunk.code : ""))
		.join("\n");
}

/** バンドルに入っているアイコンの名前。各アイコンのデータにある `name: "..."` で数える */
function iconsIn(code: string): string[] {
	const names = new Set(Object.values(icons).map((icon) => (icon as { name: string }).name));
	const found = [...code.matchAll(/name: "([a-z0-9-]+)"/g)].map((match) => match[1]!);
	return [...new Set(found.filter((name) => names.has(name)))].sort();
}

describe.each([
	["ブラウザ向け（島）", false],
	["サーバー向け（Worker、依存もまとめる）", true],
])("%s", (_, ssr) => {
	test("使った House と Search のデータだけが入る", async () => {
		const code = await bundle(ssr);
		expect(iconsIn(code)).toEqual([House.name, Search.name].sort());
		for (const [, attributes] of House.node) expect(code).toContain(attributes.d);
		// 使っていないアイコンの図形は入らない
		expect(code).not.toContain(icons.Bot.node[0]![1].d);
		console.log(`${ssr ? "server" : "browser"} bundle: ${(code.length / 1024).toFixed(1)} KiB (not minified)`);
	}, 60_000);
});
