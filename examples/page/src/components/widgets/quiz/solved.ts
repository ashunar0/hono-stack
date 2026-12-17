import { signal } from "hono/jsx/signal";

/** 正解した問題。理解度チェックが書き、正解数が読む。 */
export const solved = signal<string[]>([]);
