/** @jsxImportSource hono/jsx */
// バンドルに使ったアイコンしか入らないかを確かめるための入口（test/treeshake.test.ts がビルドする）
import { House, Search } from "@lucide/icons";
import { render } from "hono/jsx/dom";
import { LucideIcon } from "../../src";

export function mount(element: HTMLElement) {
	render(
		<p>
			<LucideIcon icon={House} />
			<LucideIcon icon={Search} aria-label="検索" />
		</p>,
		element,
	);
}

export function html() {
	return String(<LucideIcon icon={House} />);
}
