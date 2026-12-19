import { toMessage } from "./job";
import type { Queue, QueueMessage } from "./job";

export type MemoryQueue = Queue & {
	/** `send` で追加されたメッセージ。古い順 */
	readonly sent: QueueMessage[];
};

/** 実行せずにメモリに保存する。テスト用 */
export const memoryQueue = (): MemoryQueue => {
	const sent: QueueMessage[] = [];
	return {
		sent,
		send: async (job, body) => {
			sent.push(await toMessage(job, body));
		},
	};
};
