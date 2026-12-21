import { describe, expect, test } from "vite-plus/test";
import { parseJson, stringifyJson } from "./json";

const roundTrip = (value: unknown) => parseJson(stringifyJson(value, "p"));

describe("stringifyJson と parseJson", () => {
  test("JSON にできる値はそのまま戻る", () => {
    expect(roundTrip({ a: [1, "x", true, null, { b: undefined }] })).toEqual({ a: [1, "x", true, null, {}] });
  });

  test("Date は { $date: ISO 文字列 } にして埋め、Date に戻る", () => {
    const at = new Date("2026-12-21T09:30:00.000+09:00");
    expect(stringifyJson({ at }, "p")).toBe('{"at":{"$date":"2026-12-21T00:30:00.000Z"}}');
    expect(roundTrip({ at })).toEqual({ at });
  });

  test("配列やオブジェクトの中の Date も戻る", () => {
    const a = new Date("2026-01-01T00:00:00.000Z");
    const b = new Date("2026-02-01T00:00:00.000Z");
    const value = { events: [{ at: a, tags: ["x"] }, { at: b }], range: { from: a, to: b } };
    const back = roundTrip(value) as typeof value;
    expect(back).toEqual(value);
    expect(back.events[0]!.at).toBeInstanceOf(Date);
  });

  test("ISO の形の文字列は Date にしない", () => {
    expect(roundTrip({ s: "2026-12-21T00:00:00.000Z" })).toEqual({ s: "2026-12-21T00:00:00.000Z" });
  });

  test.each([
    ["関数", { f: () => 1 }, "p.f"],
    ["NaN", [1, Number.NaN], "p[1]"],
    ["Map", { m: new Map() }, "p.m"],
    ["Invalid Date", { d: new Date("x") }, "Invalid Date はブラウザに渡せない: p.d"],
    ["$date というキーを持つオブジェクト", { o: { $date: "2026-12-21" } }, 'キー "$date" は Date の受け渡しに使うので、props には使えない: p.o'],
    ["$date と別のキーを持つオブジェクト", [{ $date: 1, x: 2 }], "p[0]"],
  ])("%s は場所を添えて止める", (_, value, message) => {
    expect(() => stringifyJson(value, "p")).toThrow(message);
  });

  test("parseJson は { $date: 文字列 } だけのオブジェクトを Date にする", () => {
    expect(parseJson('{"a":{"$date":"2026-12-21T00:00:00.000Z","x":1},"b":{"$date":1}}')).toEqual({
      a: { $date: "2026-12-21T00:00:00.000Z", x: 1 },
      b: { $date: 1 },
    });
  });
});
