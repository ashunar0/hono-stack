# @ashunar0/hono-stack-queue

時間のかかる処理や、失敗する可能性のある処理を、レスポンスを返した後に実行するキュー。失敗した処理は自動で再実行する。

Cloudflare Queues、SQLite（Node.js）、テスト用のメモリを、処理のコードを変えずに切り替えられる。

## インストール

```sh
pnpm add "github:ashunar0/hono-stack#<タグ>&path:/packages/queue"
pnpm add liteque better-sqlite3   # Node.js で使う場合だけ
```

## 使い方

### 処理の定義

```ts
// src/jobs/notify-signup.ts
import { defineJob } from "@ashunar0/hono-stack-queue";
import * as v from "valibot";

export const notifySignup = defineJob({
  name: "notify-signup",
  schema: v.object({ userId: v.string() }),
  run: async ({ userId }, { env }: { env: Env }) => {
    // 失敗した場合は例外を投げる
  },
});
```

`schema` には、valibot や zod など [Standard Schema](https://standardschema.dev) に対応したものを指定する。

### 送信

```ts
import type { Queue } from "@ashunar0/hono-stack-queue";

export const signup = async (queue: Queue, userId: string) => {
  await queue.send(notifySignup, { userId });
};
```

`send` は、キューに追加した時点で完了する。処理の結果は受け取れない。

`send` が使うのは `name` と `schema` だけなので、`run` のない値も渡せる。送信する側で処理の内容を import したくない場合（循環参照になるなど）に使う。

```ts
export const notifySignupMessage = { name: "notify-signup", schema: v.object({ userId: v.string() }) };

await queue.send(notifySignupMessage, { userId });

// 処理を定義するファイル
export const notifySignup = defineJob({ ...notifySignupMessage, run: async ({ userId }) => {} });
```

### Cloudflare

1 つのキューで、すべての処理を実行する。処理を追加しても、Cloudflare の設定は変わらない。

```ts
// src/index.ts
import { cloudflareConsumer, cloudflareQueue } from "@ashunar0/hono-stack-queue";

const app = new Hono<{ Bindings: Env }>();

app.post("/signup", async (c) => {
  await signup(cloudflareQueue(c.env.JOBS), userId);
  return c.redirect("/signup?sent=1", 303);
});

export default {
  fetch: app.fetch,
  // 第 2 引数の関数が返した値が、処理の `run` の第 2 引数になる
  queue: cloudflareConsumer([notifySignup], (env: Env) => ({ env })),
};
```

```ts
// cloudflare.config.ts
import { bindings, defineConfig, triggers } from "cf/config";

export default defineConfig({
  worker: {
    // ...
    env: { JOBS: bindings.queue({ name: "my-app-jobs" }) },
    triggers: [triggers.queue({ name: "my-app-jobs", maxRetries: 3 })],
  },
});
```

`maxRetries: 3` を必ず指定する。省略すると、ローカルの開発サーバーでは再実行が 2 回で打ち切られ、最後のエラーログも出力されない（2026-12-19、`@cloudflare/vite-plugin` 2.0.3 で確認）。

### Node.js

SQLite のファイルに保存する。Redis などのサーバーは不要。

```ts
// src/server.ts
import { sqliteQueue } from "@ashunar0/hono-stack-queue/sqlite";

const queue = sqliteQueue("./data/jobs.db");

// サーバーと同じプロセスで、処理を実行する
const stop = queue.start([notifySignup], () => ({ env: process.env }));

process.on("SIGTERM", async () => {
  await stop(); // 実行中の処理が終わるまで待つ
  process.exit(0);
});
```

- アプリの DB とは別のファイルにする。ファイルを置くディレクトリは、先に作成しておく
- プロセスを再起動しても、処理待ちのメッセージは残る
- キューを 1 秒ごとに確認するので、実行の開始が最大で 1 秒ほど遅れる
- 同時に実行する処理は 10 件まで、1 件の実行時間は 15 分まで
- 実行中にプロセスが終了した処理は、15 分後に再実行する

### テスト

`memoryQueue` は、送信された処理を実行せずに保存する。処理の内容は、`run` を直接呼び出してテストする。

```ts
import { memoryQueue } from "@ashunar0/hono-stack-queue";

const queue = memoryQueue();
await signup(queue, "u1");
expect(queue.sent).toEqual([{ job: "notify-signup", body: { userId: "u1" } }]);

await notifySignup.run({ userId: "u1" }, { env });
```

## 動作の仕様

- **再実行**: 失敗した場合は、10 秒後、1 分後、5 分後に再実行する。それでも失敗した場合は、エラーをログに出力して終了する
- **時刻**: `cloudflareConsumer` の第 2 引数の関数は、第 3 引数で `{ now }` を受け取る（`sqliteQueue` の `start` では第 1 引数）。`now` は送信した時刻で、再実行しても変わらない。日付に関係する処理では、現在時刻ではなく `now` を使う
- **重複**: まれに、同じ処理が 2 回実行されることがある。2 回実行されると困る処理では、実行済みかどうかを `run` の中で確認する
- **順序**: 送信した順に実行されるとは限らない
- **データ**: JSON で表現できる値だけを送信できる。`Date` などは送信時に例外を投げる。Cloudflare Queues の上限は 128 KB。大きいデータは DB などに保存し、ID を送信する
- **ログ**: 処理の名前、メッセージの ID、エラーを出力する。送信したデータは、個人情報を含むことがあるので出力しない
- **名前の変更**: `name` を変更すると、変更前に送信された処理は実行できなくなる

## 開発

```sh
pnpm check   # 型チェック
pnpm test    # テスト
```
