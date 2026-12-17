/** JS として書き出す拡張子。それ以外（.css）はそのままの拡張子で書き出す。 */
const SCRIPT = /\.(tsx?|jsx?|mts|mjs)$/;

/** ビルドしたあとの URL。`src/client.ts` → `/assets/client.js`。plugin.ts の書き出し名と揃える。 */
export function builtUrl(path: string): string {
  const file = path.split("/").at(-1)!;
  return "/assets/" + file.replace(SCRIPT, ".js");
}
