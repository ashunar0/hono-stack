/**
 * ページで使うコンポーネントが import した CSS を読み込む。レイアウトの `<head>` に置く。
 * vite.config.ts の honoPage に `collectCss: true` を書くと、プラグインが runtime.ts に差し替える。
 */
export function Styles(_: { /** CSP の nonce。HTML に埋め込む `<style>` に付ける。 */ nonce?: string }): any {
  throw new Error("Styles を使うには、vite.config.ts の honoPage に collectCss: true を指定する");
}
