import type { FC } from "hono/jsx";

/** 教材のファイル（src/content/lessons/*.tsx）の先頭に書く `export const meta`。 */
export type LessonMeta = {
  title: string;
  description: string;
  /** 一覧に並べる順番。 */
  order: number;
};

export type Lesson = LessonMeta & {
  /** ファイル名。そのまま URL になる。 */
  slug: string;
  Content: FC;
};
