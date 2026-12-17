import { describe, expect, test } from "vite-plus/test";
import { assertJson } from "./json";

describe("assertJson", () => {
  test("JSON にできる値は通す", () => {
    expect(() => assertJson({ a: [1, "x", true, null, { b: undefined }] }, "p")).not.toThrow();
  });

  test.each([
    ["関数", { f: () => 1 }, "p.f"],
    ["Date", { d: new Date() }, "p.d"],
    ["NaN", [1, Number.NaN], "p[1]"],
    ["Map", { m: new Map() }, "p.m"],
  ])("%s は場所を添えて止める", (_, value, path) => {
    expect(() => assertJson(value, "p")).toThrow(path);
  });
});
