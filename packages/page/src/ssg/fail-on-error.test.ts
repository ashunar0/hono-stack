import { describe, expect, test } from "vite-plus/test";
import type { AfterResponseHook } from "hono/ssg";
import { failOnError } from "./fail-on-error.js";

const hook = (status: number) =>
  (failOnError.afterResponseHook as AfterResponseHook)(new Response("", { status }));

describe("failOnError", () => {
  test("500 ならビルドを止める", () => {
    expect(() => hook(500)).toThrow("描画に失敗したページがある");
  });

  test("200 と 404 はそのまま通す", () => {
    expect((hook(200) as Response).status).toBe(200);
    expect((hook(404) as Response).status).toBe(404);
  });
});
