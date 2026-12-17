import type { FC } from "hono/jsx";

/** エディタで編集するコード。 */
export type Files = { html: string; css: string; js: string };

export type Handson = {
  /** そのまま URL になる。 */
  slug: string;
  title: string;
  /** 最初からエディタに入っているコード。 */
  files: Files;
  /** 手順。 */
  Content: FC;
};
