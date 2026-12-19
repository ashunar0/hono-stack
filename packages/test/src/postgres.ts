import { isTestName } from "./is-test-name";
import type { TestDb } from "./types";

export type { TestDb } from "./types";

/** pg の `Pool` と `Client`、PGlite のうち、使用するメソッドだけの型 */
export type QueryClient = { query: (sql: string) => Promise<{ rows: unknown[] }> };

/** postgres（postgres.js）の `Sql` のうち、使用するメソッドだけの型 */
export type PostgresJsClient = { unsafe: (sql: string) => PromiseLike<readonly unknown[]> };

const literal = (value: string) => `E'${value.replaceAll("\\", "\\\\").replaceAll("'", "''")}'`;

/** PGlite は DB 名を変えられないので、メモリ上で動いていれば DB 名を確認しない */
const isMemoryPglite = (client: object) => {
	if (!("waitReady" in client)) return false;
	const dataDir = "dataDir" in client ? client.dataDir : undefined;
	return !dataDir || String(dataDir).startsWith("memory://");
};

// 拡張機能（PostGIS など）が作成したものは対象にしない
const userObject = `n.nspname NOT LIKE 'pg\\_%' AND n.nspname <> 'information_schema'
	AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')`;

// DEFERRABLE の外部キーは復元後に検査するので、並べる順番には影響しない
const tablesSql = `SELECT c.oid::text AS id, format('%I.%I', n.nspname, c.relname) AS name, c.relkind::text AS kind,
	(SELECT json_agg(quote_ident(a.attname) ORDER BY a.attnum)::text FROM pg_attribute a
		WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped AND a.attgenerated = '') AS columns,
	(SELECT json_agg(f.confrelid::text)::text FROM pg_constraint f WHERE f.conrelid = c.oid AND f.contype = 'f' AND NOT f.condeferrable) AS parents
	FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
	WHERE c.relkind IN ('r', 'p') AND NOT c.relispartition AND ${userObject} ORDER BY c.oid`;

const sequencesSql = `SELECT format('%I.%I', n.nspname, c.relname) AS name
	FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
	WHERE c.relkind = 'S' AND ${userObject} ORDER BY c.oid`;

const triggersSql = `SELECT format('%I.%I', n.nspname, c.relname) AS table, quote_ident(t.tgname) AS name, t.tgenabled::text AS enabled
	FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
	WHERE NOT t.tgisinternal AND t.tgenabled IN ('O', 'A') AND c.relkind IN ('r', 'p') AND ${userObject} ORDER BY t.oid`;

type Table = { id: string; name: string; kind: string; columns: string[]; parents: string[] };

/** 参照されている側のテーブルを先に並べる */
const parentsFirst = (tables: Table[]): Table[] => {
	const byId = new Map(tables.map((t) => [t.id, t]));
	const sorted = new Set<Table>();
	const visited = new Set<Table>();
	const visit = (table: Table) => {
		if (visited.has(table)) return;
		visited.add(table);
		for (const id of table.parents) {
			const parent = byId.get(id);
			if (parent) visit(parent);
		}
		sorted.add(table);
	};
	tables.forEach(visit);
	return [...sorted];
};

/** PostgreSQL の現在のデータを記録する。マイグレーションを適用した後に呼び出す */
export const postgresTestDb = async (client: QueryClient | PostgresJsClient): Promise<TestDb> => {
	const read = async (sql: string) =>
		("unsafe" in client ? await client.unsafe(sql) : (await client.query(sql)).rows) as Record<string, string | null>[];

	if (!isMemoryPglite(client)) {
		const name = String((await read("SELECT current_database()::text AS name"))[0]?.name);
		if (!isTestName(name)) {
			throw new Error(
				`テスト用の DB ではない可能性があるため、中止しました: ${name}（DB 名に test を含めてください。例: app_test）`,
			);
		}
	}

	const tables = parentsFirst(
		(await read(tablesSql)).map((r) => ({
			id: r.id!,
			name: r.name!,
			kind: r.kind!,
			columns: JSON.parse(r.columns ?? "[]"),
			parents: JSON.parse(r.parents ?? "[]"),
		})),
	);

	const inserts: string[] = [];
	for (const { name, kind, columns } of tables) {
		// 行全体を文字列で読み取る。JavaScript の値を経由すると、bigint や日時の精度が変わることがある
		const rows = await read(`SELECT _snapshot::text AS row FROM ${kind === "r" ? "ONLY " : ""}${name} AS _snapshot`);
		if (rows.length === 0 || columns.length === 0) continue;
		inserts.push(
			`INSERT INTO ${name} (${columns.join(", ")}) OVERRIDING SYSTEM VALUE
			SELECT ${columns.map((c) => `r.${c}`).join(", ")} FROM unnest(ARRAY[${rows.map((r) => literal(r.row!)).join(", ")}]::${name}[]) AS r`,
		);
	}

	const sequences: string[] = [];
	for (const { name } of await read(sequencesSql)) {
		const [state] = await read(`SELECT last_value::text AS value, is_called::text AS called FROM ${name}`);
		sequences.push(`PERFORM setval(${literal(name!)}::regclass, ${state!.value}, ${state!.called})`);
	}

	const triggers = await read(triggersSql);
	const statements = [
		// テスト対象のトランザクションが終わっていないと、TRUNCATE が待ち続ける
		"PERFORM set_config('lock_timeout', '5s', true)",
		"SET CONSTRAINTS ALL DEFERRED",
		// トリガーが残っていると、削除と復元のたびに別の行が書き込まれる
		...triggers.map((t) => `ALTER TABLE ${t.table} DISABLE TRIGGER ${t.name}`),
		...(tables.length > 0 ? [`TRUNCATE ${tables.map((t) => t.name).join(", ")}`] : []),
		...inserts,
		...sequences,
		// 検査待ちの制約が残っていると、ALTER TABLE を実行できない
		"SET CONSTRAINTS ALL IMMEDIATE",
		...triggers.map((t) => `ALTER TABLE ${t.table} ENABLE ${t.enabled === "A" ? "ALWAYS " : ""}TRIGGER ${t.name}`),
	];
	// DO なら 1 文で済み、接続プールでも、すべて同じ接続と同じトランザクションで実行される
	const sql = `DO ${literal(`BEGIN\n${statements.join(";\n")};\nEND`)}`;

	return {
		reset: async () => {
			await read(sql);
		},
	};
};
