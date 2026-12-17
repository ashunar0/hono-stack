/**
 * ページから読む CSS と JS の URL。開発中は Vite が変換したものを、ビルドしたあとは書き出したものを指す。
 * path は vite.config.ts の honoPage の assets に書いたものと同じ形（ルートからのパス）で渡す。
 */
export function assetUrl(path: string): string {
  if (import.meta.env.DEV) return "/" + path;
  // plugin.js の builtUrl と同じ名前にする。`src/client.ts` → `/assets/client.js`
  return "/assets/" + path.split("/").at(-1)!.replace(/\.(tsx?|jsx?|mts|mjs)$/, ".js");
}
