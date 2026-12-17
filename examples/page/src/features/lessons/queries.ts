import type { FC } from "hono/jsx";
import type { Lesson, LessonMeta } from "./type";

const modules = import.meta.glob<{ meta: LessonMeta; default: FC }>("/src/content/lessons/*.tsx", { eager: true });

const lessons: Lesson[] = Object.entries(modules)
  .map(([path, { meta, default: Content }]) => ({
    ...meta,
    slug: path.split("/").at(-1)!.replace(/\.tsx$/, ""),
    Content,
  }))
  .sort((a, b) => a.order - b.order);

/** 教材を並び順で返す。 */
export function getLessons(): Lesson[] {
  return lessons;
}

export function findLesson(slug: string): Lesson | undefined {
  return lessons.find((lesson) => lesson.slug === slug);
}
