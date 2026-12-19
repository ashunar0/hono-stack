import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildDBClient, SqliteQueue as Liteque } from "liteque";
import * as v from "valibot";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineJob } from "../src/index";
import { sqliteQueue } from "../src/sqlite";

type Context = { log: string[] };

const greet = defineJob({
	name: "greet",
	schema: v.object({ name: v.string() }),
	run: async ({ name }, { log }: Context) => {
		log.push(`hello ${name}`);
	},
});

const fail = defineJob({
	name: "fail",
	schema: v.object({}),
	run: async (_, { log }: Context) => {
		log.push("fail");
		throw new Error("Slack に接続できない");
	},
});

let dir: string;
let log: string[];
let stop: (() => Promise<void>) | undefined;

const open = () => sqliteQueue(join(dir, "jobs.db"));
const start = (queue = open()) => {
	stop = queue.start([greet, fail], () => ({ log }));
	return queue;
};

beforeEach(() => {
	// liteque は Date と setTimeout だけで時刻を扱うので、再実行までの時間を進められる
	vi.useFakeTimers();
	vi.spyOn(console, "warn").mockImplementation(() => {});
	vi.spyOn(console, "error").mockImplementation(() => {});
	dir = mkdtempSync(join(tmpdir(), "hono-stack-queue-"));
	log = [];
});

afterEach(async () => {
	const stopped = stop?.();
	stop = undefined;
	await vi.advanceTimersByTimeAsync(2000);
	await stopped;
	vi.useRealTimers();
	vi.restoreAllMocks();
	rmSync(dir, { recursive: true, force: true });
});

describe("sqliteQueue", () => {
	it("送信した処理を 1 回だけ実行する", async () => {
		const queue = start();
		await queue.send(greet, { name: "asahi" });
		await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
		expect(log).toEqual(["hello asahi"]);
	});

	it("プロセスを再起動しても、処理待ちのメッセージが残る", async () => {
		await open().send(greet, { name: "asahi" });
		start();
		await vi.advanceTimersByTimeAsync(2000);
		expect(log).toEqual(["hello asahi"]);
	});

	it("失敗したら 10 秒後、1 分後、5 分後に再実行し、エラーをログに残して終了する", async () => {
		const times: number[] = [];
		const record = defineJob({
			name: "fail",
			schema: v.object({}),
			run: async () => {
				times.push(Date.now());
				throw new Error("Slack に接続できない");
			},
		});
		const queue = open();
		const sent: number[] = [];
		stop = queue.start([record], ({ now }) => {
			sent.push(now.getTime());
			return {};
		});
		const sentAt = Date.now();
		await queue.send(record, {});
		await vi.advanceTimersByTimeAsync(60 * 60 * 1000);

		const delays = times.slice(1).map((time, i) => (time - times[i]!) / 1000);
		expect(delays).toHaveLength(3);
		// now は送信した時刻のまま変わらない
		expect(sent).toEqual([sentAt, sentAt, sentAt, sentAt]);
		// キューを 1 秒ごとに確認するので、その分だけ遅れることがある
		for (const [i, expected] of [10, 60, 300].entries()) {
			expect(delays[i]).toBeGreaterThanOrEqual(expected);
			expect(delays[i]).toBeLessThanOrEqual(expected + 2);
		}
		expect(console.error).toHaveBeenCalledExactlyOnceWith(
			"[queue] 失敗したため終了",
			{ job: "fail", id: expect.any(String), attempt: 4 },
			expect.objectContaining({ message: "Slack に接続できない" }),
		);
	});

	it("失敗した処理の再実行を待つ間に、ほかの処理を実行する", async () => {
		const queue = start();
		await queue.send(fail, {});
		await queue.send(greet, { name: "asahi" });
		await vi.advanceTimersByTimeAsync(2000);
		expect(log).toEqual(["fail", "hello asahi"]);
	});

	it("実行中にプロセスが終了した処理は、15 分後に再実行する", async () => {
		await open().send(greet, { name: "asahi" });
		// 取り出したまま完了にしない。プロセスが途中で終了したときと同じ状態になる
		const crashed = new Liteque("jobs", buildDBClient(join(dir, "jobs.db")), {
			defaultJobArgs: { numRetries: 3 },
			keepFailedJobs: false,
		});
		expect(await crashed.attemptDequeue({ timeoutSecs: 15 * 60 })).not.toBeNull();

		start();
		await vi.advanceTimersByTimeAsync(14 * 60 * 1000);
		expect(log).toEqual([]);
		await vi.advanceTimersByTimeAsync(2 * 60 * 1000);
		expect(log).toEqual(["hello asahi"]);
	});

	it("停止するときは、実行中の処理が終わるまで待つ", async () => {
		const slow = defineJob({
			name: "slow",
			schema: v.object({}),
			run: async () => {
				await new Promise((resolve) => setTimeout(resolve, 5000));
				log.push("done");
			},
		});
		const queue = open();
		const stopSlow = queue.start([slow], () => ({}));
		await queue.send(slow, {});
		await vi.advanceTimersByTimeAsync(2000);
		const stopped = stopSlow().then(() => log.push("stopped"));
		await vi.advanceTimersByTimeAsync(10_000);
		await stopped;
		expect(log).toEqual(["done", "stopped"]);
	});

	it("データの形が正しくなければ、追加せずに例外を投げる", async () => {
		const queue = start();
		await expect(queue.send(greet, { name: 1 as never })).rejects.toThrow("greet のデータの形が正しくない");
		await vi.advanceTimersByTimeAsync(2000);
		expect(log).toEqual([]);
	});
});
