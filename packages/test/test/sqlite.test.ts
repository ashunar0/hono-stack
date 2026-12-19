import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import type { D1Database } from "@cloudflare/workers-types";
import Database from "better-sqlite3";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { d1TestDb } from "../src/d1";
import { sqliteTestDb } from "../src/sqlite";
import type { TestDb } from "../src/types";

const schema = [
	"CREATE TABLE plans (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, big INTEGER, data BLOB, label TEXT GENERATED ALWAYS AS (name || '!') STORED)",
	"INSERT INTO plans (name, big, data) VALUES ('it''s free', 9007199254740993, X'00FF'), ('pro', NULL, NULL)",
	'CREATE TABLE "user ""x""" (id INTEGER PRIMARY KEY AUTOINCREMENT, plan_id INTEGER NOT NULL REFERENCES plans (id) ON DELETE RESTRICT, parent_id INTEGER REFERENCES "user ""x""" (id) ON DELETE RESTRICT)',
	"CREATE TABLE logs (id INTEGER PRIMARY KEY AUTOINCREMENT, v TEXT)",
	"CREATE TRIGGER plan_deleted AFTER DELETE ON plans BEGIN INSERT INTO logs (v) VALUES ('deleted; ' || old.name); END",
	"CREATE TRIGGER plan_added AFTER INSERT ON plans BEGIN INSERT INTO logs (v) VALUES ('added'); END",
	// 互いに参照するテーブル
	"CREATE TABLE a (id INTEGER PRIMARY KEY, b_id INTEGER REFERENCES b (id) ON DELETE RESTRICT)",
	"CREATE TABLE b (id INTEGER PRIMARY KEY, a_id INTEGER REFERENCES a (id) ON DELETE RESTRICT)",
];
const changes = [
	"UPDATE plans SET name = 'changed' WHERE id = 1",
	"INSERT INTO plans (name) VALUES ('extra')",
	'INSERT INTO "user ""x""" (plan_id) VALUES (3)',
	'INSERT INTO "user ""x""" (plan_id, parent_id) VALUES (3, 1)',
	"INSERT INTO a (id) VALUES (1)",
	"INSERT INTO b (id, a_id) VALUES (1, 1)",
	"UPDATE a SET b_id = 1",
];

type Target = {
	run: (sql: string) => Promise<unknown>;
	all: (sql: string) => Promise<Record<string, unknown>[]>;
	create: () => Promise<TestDb>;
	close: () => unknown;
};

const targets: Record<string, () => Promise<Target>> = {
	D1: async () => {
		const mf = new Miniflare(
			convertV4MiniflareOptions({ modules: true, script: "export default {}", d1Databases: ["DB"] }),
		);
		const db = (await mf.getD1Database("DB")) as unknown as D1Database;
		return {
			run: (sql) => db.prepare(sql).run(),
			all: async (sql) => (await db.prepare(sql).all()).results,
			create: () => d1TestDb(db),
			close: () => mf.dispose(),
		};
	},
	"better-sqlite3": async () => {
		const db = new Database(":memory:");
		return {
			run: async (sql) => db.exec(sql),
			all: async (sql) => db.prepare(sql).all() as Record<string, unknown>[],
			create: () => sqliteTestDb(db),
			close: () => db.close(),
		};
	},
	libSQL: async () => {
		const db = createClient({ url: ":memory:" });
		return {
			run: (sql) => db.execute(sql),
			all: async (sql) => (await db.execute(sql)).rows.map((r) => ({ ...r })),
			create: () => sqliteTestDb(db),
			close: () => db.close(),
		};
	},
};

describe.each(Object.entries(targets))("%s", (_, open) => {
	let t: Target;
	let testDb: TestDb;
	const dump = async () => ({
		plans: await t.all(
			"SELECT id, name, CAST(big AS TEXT) AS big, hex(data) AS data, typeof(data) AS type, label FROM plans ORDER BY id",
		),
		users: await t.all('SELECT * FROM "user ""x"""'),
		logs: await t.all("SELECT * FROM logs ORDER BY id"),
		a: await t.all("SELECT * FROM a"),
		b: await t.all("SELECT * FROM b"),
		sequence: await t.all("SELECT * FROM sqlite_sequence ORDER BY name"),
		schema: await t.all("SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE '\\_cf%' ESCAPE '\\' ORDER BY name"),
	});

	beforeAll(async () => {
		t = await open();
		for (const sql of schema) await t.run(sql);
		testDb = await t.create();
	});
	afterAll(() => t.close());

	it("初期データ、自動採番、トリガーを、何度でも元に戻す", async () => {
		const before = await dump();
		expect(before.plans[0]).toMatchObject({ big: "9007199254740993", data: "00FF", type: "blob" });
		for (let i = 0; i < 3; i++) {
			for (const sql of changes) await t.run(sql);
			expect(await dump()).not.toEqual(before);
			await testDb.reset();
			expect(await dump()).toEqual(before);
		}
	});

	it("戻した後も、外部キーとトリガーが動作する", async () => {
		await testDb.reset();
		await expect(t.run('INSERT INTO "user ""x""" (plan_id) VALUES (99)')).rejects.toThrow(/FOREIGN KEY/);
		await t.run("INSERT INTO plans (name) VALUES ('extra')");
		expect(await t.all("SELECT v FROM logs")).toEqual([{ v: "added" }]);
	});
});

describe("sqliteTestDb", () => {
	const dir = mkdtempSync(join(tmpdir(), "hono-stack-test-"));
	afterAll(() => rmSync(dir, { recursive: true }));

	it.each(["dev.db", "latest.db"])("%s は、テスト用とわからないのでエラーにする", async (name) => {
		const db = new Database(join(dir, name));
		await expect(sqliteTestDb(db)).rejects.toThrow(name);
		db.close();
	});

	it("ファイル名に test を含む DB は使用できる", async () => {
		const db = new Database(join(dir, "app.test.db"));
		await expect(sqliteTestDb(db)).resolves.toBeDefined();
		db.close();
	});

	it("仮想テーブルがあればエラーにする", async () => {
		const db = new Database(":memory:");
		db.exec("CREATE VIRTUAL TABLE docs USING fts5 (body)");
		await expect(sqliteTestDb(db)).rejects.toThrow("仮想テーブル");
		db.close();
	});
});
