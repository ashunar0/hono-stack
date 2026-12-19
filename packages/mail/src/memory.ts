import type { Mail, Mailer } from "./types";

export type MemoryMailer = Mailer & {
	/** `send` に渡されたメール。古い順 */
	readonly sent: Mail[];
};

/** 送信せずにメモリに保存する。テスト用 */
export const memoryMailer = (): MemoryMailer => {
	const sent: Mail[] = [];
	return {
		sent,
		send: async (mail) => {
			sent.push({ ...mail });
		},
	};
};
