import { createRunner, toMessage } from "./job";
import type { Job, JobInfo, Queue, QueueMessage } from "./job";

// 利用側に Cloudflare の型定義がなくても型チェックが通るように、使う部分だけの型を定義する

/** キューのバインディング（`Queue`） */
export type CloudflareQueueBinding = {
	send: (message: QueueMessage, options: { contentType: "json" }) => Promise<unknown>;
};

/** `queue` ハンドラーが受け取る `MessageBatch` */
export type CloudflareMessageBatch = {
	readonly messages: readonly {
		readonly id: string;
		readonly timestamp: Date;
		readonly attempts: number;
		readonly body: unknown;
		ack: () => void;
		retry: (options: { delaySeconds: number }) => void;
	}[];
};

/** Cloudflare Queues に追加する */
export const cloudflareQueue = (binding: CloudflareQueueBinding): Queue => ({
	send: async (job, body) => {
		await binding.send(await toMessage(job, body), { contentType: "json" });
	},
});

/**
 * Worker の `queue` ハンドラーを作る。
 *
 * @param jobs 実行する処理の一覧
 * @param makeContext 処理の第 2 引数に渡す値を作る。処理 1 件ごとに呼び出す
 */
export const cloudflareConsumer = <Env, ExecutionContext, Context>(
	jobs: readonly Job<any, Context>[],
	makeContext: (env: Env, ctx: ExecutionContext, info: JobInfo) => Context,
) => {
	const run = createRunner(jobs);

	return async (batch: CloudflareMessageBatch, env: Env, ctx: ExecutionContext): Promise<void> => {
		// 時間のかかる処理がほかの処理を待たせないように、並行して実行する
		await Promise.all(
			batch.messages.map(async (message) => {
				const outcome = await run({ id: message.id, attempt: message.attempts, message: message.body }, () =>
					makeContext(env, ctx, { now: message.timestamp }),
				);
				if (outcome) message.retry({ delaySeconds: outcome.retryAfter });
				else message.ack();
			}),
		);
	};
};
