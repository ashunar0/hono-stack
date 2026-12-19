import { randomUUID } from "node:crypto";
import { buildDBClient, Runner, SqliteQueue as Liteque } from "liteque";
import { createRunner, toMessage } from "./job";
import type { Job, JobInfo, Queue, QueueMessage } from "./job";

/**
 * 再実行するときは liteque のメッセージを新しく作り直すので、引き継ぐ値を含める。
 * liteque の再実行を使わないのは、待ってから再実行すると、何回目の実行かがわからなくなるため
 */
type Stored = { id: string; attempt: number; sentAt: number; message: QueueMessage };

export type SqliteQueue = Queue & {
	/**
	 * キューに追加された処理の実行を開始する。
	 *
	 * @param jobs 実行する処理の一覧
	 * @param makeContext 処理の第 2 引数に渡す値を作る。処理 1 件ごとに呼び出す
	 * @returns 停止する関数。実行中の処理が終わるまで待つ
	 */
	start: <Context>(jobs: readonly Job<any, Context>[], makeContext: (info: JobInfo) => Context) => () => Promise<void>;
};

const POLL_INTERVAL_MS = 1000;
/** 同時に実行する処理の数。Cloudflare Queues の 1 回分（デフォルト）と同じ */
const CONCURRENCY = 10;
/** 1 件の実行時間の上限。Cloudflare Queues と同じ 15 分。実行中にプロセスが終了した処理も、この時間が過ぎると再実行する */
const TIMEOUT_SECS = 15 * 60;

/**
 * SQLite のファイルに保存する。liteque と better-sqlite3 を使うので、Node.js 専用
 *
 * @param path ファイルのパス。アプリの DB とは別のファイルにする
 */
export const sqliteQueue = (path: string): SqliteQueue => {
	const queue = new Liteque<Stored>("jobs", buildDBClient(path, { runMigrations: true }), {
		// 例外による再実行は下の start で行う。ここは、時間切れとプロセスの終了で中断した処理を再実行する回数
		defaultJobArgs: { numRetries: 3 },
		keepFailedJobs: false,
	});

	return {
		send: async (job, body) => {
			await queue.enqueue({
				id: randomUUID(),
				attempt: 1,
				sentAt: Date.now(),
				message: await toMessage(job, body),
			});
		},

		start: (jobs, makeContext) => {
			const run = createRunner(jobs);
			const createWorker = () =>
				new Runner<Stored>(
					queue,
					{
						run: async ({ data }) => {
							const outcome = await run(data, () => makeContext({ now: new Date(data.sentAt) }));
							// 先に追加してから、今の処理を完了にする。途中でプロセスが終了しても、処理は失われない
							if (outcome) {
								await queue.enqueue(
									{ ...data, attempt: data.attempt + 1 },
									{ delayMs: outcome.retryAfter * 1000 },
								);
							}
						},
						onError: async ({ data, error }) => {
							console.error("[queue] 実行を中断", { job: data?.message.job, id: data?.id }, error);
						},
					},
					{ concurrency: CONCURRENCY, pollIntervalMs: POLL_INTERVAL_MS, timeoutSecs: TIMEOUT_SECS },
				);

			let stopping = false;
			let worker = createWorker();
			const running = (async () => {
				while (!stopping) {
					try {
						await worker.run();
					} catch (error) {
						// DB を読み込めなかった場合など。キューが止まったままにならないように、続行する
						console.error("[queue] キューを読み込めない", error);
						await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
						if (!stopping) worker = createWorker();
					}
				}
			})();

			return async () => {
				stopping = true;
				worker.stop();
				await running;
			};
		},
	};
};
