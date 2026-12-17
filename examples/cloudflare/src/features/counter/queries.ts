import { env } from "cloudflare:workers";
import type { Counter } from "./counter";

/**
 * 数え上げの Durable Object。名前ごとに 1 つ。
 * cloudflare.config.ts の entrypoint はパスで書くので、生成される Env の型からはクラスがわからない。ここで型を付ける
 */
export const counter = (name: string) => (env.COUNTER as DurableObjectNamespace<Counter>).getByName(name);
