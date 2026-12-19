type Read = (sql: string) => Promise<Record<string, unknown>[]>;
type Table = { name: string; columns: string[]; nullable: Set<string>; foreignKeys: ForeignKey[] };
type ForeignKey = { column: string; parent: string; restrict: boolean };

const ident = (name: string) => `"${name.replaceAll('"', '""')}"`;
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;

const readTable = async (read: Read, name: string): Promise<Table> => {
	const columns = await read(`PRAGMA table_xinfo(${ident(name)})`);
	const foreignKeys = await read(`PRAGMA foreign_key_list(${ident(name)})`);
	return {
		name,
		// hidden が 0 以外の列は自動生成列などで、値を指定して INSERT できない
		columns: columns.filter((c) => Number(c.hidden) === 0).map((c) => String(c.name)),
		nullable: new Set(
			columns.filter((c) => !Number(c.notnull) && !Number(c.pk)).map((c) => String(c.name).toLowerCase()),
		),
		foreignKeys: foreignKeys.map((f) => ({
			column: String(f.from),
			parent: String(f.table).toLowerCase(),
			restrict: f.on_delete === "RESTRICT",
		})),
	};
};

/** 参照している側のテーブルを先に並べる */
const childrenFirst = (tables: Table[]): Table[] => {
	const byName = new Map(tables.map((t) => [t.name.toLowerCase(), t]));
	const visited = new Set<Table>();
	const parentsFirst: Table[] = [];
	const visit = (table: Table) => {
		if (visited.has(table)) return;
		visited.add(table);
		for (const { parent } of table.foreignKeys) {
			const found = byName.get(parent);
			if (found) visit(found);
		}
		parentsFirst.push(table);
	};
	tables.forEach(visit);
	return parentsFirst.reverse();
};

/**
 * 現在のデータを読み取り、その状態に戻す SQL を組み立てる。
 * 返した SQL は、1 つのトランザクションで順番に実行する
 */
export const sqliteResetStatements = async (read: Read): Promise<string[]> => {
	const master = (await read("SELECT type, name, sql FROM sqlite_master ORDER BY rowid")).map((r) => ({
		type: String(r.type),
		name: String(r.name),
		sql: String(r.sql ?? ""),
	}));
	const tableRows = master.filter(
		// _cf_ で始まるテーブルは D1 の内部用で、読み書きできない
		(r) => r.type === "table" && !r.name.startsWith("sqlite_") && !r.name.startsWith("_cf_"),
	);
	const virtual = tableRows.find((r) => /^CREATE\s+VIRTUAL/i.test(r.sql));
	if (virtual) throw new Error(`仮想テーブル（FTS5 など）には対応していません: ${virtual.name}`);

	const tables: Table[] = [];
	for (const { name } of tableRows) tables.push(await readTable(read, name));
	const deleteOrder = childrenFirst(tables);

	// RESTRICT は defer_foreign_keys を指定しても即座に検査される。
	// 自己参照や循環参照は削除の順番では避けられないので、先に参照を外す
	const position = new Map(deleteOrder.map((t, i) => [t.name.toLowerCase(), i]));
	const detach = deleteOrder.flatMap((table, i) =>
		table.foreignKeys
			.filter((f) => f.restrict && (position.get(f.parent) ?? -1) <= i && position.has(f.parent))
			.filter((f) => table.nullable.has(f.column.toLowerCase()))
			.map((f) => `UPDATE ${ident(table.name)} SET ${ident(f.column)} = NULL`),
	);

	const inserts: string[] = [];
	for (const { name, columns } of tables) {
		// quote() で SQL のリテラルにする。JavaScript の値を経由すると、大きい整数や BLOB が変わることがある
		const values = columns.map((c, i) => `quote(${ident(c)}) AS v${i}`).join(", ");
		for (const row of await read(`SELECT ${values} FROM ${ident(name)}`)) {
			inserts.push(
				`INSERT INTO ${ident(name)} (${columns.map(ident).join(", ")}) VALUES (${columns.map((_, i) => row[`v${i}`]).join(", ")})`,
			);
		}
	}

	const sequences: string[] = [];
	if (master.some((r) => r.name === "sqlite_sequence")) {
		sequences.push("DELETE FROM sqlite_sequence");
		for (const r of await read("SELECT name, CAST(seq AS TEXT) AS seq FROM sqlite_sequence")) {
			sequences.push(`INSERT INTO sqlite_sequence (name, seq) VALUES (${literal(String(r.name))}, ${r.seq})`);
		}
	}

	// トリガーが残っていると、削除と復元のたびに別の行が書き込まれる
	const triggers = master.filter((r) => r.type === "trigger");
	return [
		"PRAGMA defer_foreign_keys = ON",
		...triggers.map((t) => `DROP TRIGGER ${ident(t.name)}`),
		...detach,
		...deleteOrder.map((t) => `DELETE FROM ${ident(t.name)}`),
		...inserts,
		...sequences,
		...triggers.map((t) => t.sql),
	];
};
