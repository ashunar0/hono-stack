import { Hono } from "hono";
import { counterRoute } from "@/routes/counter";
import { pagesRoute } from "@/routes/pages";
import { renderer } from "@/routes/renderer";

/**
 * Worker の入口（cloudflare.config.ts の entrypoint）。Hono のアプリを default export し、
 * Durable Object のクラスを named export する。
 */
const app = new Hono().route("/api/counter", counterRoute).use(renderer).route("/", pagesRoute);

export { Counter } from "@/features/counter/counter";

export default app;
