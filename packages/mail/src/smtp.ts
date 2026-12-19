import { createTransport } from "nodemailer";
import type { MailAddress, Mailer } from "./types";

export type SmtpOptions = {
	host: string;
	/** デフォルトは 587。465 の場合は、接続の開始時から TLS を使う */
	port?: number;
	/** 認証が不要なサーバー（手元の Mailpit など）では、`user` と `pass` を省略する */
	user?: string;
	pass?: string;
	from: string | MailAddress;
};

/** SMTP で送信する。nodemailer を使うので、Node.js 専用 */
export const smtpMailer = ({ host, port = 587, user, pass, from }: SmtpOptions): Mailer => {
	const hasAuth = user !== undefined || pass !== undefined;
	const transport = createTransport({
		host,
		port,
		// 認証する場合は TLS を必須にする。nodemailer のデフォルトでは、
		// サーバーが STARTTLS に対応していないと、パスワードを平文で送信する
		...(hasAuth && { auth: { user: user ?? "", pass: pass ?? "" }, requireTLS: true }),
	});
	const sender = typeof from === "string" ? from : { name: from.name, address: from.email };

	return {
		send: async ({ to, subject, text, html }) => {
			await transport.sendMail({ from: sender, to, subject, text, html });
		},
	};
};
