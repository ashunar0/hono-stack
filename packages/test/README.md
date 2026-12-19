# @ashunar0/hono-stack-test

DB を使うテストで、テストごとに DB のデータを元に戻す。

D1、SQLite、PostgreSQL に対応し、テストのコードを変えずに切り替えられる。マイグレーションの適用後に記録したデータへ戻すので、コミットするコードもそのままテストできる。マイグレーションツールや ORM は問わない。

## インストール

```sh
pnpm add -D "github:ashunar0/hono-stack#<タグ>&path:/packages/test"
```

## 使い方

Vitest の `setupFiles` に指定したファイルで、マイグレーションを適用してから `TestDb` を作成する。

### D1

[`@cloudflare/vitest-plugin`](https://developers.cloudflare.com/workers/testing/vitest-integration/) と組み合わせて使う。

```ts
// test/setup.ts
import { d1TestDb } from "@ashunar0/hono-stack-test/d1";
import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach } from "vitest";

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);

const testDb = await d1TestDb(env.DB);
beforeEach(() => testDb.reset());
```

リモートの D1 に接続しているかどうかは判別できない。テストでは、必ずローカルの D1 を使う。

### SQLite

better-sqlite3 の `Database` か、`@libsql/client` の `Client` を渡す。Drizzle を使っている場合は `db.$client` を渡す。

```ts
// test/setup.ts
import { sqliteTestDb } from "@ashunar0/hono-stack-test/sqlite";
import { migrate } from "drizzle-orm/libsql/migrator";
import { beforeEach } from "vitest";
import { db } from "../src/db";

await migrate(db, { migrationsFolder: "./migrations" });

const testDb = await sqliteTestDb(db.$client);
beforeEach(() => testDb.reset());
```

テストでは `:memory:` の DB を使う。ファイルの DB も使えるが、ファイル名に `test` を含まない場合はエラーになる。

### PostgreSQL

pg の `Pool` か `Client`、postgres.js の `Sql`、[PGlite](https://pglite.dev) のいずれかを渡す。

```ts
// test/setup.ts
import { postgresTestDb } from "@ashunar0/hono-stack-test/postgres";
import { afterAll, beforeEach } from "vitest";
import { pool } from "../src/db";

const testDb = await postgresTestDb(pool);
beforeEach(() => testDb.reset());
afterAll(() => testDb.reset()); // 次のテストファイルに、データを残さない
```

DB サーバーを使う場合は、次の 3 つも必要になる（メモリ上の PGlite では不要）。

- DB 名に `test` を含める（例: `app_test`）。含まない場合はエラーになる
- Vitest の `globalSetup` で、DB を作り直してマイグレーションを適用する。前回のテストが途中で終了すると、データが残っていることがある
- Vitest の `fileParallelism` を `false` にする。テストファイルを並列に実行する場合は、ワーカーごとに DB を分ける

ファイルに保存する SQLite でも、`afterAll` と後の 2 つが必要になる。

### テストデータの作成

Drizzle を使っている場合は、[`@praha/drizzle-factory`](https://github.com/praha-inc/drizzle-factory) と組み合わせられる。必要な項目だけを指定してデータを作成でき、関連するテーブルのデータも自動で作成される。

`@praha/drizzle-factory` 1.6.0 は、DB が採番した値を返さない。`id` は factory の `resolver` で指定する。連番を使う場合は、次の点にも注意する。

- factory の連番は、`testDb.reset()` では戻らない。`beforeEach` で、factory の `resetSequence()` も呼び出す
- PostgreSQL のシーケンスは、`id` を指定して追加しても進まない。同じテーブルに DB の採番でも追加すると、`id` が重複することがある

## 動作の仕様

- **対象**: すべてのテーブルのデータと、自動採番（PostgreSQL ではシーケンス）を元に戻す。マイグレーションで追加した初期データも戻る
- **トリガー**: 元に戻す間だけ無効にする
- **テーブル定義**: テスト中に変更しても元に戻らない
- **並列実行**: 同じ DB を使うテストでは、`it.concurrent` を使えない
- **安全対策**: DB 名とファイル名の `test` は、単語として含む必要がある。`latest` はエラーになる

## 制限

- **SQLite と D1**
  - 仮想テーブル（FTS5 など）がある DB では、エラーになる
  - `NOT NULL` と `ON DELETE RESTRICT` を両方指定した列で、自己参照や循環参照をしている場合は、データを削除できずにエラーになることがある
- **PostgreSQL**
  - テーブルの所有者で接続する必要がある。管理者権限は不要
  - 循環参照しているテーブルに初期データがある場合は、外部キーに `DEFERRABLE` の指定が必要になることがある
  - マテリアライズドビューは更新しない
  - 終わっていないトランザクションがテーブルを使用中の場合は、5 秒待ってエラーになる

## 開発

```sh
pnpm check   # 型チェック
pnpm test    # テスト
```

PostgreSQL のテストは、デフォルトでは PGlite だけで実行する。`TEST_DATABASE_URL` を指定すると、その DB でも実行する。`public` と `other` のスキーマは削除されるので、専用の DB を使う。

```sh
TEST_DATABASE_URL=postgres://localhost/app_test pnpm test
```
