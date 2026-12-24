import type { StandardSchemaV1 } from "@standard-schema/spec";

export type Job<Schema extends StandardSchemaV1 = StandardSchemaV1, Context = never> = {
	/** キューの中で処理を区別する名前。デプロイ後に変更すると、処理待ちのメッセージを実行できなくなる */
	name: string;
	/** データの形。valibot や zod など、Standard Schema に対応したもの */
	schema: Schema;
	/** 失敗した場合は例外を投げる。まれに 2 回実行されることがある */
	run: (body: StandardSchemaV1.InferOutput<Schema>, context: Context) => Promise<void>;
};

/**
 * 送信に必要な、処理の名前とデータの形。`Job` もそのまま渡せる。
 * 送信する側で `run` を import したくない場合（循環参照になるなど）は、これだけを別のファイルに定義する
 */
export type JobMessage<Schema extends StandardSchemaV1 = StandardSchemaV1> = Pick<Job<Schema>, "name" | "schema">;

/** 後から実行する処理を定義する */
export const defineJob = <Schema extends StandardSchemaV1, Context = unknown>(
	job: Job<Schema, Context>,
): Job<Schema, Context> => job;

export type Queue = {
	/** 処理をキューに追加する。データの形が正しくない場合や、追加できなかった場合は例外を投げる */
	send: <Schema extends StandardSchemaV1>(
		job: JobMessage<Schema>,
		body: StandardSchemaV1.InferInput<Schema>,
	) => Promise<void>;
};

/** キューに保存するメッセージ */
export type QueueMessage = { job: string; body: unknown };

const parse = async <Schema extends StandardSchemaV1>(
	job: JobMessage<Schema>,
	body: unknown,
): Promise<StandardSchemaV1.InferOutput<Schema>> => {
	const result = await job.schema["~standard"].validate(body);
	if (result.issues) {
		throw new TypeError(
			`${job.name} のデータの形が正しくない: ${result.issues.map((issue) => issue.message).join(", ")}`,
		);
	}
	return result.value;
};

/**
 * 送信するメッセージを作る。JSON に変換した後の値で検証するので、
 * Date など JSON で送れない値は、実行時ではなく送信時にエラーになる
 */
export const toMessage = async <Schema extends StandardSchemaV1>(
	job: JobMessage<Schema>,
	body: unknown,
): Promise<QueueMessage> => {
	const json = JSON.parse(JSON.stringify(body) ?? "null") as unknown;
	await parse(job, json);
	return { job: job.name, body: json };
};

/** 再実行までの秒数。1 回目、2 回目、3 回目 */
const RETRY_DELAYS = [10, 60, 300] as const;

export type Outcome = { retryAfter: number } | undefined;

/** 処理の第 2 引数を作る関数に渡す情報 */
export type JobInfo = {
	/** `send` した時刻。再実行しても変わらないので、日付をまたいで再実行しても同じ日の処理として扱える */
	now: Date;
};

/**
 * メッセージ 1 件を実行する。失敗した場合は再実行までの秒数を返し、上限に達した場合はログを残して終了する。
 * 再実行の回数と間隔がどの環境でも同じになるように、すべての受信側がこれを使う
 */
export const createRunner = <Context>(jobs: readonly Job<any, Context>[]) => {
	const byName = new Map(jobs.map((job) => [job.name, job]));
	if (byName.size !== jobs.length) throw new Error("同じ name の処理が複数ある");

	/** @param attempt 何回目の実行か。最初は 1 */
	return async (
		{ id, attempt, message }: { id: string; attempt: number; message: unknown },
		makeContext: () => Context,
	): Promise<Outcome> => {
		const { job: name, body } = (message ?? {}) as Partial<QueueMessage>;
		try {
			const job = byName.get(name ?? "");
			if (!job) throw new Error(`処理が見つからない: ${name}`);
			await job.run(await parse(job, body), makeContext());
			return undefined;
		} catch (error) {
			const retryAfter = RETRY_DELAYS[attempt - 1];
			// データには個人情報が含まれることがあるので、ログに出力しない
			const where = { job: name, id, attempt };
			if (retryAfter === undefined) {
				console.error("[queue] 失敗したため終了", where, error);
				return undefined;
			}
			console.warn(`[queue] 失敗したため ${retryAfter} 秒後に再実行`, where, error);
			return { retryAfter };
		}
	};
};
