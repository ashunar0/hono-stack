import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { mailInbox } from "../src/inbox";
import { memoryMailer } from "../src/index";
import type { Mail } from "../src/index";

const open = async (mails: Mail[], path = "/_mail") => {
	const mailer = memoryMailer();
	const app = new Hono().route("/_mail", mailInbox(mailer));
	// 画面を追加したあとに送信したメールも表示される
	for (const mail of mails) await mailer.send(mail);
	const res = await app.request(path);
	return { status: res.status, body: await res.text() };
};

const first = { to: "a@example.com", subject: "1 通目", text: "本文" };
const second = { to: "b@example.com", subject: "2 通目", text: "本文" };

describe("mailInbox", () => {
	it("メールがなければ、その旨を表示する", async () => {
		const { status, body } = await open([]);
		expect(status).toBe(200);
		expect(body).toMatch(/^<!doctype html><html/);
		expect(body).toContain("メールはありません");
	});

	it("新しい順に並べる", async () => {
		const { body } = await open([first, second]);
		expect([...body.matchAll(/href="(\?id=\d)"[^>]*>([^<]+)/g)].map((m) => [m[1], m[2]])).toEqual([
			["?id=1", "2 通目"],
			["?id=0", "1 通目"],
		]);
	});

	it("プレーンテキストの URL をリンクにする", async () => {
		const text = "次の URL を開いてください。\nhttps://example.com/reset?token=a_b&x=1\n（https://example.com/help）。";
		const { body } = await open([{ ...first, text }], "/_mail?id=0");
		expect(body).toContain('<a href="https://example.com/reset?token=a_b&amp;x=1"');
		expect(body).toContain('<a href="https://example.com/help"');
	});

	it("HTML の本文は、スクリプトを実行できない iframe に表示する", async () => {
		const { body } = await open([{ ...first, html: '<p>本文</p><script>alert("x")</script>' }], "/_mail?id=0");
		expect(body).toContain('sandbox="allow-popups allow-popups-to-escape-sandbox"');
		expect(body).not.toContain("<script>");
	});

	it("件名、宛先、本文の HTML をエスケープする", async () => {
		const x = "<img src=x onerror=alert(1)>";
		const { body } = await open([{ to: x, subject: x, text: x }], "/_mail?id=0");
		expect(body).not.toContain("<img");
	});

	it("存在しないメールは 404 を返す", async () => {
		const { status, body } = await open([first], "/_mail?id=9");
		expect(status).toBe(404);
		expect(body).toContain("メールが見つかりません");
	});
});
