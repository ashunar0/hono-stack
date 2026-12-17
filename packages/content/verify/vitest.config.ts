import { defineConfig } from "vitest/config";

// Astro 版との突き合わせ。手元にある ashunar0-site-hono と ashunar0-content を読むので、通常のテストとは分ける
export default defineConfig({
	test: { include: ["verify/**/*.test.ts"], testTimeout: 60_000 },
});
