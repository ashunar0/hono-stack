import { DurableObject } from "cloudflare:workers";

/** 数を 1 つ持つ Durable Object。SQLite に保存する。 */
export class Counter extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS counter (id INTEGER PRIMARY KEY, value INTEGER NOT NULL)");
  }

  value(): number {
    const row = this.ctx.storage.sql.exec<{ value: number }>("SELECT value FROM counter WHERE id = 1").toArray()[0];
    return row?.value ?? 0;
  }

  increment(): number {
    return this.ctx.storage.sql
      .exec<{ value: number }>(
        "INSERT INTO counter (id, value) VALUES (1, 1) ON CONFLICT (id) DO UPDATE SET value = value + 1 RETURNING value",
      )
      .one().value;
  }
}
