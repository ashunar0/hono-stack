import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { postgresTestDb } from "../src/postgres";
import type { TestDb } from "../src/types";

/** 指定すると、本物の PostgreSQL でも実行する。この DB の public と other スキーマは作り直される */
const url = process.env.TEST_DATABASE_URL;

const schema = [
	"DROP SCHEMA IF EXISTS other CASCADE",
	"DROP SCHEMA public CASCADE",
	"CREATE SCHEMA public",
	"CREATE SCHEMA other",
	"CREATE TABLE plans (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL, big bigint, at timestamptz, tags text[], data jsonb, label text GENERATED ALWAYS AS (name || '!') STORED)",
	`INSERT INTO plans (name, big, at, tags, data) VALUES (E'it''s \\\\ "free", $$', 9007199254740993, '2026-01-01 00:00:00.123456+09', ARRAY['a,b', NULL], '{"a": "b\\"c"}'), ('pro', NULL, NULL, NULL, NULL)`,
	'CREATE TABLE other."User" (id serial PRIMARY KEY, plan_id bigint NOT NULL REFERENCES public.plans (id) ON DELETE RESTRICT, parent_id int REFERENCES other."User" (id) ON DELETE RESTRICT)',
	'INSERT INTO other."User" (plan_id, parent_id) VALUES (1, NULL), (2, 1)',
	"CREATE SEQUENCE ticket START 1",
	"SELECT setval('ticket', 100, false)",
	"CREATE TABLE logs (id serial PRIMARY KEY, v text)",
	"CREATE FUNCTION add_log() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO logs (v) VALUES (TG_OP); RETURN NULL; END $$",
	"CREATE TRIGGER plan_log AFTER INSERT OR TRUNCATE ON plans FOR EACH STATEMENT EXECUTE FUNCTION add_log()",
	// 互いに参照するテーブル
	"CREATE TABLE a (id int PRIMARY KEY, b_id int)",
	"CREATE TABLE b (id int PRIMARY KEY, a_id int REFERENCES a (id))",
	"ALTER TABLE a ADD FOREIGN KEY (b_id) REFERENCES b (id) DEFERRABLE INITIALLY DEFERRED",
	"INSERT INTO a VALUES (1, NULL)",
	"INSERT INTO b VALUES (1, 1)",
	"UPDATE a SET b_id = 1",
	"CREATE TABLE events (id int, at date) PARTITION BY RANGE (at)",
	"CREATE TABLE events_2026 PARTITION OF events FOR VALUES FROM ('2026-01-01') TO ('2027-01-01')",
	"INSERT INTO events VALUES (1, '2026-02-03')",
];
const changes = [
	"UPDATE plans SET name = 'changed' WHERE id = 1",
	"INSERT INTO plans (name) VALUES ('extra')",
	'INSERT INTO other."User" (plan_id, parent_id) VALUES (3, 1)',
	"SELECT nextval('ticket')",
	"INSERT INTO a VALUES (2, 1)",
	"INSERT INTO events VALUES (2, '2026-05-05')",
];

type Target = {
	query: (sql: string) => Promise<unknown[]>;
	create: () => Promise<TestDb>;
	close: () => Promise<unknown>;
};

const targets: Record<string, () => Target> = {
	PGlite: () => {
		const db = new PGlite();
		return { query: async (sql) => (await db.query(sql)).rows, create: () => postgresTestDb(db), close: () => db.close() };
	},
};
if (url) {
	targets["pg"] = () => {
		const db = new pg.Pool({ connectionString: url });
		return { query: async (sql) => (await db.query(sql)).rows, create: () => postgresTestDb(db), close: () => db.end() };
	};
	targets["postgres.js"] = () => {
		const db = postgres(url, { onnotice: () => {} });
		return { query: async (sql) => [...(await db.unsafe(sql))], create: () => postgresTestDb(db), close: () => db.end() };
	};
}

describe.each(Object.entries(targets))("%s", (_, open) => {
	let t: Target;
	let testDb: TestDb;
	const dump = async () => ({
		plans: await t.query("SELECT p::text AS row FROM plans p ORDER BY id"),
		users: await t.query('SELECT * FROM other."User" ORDER BY id'),
		logs: await t.query("SELECT * FROM logs ORDER BY id"),
		a: await t.query("SELECT * FROM a ORDER BY id"),
		b: await t.query("SELECT * FROM b ORDER BY id"),
		events: await t.query("SELECT id, at::text FROM events ORDER BY id"),
		ticket: await t.query("SELECT last_value::text, is_called FROM ticket"),
		planSequence: await t.query("SELECT last_value::text, is_called FROM plans_id_seq"),
		triggers: await t.query("SELECT tgname, tgenabled::text FROM pg_trigger WHERE NOT tgisinternal"),
	});

	beforeAll(async () => {
		t = open();
		for (const sql of schema) await t.query(sql);
		testDb = await t.create();
	}, 30_000);
	afterAll(() => t.close());

	it("初期データ、シーケンス、トリガーを、何度でも元に戻す", async () => {
		const before = await dump();
		expect(JSON.stringify(before.plans)).toContain("9007199254740993");
		for (let i = 0; i < 3; i++) {
			for (const sql of changes) await t.query(sql);
			expect(await dump()).not.toEqual(before);
			await testDb.reset();
			expect(await dump()).toEqual(before);
		}
	});

	it("戻した後も、外部キーとトリガーが動作する", async () => {
		await testDb.reset();
		await expect(t.query('INSERT INTO other."User" (plan_id) VALUES (99)')).rejects.toThrow(/foreign key/);
		await t.query("INSERT INTO plans (name) VALUES ('extra')");
		expect(await t.query("SELECT v FROM logs")).toEqual([{ v: "INSERT" }]);
	});
});

describe("DB 名の確認", () => {
	const fake = (name: string) => {
		const queries: string[] = [];
		return {
			queries,
			query: async (sql: string) => {
				queries.push(sql);
				return { rows: sql.includes("current_database") ? [{ name }] : [] };
			},
		};
	};

	it.each(["app", "latest", "contest"])("%s は、テスト用とわからないのでエラーにする", async (name) => {
		const client = fake(name);
		await expect(postgresTestDb(client)).rejects.toThrow(name);
		expect(client.queries).toHaveLength(1);
	});

	it.each(["test", "app_test", "app_test_1", "test1"])("%s は使用できる", async (name) => {
		await expect(postgresTestDb(fake(name))).resolves.toBeDefined();
	});
});
