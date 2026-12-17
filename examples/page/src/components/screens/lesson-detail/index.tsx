import type { Lesson } from "@/features/lessons/type";

export function LessonDetail({ lesson }: { lesson: Lesson }) {
  return (
    <article>
      <h1>{lesson.title}</h1>
      <lesson.Content />
    </article>
  );
}
