import type { Mail, MailAddress, Mailer } from "./types";

/**
 * `send_email` のバインディング（`SendEmail`）のうち、使う部分だけの型。
 * 利用側に Cloudflare の型定義がなくても型チェックが通るように、ここで定義する
 */
export type CloudflareEmailBinding = {
	send: (message: Mail & { from: string | MailAddress }) => Promise<unknown>;
};

/** Cloudflare Email Sending で送信する */
export const cloudflareMailer = (
	binding: CloudflareEmailBinding,
	options: { from: string | MailAddress },
): Mailer => ({
	send: async ({ to, subject, text, html }) => {
		await binding.send({
			from: options.from,
			to,
			subject,
			text,
			...(html !== undefined && { html }),
		});
	},
});
