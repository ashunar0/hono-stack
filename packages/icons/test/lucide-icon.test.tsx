/** @jsxImportSource hono/jsx */
// @vitest-environment happy-dom
import { Bot, ChevronRight, CircleCheck, House, Search } from "@lucide/icons";
import { cloneElement, type Child } from "hono/jsx";
import { render } from "hono/jsx/dom";
import { ChevronRight as ReactChevronRight, Bot as ReactBot, CircleCheck as ReactCircleCheck, House as ReactHouse, Search as ReactSearch } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { LucideIcon, type IconData } from "../src";

/** 要素の木を、タグ名と（順に依らない）属性の組にする */
type Shape = { tag: string; attributes: Record<string, string>; children: Shape[] };

function shapeOf(element: Element): Shape {
	const attributes = Object.fromEntries(
		[...element.attributes].map((attribute) => [attribute.name, attribute.value]).sort(([a], [b]) => a!.localeCompare(b!)),
	);
	return { tag: element.tagName.toLowerCase(), attributes, children: [...element.children].map(shapeOf) };
}

function shapeOfHtml(html: string): Shape {
	const container = document.createElement("div");
	container.innerHTML = html;
	expect(container.children).toHaveLength(1);
	return shapeOf(container.children[0]!);
}

/** サーバーの描画（hono/jsx） */
function renderServer(node: Child): Shape {
	return shapeOfHtml(String(node));
}

/** ブラウザの描画（hono/jsx/dom。島と同じ） */
function renderDom(node: Child): Shape {
	const container = document.createElement("div");
	render(node as never, container);
	expect(container.children).toHaveLength(1);
	return shapeOf(container.children[0]!);
}

function renderReact(component: Parameters<typeof createElement>[0], props: Record<string, unknown> = {}): Shape {
	return shapeOfHtml(renderToStaticMarkup(createElement(component, props)));
}

const pairs = [
	["House", House, ReactHouse],
	["Search", Search, ReactSearch],
	["ChevronRight", ChevronRight, ReactChevronRight],
	["CircleCheck", CircleCheck, ReactCircleCheck],
	["Bot", Bot, ReactBot],
] as const;

describe("lucide-react と同じ要素と属性になる", () => {
	test.each(pairs)("%s（props なし）", (_, icon, reactIcon) => {
		expect(renderServer(<LucideIcon icon={icon} />)).toEqual(renderReact(reactIcon));
	});

	test.each(pairs)("%s（size、strokeWidth、color、class）", (_, icon, reactIcon) => {
		expect(renderServer(<LucideIcon icon={icon} size={16} strokeWidth={1.5} color="red" class="size-4 shrink-0" />)).toEqual(
			renderReact(reactIcon, { size: 16, strokeWidth: 1.5, color: "red", className: "size-4 shrink-0" }),
		);
	});

	test("absoluteStrokeWidth", () => {
		expect(renderServer(<LucideIcon icon={House} size={48} absoluteStrokeWidth />)).toEqual(
			renderReact(ReactHouse, { size: 48, absoluteStrokeWidth: true }),
		);
	});

	test("absoluteStrokeWidth で size が数でないとき", () => {
		expect(renderServer(<LucideIcon icon={House} size="1rem" absoluteStrokeWidth />)).toEqual(
			renderReact(ReactHouse, { size: "1rem", absoluteStrokeWidth: true }),
		);
	});

	test("aria-label を付けると aria-hidden を付けない", () => {
		const shape = renderServer(<LucideIcon icon={Search} aria-label="検索" />);
		expect(shape).toEqual(renderReact(ReactSearch, { "aria-label": "検索" }));
		expect(shape.attributes["aria-hidden"]).toBeUndefined();
	});

	test("role、data-*、id はそのまま付ける", () => {
		expect(renderServer(<LucideIcon icon={House} role="img" id="home" data-scope="icon" />)).toEqual(
			renderReact(ReactHouse, { role: "img", id: "home", "data-scope": "icon" }),
		);
	});

	test("children を svg の最後に足す", () => {
		const shape = renderServer(
			<LucideIcon icon={House} role="img">
				<title>ホーム</title>
			</LucideIcon>,
		);
		expect(shape.children.map((child) => child.tag)).toEqual(["path", "path", "title"]);
	});
});

test.each(pairs)("%s は lucide-react と文字列でも同じになる", (_, icon, reactIcon) => {
	expect(String(<LucideIcon icon={icon} class="size-4" />)).toBe(renderToStaticMarkup(createElement(reactIcon, { className: "size-4" })));
});

test("hisui の Icon のように、外から属性を足して包める", () => {
	// hisui の Hono 版の Icon は、Slot（cloneElement）で子に data-scope などを渡す
	const wrapped = cloneElement(<LucideIcon icon={House} class="size-4" />, {
		"data-scope": "icon",
		"data-part": "root",
		"data-size": "sm",
		"aria-hidden": "true",
	});
	expect(renderServer(wrapped).attributes).toMatchObject({
		"data-scope": "icon",
		"data-part": "root",
		"data-size": "sm",
		"aria-hidden": "true",
		class: "lucide lucide-house lucide-home size-4",
	});
	expect(renderDom(wrapped)).toEqual(renderServer(wrapped));
});

test("lucide の key を属性として出さない", () => {
	expect(String(<LucideIcon icon={House} />)).not.toContain("key=");
});

test("入れ子の要素も描く", () => {
	const icon: IconData = { name: "nested", node: [["g", { fill: "red" }, [["circle", { cx: "12", cy: "12", r: "4" }]]]] };
	const shape = renderServer(<LucideIcon icon={icon} />);
	expect(shape.children).toEqual([
		{ tag: "g", attributes: { fill: "red" }, children: [{ tag: "circle", attributes: { cx: "12", cy: "12", r: "4" }, children: [] }] },
	]);
});

describe("サーバーと hono/jsx/dom で同じになる", () => {
	const cases: [string, () => Child][] = [
		["props なし", () => <LucideIcon icon={House} />],
		["size、strokeWidth、class", () => <LucideIcon icon={Search} size={20} strokeWidth={1.5} class="size-5" />],
		["aria-label", () => <LucideIcon icon={CircleCheck} aria-label="完了" />],
		["data-*、className", () => <LucideIcon icon={Bot} data-size="sm" className="text-muted" />],
	];

	test.each(cases)("%s", (_, make) => {
		const dom = renderDom(make());
		expect(dom).toEqual(renderServer(make()));
	});

	test("svg の名前空間で作る", () => {
		const container = document.createElement("div");
		render((<LucideIcon icon={House} />) as never, container);
		const svg = container.querySelector("svg")!;
		expect(svg.namespaceURI).toBe("http://www.w3.org/2000/svg");
		expect(svg.querySelector("path")!.namespaceURI).toBe("http://www.w3.org/2000/svg");
	});
});
