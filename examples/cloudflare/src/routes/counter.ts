import { Hono } from "hono";
import { counter } from "@/features/counter/queries";

export const counterRoute = new Hono()
  .get("/:name", async (c) => c.json({ count: await counter(c.req.param("name")).value() }))
  .post("/:name", async (c) => c.json({ count: await counter(c.req.param("name")).increment() }));
