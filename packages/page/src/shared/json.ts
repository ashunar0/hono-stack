/**
 * JSON にしても失われない値だけを通す。関数や Date が黙って消えると、ブラウザで初めて壊れるため。
 * 島と React の画面の両方が、ブラウザに渡す props をこれで確かめる。
 */
export function assertJson(value: unknown, path: string): void {
  if (value === null || value === undefined) return;
  if (typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number" && Number.isFinite(value)) return;
  if (Array.isArray(value)) return value.forEach((v, i) => assertJson(v, `${path}[${i}]`));
  if (typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    for (const [key, v] of Object.entries(value)) assertJson(v, `${path}.${key}`);
    return;
  }
  throw new Error(`ブラウザに渡せるのは JSON にできる値だけ: ${path}`);
}
