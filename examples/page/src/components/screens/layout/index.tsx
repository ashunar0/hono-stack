import type { PropsWithChildren } from "hono/jsx";
import { assetUrl, Styles } from "@ashunar0/hono-stack-page";

/** 画面ごとに変わる head の中身。 */
export type PageMeta = { title: string };

export function Layout({ title, children }: PropsWithChildren<PageMeta>) {
  return (
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width" />
        <title>{title}</title>
        <Styles />
        <link rel="stylesheet" href={assetUrl("src/styles.css")} />
        <script type="module" src={assetUrl("src/client.ts")} />
      </head>
      <body>
        <header>
          <a href="/">Hono 教材</a> <a href="/me">プロフィール</a>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
