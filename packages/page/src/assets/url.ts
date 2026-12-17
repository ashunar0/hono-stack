import { builtUrl } from "./name";

/**
 * ページから読む CSS と JS の URL。開発中は Vite が変換したものを、ビルドしたあとは書き出したものを指す。
 * path は vite.config.ts の honoPage の assets に書いたものと同じ形（ルートからのパス）で渡す。
 */
export function assetUrl(path: string): string {
  return import.meta.env.DEV ? "/" + path : builtUrl(path);
}
