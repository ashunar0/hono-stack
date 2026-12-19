import type { AddressInfo } from "node:net";
import PostalMime from "postal-mime";
import { SMTPServer } from "smtp-server";
import type { SMTPServerOptions } from "smtp-server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { smtpMailer } from "../src/smtp";

const from = { email: "noreply@example.com", name: "差出人" };
const mail = { to: "a@example.com", subject: "承認されました", text: "1 行目\n2 行目" };

let server: SMTPServer | undefined;

/** 受信したメールを配列に保存する SMTP サーバーを起動する */
const listen = async (options: SMTPServerOptions) => {
	const received: string[] = [];
	const current = new SMTPServer({
		...options,
		onData: (stream, _session, callback) => {
			const chunks: Buffer[] = [];
			stream.on("data", (chunk: Buffer) => chunks.push(chunk));
			stream.on("end", () => {
				received.push(Buffer.concat(chunks).toString());
				callback();
			});
		},
	});
	// 接続の失敗を確かめるテストで、サーバー側のエラーによってプロセスが終了しないようにする
	current.on("error", () => {});
	await new Promise<void>((resolve) => current.listen(0, "127.0.0.1", () => resolve()));
	server = current;
	return { port: (current.server.address() as AddressInfo).port, received };
};

afterEach(async () => {
	vi.unstubAllEnvs();
	const current = server;
	server = undefined;
	if (current) await new Promise<void>((resolve) => current.close(() => resolve()));
});

describe("smtpMailer", () => {
	it("認証なしのサーバーに送信する", async () => {
		const { port, received } = await listen({ authOptional: true, disabledCommands: ["STARTTLS"] });
		await smtpMailer({ host: "127.0.0.1", port, from }).send({ ...mail, html: "<p>本文</p>" });

		expect(received).toHaveLength(1);
		const parsed = await PostalMime.parse(received[0]!);
		expect(parsed.from).toMatchObject({ name: "差出人", address: "noreply@example.com" });
		expect(parsed.to).toMatchObject([{ address: "a@example.com" }]);
		expect(parsed.subject).toBe("承認されました");
		expect(parsed.text?.trim()).toBe("1 行目\n2 行目");
		expect(parsed.html?.trim()).toBe("<p>本文</p>");
	});

	it("html を省略すると、プレーンテキストだけのメールになる", async () => {
		const { port, received } = await listen({ authOptional: true, disabledCommands: ["STARTTLS"] });
		await smtpMailer({ host: "127.0.0.1", port, from: "noreply@example.com" }).send(mail);
		expect(received[0]).toMatch(/^Content-Type: text\/plain/m);
		expect(received[0]).not.toContain("text/html");
	});

	it("TLS に切り替えてから認証する", async () => {
		// smtp-server に付属の自己署名証明書を受け入れる
		vi.stubEnv("NODE_TLS_REJECT_UNAUTHORIZED", "0");
		const logins: unknown[] = [];
		const { port, received } = await listen({
			onAuth: (auth, session, callback) => {
				logins.push({ user: auth.username, pass: auth.password, secure: session.secure });
				callback(null, { user: auth.username });
			},
		});
		await smtpMailer({ host: "127.0.0.1", port, user: "u", pass: "p", from }).send(mail);
		expect(logins).toEqual([{ user: "u", pass: "p", secure: true }]);
		expect(received).toHaveLength(1);
	});

	it("サーバーが TLS に対応していなければ、パスワードを送らずに例外を投げる", async () => {
		const onAuth = vi.fn<NonNullable<SMTPServerOptions["onAuth"]>>((_auth, _session, callback) =>
			callback(null, { user: "u" }),
		);
		const { port, received } = await listen({
			disabledCommands: ["STARTTLS"],
			allowInsecureAuth: true,
			onAuth,
		});
		await expect(
			smtpMailer({ host: "127.0.0.1", port, user: "u", pass: "p", from }).send(mail),
		).rejects.toThrow();
		expect(onAuth).not.toHaveBeenCalled();
		expect(received).toEqual([]);
	});

	it("サーバーが受け付けなければ例外を投げる", async () => {
		const { port } = await listen({
			authOptional: true,
			disabledCommands: ["STARTTLS"],
			onRcptTo: (_address, _session, callback) => callback(new Error("no such user")),
		});
		await expect(smtpMailer({ host: "127.0.0.1", port, from }).send(mail)).rejects.toThrow("no such user");
	});
});
