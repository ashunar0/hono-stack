import type { Files } from "@/features/handson/type";

/** 3 つのファイルを、プレビューに表示する 1 つの HTML にまとめる。 */
export function toDocument({ html, css, js }: Files): string {
  // コードの中の </script> で、script 要素が途中で終わらないようにする
  const script = js.replaceAll("</script", "<\\/script");
  return `<!doctype html><style>${css}</style>${html}<script>${script}</script>`;
}
