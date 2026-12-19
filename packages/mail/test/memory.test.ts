import { expect, it } from "vitest";
import { memoryMailer } from "../src/index";

it("送信したメールを古い順に保存する", async () => {
	const mailer = memoryMailer();
	const first = { to: "a@example.com", subject: "1", text: "本文" };
	const second = { to: "b@example.com", subject: "2", text: "本文", html: "<p>本文</p>" };
	await mailer.send(first);
	await mailer.send(second);
	expect(mailer.sent).toEqual([first, second]);
});

it("メモリは mailer ごとに分かれている", async () => {
	const mailer = memoryMailer();
	await mailer.send({ to: "a@example.com", subject: "1", text: "本文" });
	expect(memoryMailer().sent).toEqual([]);
});
