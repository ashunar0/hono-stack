import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import * as config from "../src/config.js";
import { LINE_MARK, lineMarks } from "../src/line-marks";

describe("./line-marks", () => {
	test("lineMarks は ./config と同じもの", () => {
		expect(lineMarks).toBe(config.lineMarks);
	});

	test.each([
		["const a = 1; // [!code ++]", "const a = 1;", "++"],
		["<p>x</p> <!-- [!code highlight] -->", "<p>x</p>", "highlight"],
		["a {} /* [!code ++] */  ", "a {}", "++"],
	])("LINE_MARK で %j のマーカーと、手前の空白が見つかる", (line, code, mark) => {
		const found = line.match(LINE_MARK);
		expect(line.slice(0, found?.index)).toBe(code);
		expect(found?.[1]).toBe(mark);
	});

	test.each(["// [!code --]", "// [!code ++] の説明", "[!code ++]"])("%j はマーカーではない", (line) => {
		expect(line).not.toMatch(LINE_MARK);
	});

	test.each([
		["空白だけ", " ".repeat(50_000)],
		["コメントの記号の後", `//${" ".repeat(50_000)}x`],
		["マーカーの後", `// [!code ++]${" ".repeat(50_000)}x`],
	])("空白が長く続く行でも遅くならない（%s）", (_, line) => {
		const start = performance.now();
		expect(line).not.toMatch(LINE_MARK);
		expect(performance.now() - start).toBeLessThan(200);
	});

	test("Shiki などのパッケージを読み込まない", () => {
		const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
		const imports = ["../src/line-marks.js", "../src/shiki/line-marks.js"].flatMap((path) =>
			[...read(path).matchAll(/^(?:import|export) .*from "(.+)"/gm)].map(([, from]) => from),
		);
		expect(imports).toEqual(["./shiki/line-marks.js"]);
	});
});
