import type { ExecutionContext, MessageBatch, Queue as WorkersQueue } from "@cloudflare/workers-types";
import * as v from "valibot";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { cloudflareConsumer, cloudflareQueue, defineJob, memoryQueue } from "../src/index";
import type { CloudflareMessageBatch, CloudflareQueueBinding } from "../src/index";

type Context = { log: string[] };

const SENT_AT = new Date("2026-12-19T23:59:59Z");

const greet = defineJob({
	name: "greet",
	schema: v.object({ name: v.pipe(v.string(), v.trim()) }),
	run: async ({ name }, { log }: Context) => {
		log.push(`hello ${name}`);
	},
});

const fail = defineJob({
	name: "fail",
	schema: v.object({}),
	run: async () => {
		throw new Error("Slack に接続できない");
	},
});

const message = (body: unknown, attempts = 1) => ({ id: "m1", timestamp: SENT_AT, attempts, body, ack: vi.fn(), retry: vi.fn() });

const consume = async (...messages: ReturnType<typeof message>[]) => {
	const log: string[] = [];
	await cloudflareConsumer([greet, fail], (_env: object, _ctx: object) => ({ log }))({ messages }, {}, {});
	return log;
};

beforeEach(() => {
	vi.spyOn(console, "warn").mockImplementation(() => {});
	vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
	vi.restoreAllMocks();
});

describe("send", () => {
	it("処理の名前とデータを保存する", async () => {
		const queue = memoryQueue();
		await queue.send(greet, { name: "asahi" });
		expect(queue.sent).toEqual([{ job: "greet", body: { name: "asahi" } }]);
	});

	it("run のない、名前とデータの形だけでも送信できる", async () => {
		const queue = memoryQueue();
		const message = { name: "greet", schema: greet.schema };
		await queue.send(message, { name: "asahi" });
		expect(queue.sent).toEqual([{ job: "greet", body: { name: "asahi" } }]);

		// @ts-expect-error name は文字列
		await expect(queue.send(message, { name: 1 })).rejects.toThrow("greet のデータの形が正しくない");
	});

	it("データの型を schema から決める", () => {
		const queue = memoryQueue();
		// @ts-expect-error name は文字列
		const send = () => queue.send(greet, { name: 1 });
		expect(send).toBeTypeOf("function");
	});

	it("データの形が正しくなければ、追加せずに例外を投げる", async () => {
		const queue = memoryQueue();
		await expect(queue.send(greet, { name: 1 as never })).rejects.toThrow("greet のデータの形が正しくない");
		expect(queue.sent).toEqual([]);
	});

	it("JSON で送れない値は、送信時に例外を投げる", async () => {
		const job = defineJob({ name: "date", schema: v.object({ at: v.date() }), run: async () => {} });
		await expect(memoryQueue().send(job, { at: new Date() })).rejects.toThrow("date のデータの形が正しくない");
	});

	it("Cloudflare Queues に JSON で送信する", async () => {
		const send = vi.fn(async () => ({}));
		await cloudflareQueue({ send }).send(greet, { name: "asahi" });
		expect(send).toHaveBeenCalledExactlyOnceWith(
			{ job: "greet", body: { name: "asahi" } },
			{ contentType: "json" },
		);
	});

	it("Cloudflare Queues への追加に失敗したら例外を投げる", async () => {
		const send = async () => {
			throw new Error("Too Many Requests");
		};
		await expect(cloudflareQueue({ send }).send(greet, { name: "asahi" })).rejects.toThrow("Too Many Requests");
	});
});

describe("cloudflareConsumer", () => {
	it("Cloudflare の型と合っている", () => {
		expectTypeOf<WorkersQueue>().toExtend<CloudflareQueueBinding>();
		expectTypeOf<MessageBatch>().toExtend<CloudflareMessageBatch>();
		const queue = cloudflareConsumer([greet], (_env: { DB: string }, _ctx: ExecutionContext) => ({ log: [] }));
		expectTypeOf(queue).toBeCallableWith({} as MessageBatch, { DB: "" }, {} as ExecutionContext);
	});

	it("処理が必要とする値を makeContext が返さなければ型エラーになる", () => {
		// @ts-expect-error log がない
		cloudflareConsumer([greet], () => ({}));
	});

	it("検証した後の値で実行し、成功したら完了にする", async () => {
		const m = message({ job: "greet", body: { name: " asahi " } });
		expect(await consume(m)).toEqual(["hello asahi"]);
		expect(m.ack).toHaveBeenCalledOnce();
		expect(m.retry).not.toHaveBeenCalled();
	});

	it("送信した時刻を makeContext に渡す。再実行でも変わらない", async () => {
		const times: Date[] = [];
		const consumer = cloudflareConsumer([greet], (_env: object, _ctx: object, { now }) => {
			times.push(now);
			return { log: [] };
		});
		const m = { job: "greet", body: { name: "asahi" } };
		await consumer({ messages: [message(m, 1), message(m, 2)] }, {}, {});
		expect(times).toEqual([SENT_AT, SENT_AT]);
	});

	it("makeContext が失敗した場合も再実行する", async () => {
		const m = message({ job: "greet", body: { name: "asahi" } });
		await cloudflareConsumer([greet], (): Context => {
			throw new Error("DB に接続できない");
		})({ messages: [m] }, {}, {});
		expect(m.retry).toHaveBeenCalledOnce();
	});

	it.each([
		[1, 10],
		[2, 60],
		[3, 300],
	])("%i 回目の失敗では、%i 秒後に再実行する", async (attempts, delaySeconds) => {
		const m = message({ job: "fail", body: {} }, attempts);
		await consume(m);
		expect(m.retry).toHaveBeenCalledExactlyOnceWith({ delaySeconds });
		expect(m.ack).not.toHaveBeenCalled();
	});

	it("再実行を 3 回しても失敗したら、エラーをログに残して終了する", async () => {
		const m = message({ job: "fail", body: {} }, 4);
		await consume(m);
		expect(m.ack).toHaveBeenCalledOnce();
		expect(m.retry).not.toHaveBeenCalled();
		expect(console.error).toHaveBeenCalledExactlyOnceWith(
			expect.any(String),
			{ job: "fail", id: "m1", attempt: 4 },
			expect.objectContaining({ message: "Slack に接続できない" }),
		);
	});

	it("1 件が失敗しても、ほかの処理は完了する", async () => {
		const bad = message({ job: "fail", body: {} });
		const good = message({ job: "greet", body: { name: "asahi" } });
		expect(await consume(bad, good)).toEqual(["hello asahi"]);
		expect(bad.retry).toHaveBeenCalledOnce();
		expect(good.ack).toHaveBeenCalledOnce();
	});

	it.each([
		["登録されていない処理", { job: "unknown", body: {} }],
		["データの形が正しくない", { job: "greet", body: { name: 1 } }],
		["メッセージの形が正しくない", null],
	])("%s場合も再実行する", async (_, body) => {
		const m = message(body);
		await consume(m);
		expect(m.retry).toHaveBeenCalledOnce();
	});

	it("失敗のログに、送信したデータを出力しない", async () => {
		await consume(message({ job: "fail", body: { email: "secret@example.com" } }));
		expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain("secret@example.com");
	});

	it("同じ名前の処理があれば、起動時に例外を投げる", () => {
		expect(() => cloudflareConsumer([greet, greet], () => ({ log: [] }))).toThrow("同じ name");
	});
});
