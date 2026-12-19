import { sqliteResetStatements } from "./sqlite-reset";
import type { TestDb } from "./types";

export type { TestDb } from "./types";

type Statement = { all: () => Promise<{ results: unknown[] }> };

/** `D1Database` のうち、使用するメソッドだけの型 */
export type D1Like<S extends Statement = Statement> = {
	prepare: (sql: string) => S;
	batch: (statements: S[]) => Promise<unknown>;
};

/** D1 の現在のデータを記録する。マイグレーションを適用した後に呼び出す */
export const d1TestDb = async <S extends Statement>(db: D1Like<S>): Promise<TestDb> => {
	const statements = await sqliteResetStatements(
		async (sql) => (await db.prepare(sql).all()).results as Record<string, unknown>[],
	);
	return {
		reset: async () => {
			await db.batch(statements.map((sql) => db.prepare(sql)));
		},
	};
};
