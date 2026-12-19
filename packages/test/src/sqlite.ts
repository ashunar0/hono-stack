import { isTestName } from "./is-test-name";
import { sqliteResetStatements } from "./sqlite-reset";
import type { TestDb } from "./types";

export type { TestDb } from "./types";

/** better-sqlite3 の `Database` のうち、使用するメソッドだけの型 */
export type BetterSqlite3Like = {
	prepare: (sql: string) => { all: () => unknown[] };
	exec: (sql: string) => unknown;
	transaction: (fn: () => void) => () => unknown;
};

/** `@libsql/client` の `Client` のうち、使用するメソッドだけの型 */
export type LibsqlLike = {
	protocol: string;
	execute: (sql: string) => Promise<{ rows: unknown[] }>;
	batch: (statements: string[], mode: "write") => Promise<unknown>;
};

const connect = (db: BetterSqlite3Like | LibsqlLike) => {
	if ("execute" in db) {
		if (db.protocol !== "file") throw new Error("sqliteTestDb は、リモートの libSQL には対応していません");
		return {
			read: async (sql: string) => (await db.execute(sql)).rows as Record<string, unknown>[],
			run: async (statements: string[]) => {
				await db.batch(statements, "write");
			},
		};
	}
	return {
		read: async (sql: string) => db.prepare(sql).all() as Record<string, unknown>[],
		run: async (statements: string[]) => {
			db.transaction(() => {
				for (const sql of statements) db.exec(sql);
			})();
		},
	};
};

/** SQLite の現在のデータを記録する。マイグレーションを適用した後に呼び出す */
export const sqliteTestDb = async (db: BetterSqlite3Like | LibsqlLike): Promise<TestDb> => {
	const { read, run } = connect(db);

	const main = (await read("PRAGMA database_list")).find((r) => r.name === "main");
	// メモリ上の DB では空文字になる
	const file = String(main?.file ?? "").split(/[\\/]/).at(-1)!;
	if (file !== "" && !isTestName(file)) {
		throw new Error(
			`テスト用の DB ではない可能性があるため、中止しました: ${file}（ファイル名に test を含めてください。例: test.db）`,
		);
	}

	const statements = await sqliteResetStatements(read);
	return { reset: () => run(statements) };
};
