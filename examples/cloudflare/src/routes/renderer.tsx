import { assetUrl, Styles, ViteClient } from "@ashunar0/hono-stack-page";
import { jsxRenderer } from "hono/jsx-renderer";

declare module "hono" {
  interface ContextRenderer {
    (content: string | Promise<string>, meta: { title: string }): Response | Promise<Response>;
  }
}

/** 画面を共通の枠で包む。 */
export const renderer = jsxRenderer(({ children, title }) => (
  <html lang="ja">
    <head>
      <meta charset="utf-8" />
      <title>{title}</title>
      {/* HTML は Worker が作るので、Vite が HMR の client を差し込まない。無いと再読み込みの知らせが届かない */}
      <ViteClient />
      <Styles />
      <link rel="stylesheet" href={assetUrl("src/styles.css")} />
      <script type="module" src={assetUrl("src/client.ts")} />
    </head>
    <body>
      <main>{children}</main>
    </body>
  </html>
));
