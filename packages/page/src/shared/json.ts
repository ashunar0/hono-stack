/**
 * ブラウザに渡す props を JSON の文字列にする・戻す。島と React の画面の両方が使う。
 *
 * JSON にしても失われない値と Date だけを通す。関数や Map が黙って消えると、ブラウザで初めて壊れるため。
 * Date は `{ "$date": ISO 8601 の文字列 }` にして埋め、ブラウザで Date に戻す。
 */

const DATE_KEY = "$date";

/** サーバーで、props を確かめて JSON の文字列にする。渡せない値があれば、場所を添えて止める。 */
export function stringifyJson(value: unknown, path: string): string {
  return JSON.stringify(encode(value, path));
}

/** ブラウザで、stringifyJson が作った文字列を戻す。`{ "$date": ... }` は Date になる。 */
export function parseJson<T>(text: string): T {
  return JSON.parse(text, (_key, value: unknown) => (isEncodedDate(value) ? new Date(value[DATE_KEY]) : value));
}

function encode(value: unknown, path: string): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error(`Invalid Date はブラウザに渡せない: ${path}`);
    return { [DATE_KEY]: value.toISOString() };
  }
  if (Array.isArray(value)) return value.map((v, i) => encode(v, `${path}[${i}]`));
  if (typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    // ブラウザで Date と区別できなくなるので、同じ名前のキーは使わせない
    if (DATE_KEY in value) throw new Error(`キー "${DATE_KEY}" は Date の受け渡しに使うので、props には使えない: ${path}`);
    return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, encode(v, `${path}.${key}`)]));
  }
  throw new Error(`ブラウザに渡せるのは JSON にできる値と Date だけ: ${path}`);
}

function isEncodedDate(value: unknown): value is { [DATE_KEY]: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length === 1 && keys[0] === DATE_KEY && typeof (value as Record<string, unknown>)[DATE_KEY] === "string";
}
