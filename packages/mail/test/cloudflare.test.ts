import type { SendEmail } from "@cloudflare/workers-types";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { cloudflareMailer } from "../src/index";
import type { CloudflareEmailBinding } from "../src/index";

const from = { email: "noreply@example.com", name: "差出人" };
const mail = { to: "a@example.com", subject: "件名", text: "本文" };

describe("cloudflareMailer", () => {
	it("Cloudflare の SendEmail をそのまま渡せる", () => {
		expectTypeOf<SendEmail>().toExtend<CloudflareEmailBinding>();
	});

	it("差出人を付けて送信する", async () => {
		const send = vi.fn(async () => ({ messageId: "1" }));
		await cloudflareMailer({ send }, { from }).send({ ...mail, html: "<p>本文</p>" });
		expect(send).toHaveBeenCalledExactlyOnceWith({ from, ...mail, html: "<p>本文</p>" });
	});

	it("html を省略すると、text だけを渡す", async () => {
		const send = vi.fn(async (_: object) => ({ messageId: "1" }));
		await cloudflareMailer({ send }, { from }).send(mail);
		expect(send.mock.calls[0]?.[0]).toStrictEqual({ from, ...mail });
	});

	it("送信に失敗したら例外を投げる", async () => {
		const send = async () => {
			throw new Error("E_SENDER_NOT_VERIFIED");
		};
		await expect(cloudflareMailer({ send }, { from }).send(mail)).rejects.toThrow("E_SENDER_NOT_VERIFIED");
	});
});
