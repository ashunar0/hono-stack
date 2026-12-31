import type { Lesson } from "@/features/lessons/type";
import "./lesson-list.css";

export function LessonList({ lessons }: { lessons: Lesson[] }) {
  return (
    <>
      <h1>教材一覧</h1>
      <ol class="lesson-list">
        {lessons.map((lesson) => (
          <li>
            <a href={`/lessons/${lesson.slug}`}>{lesson.title}</a>
            <p>{lesson.description}</p>
          </li>
        ))}
      </ol>
    </>
  );
}
