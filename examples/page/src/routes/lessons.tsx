import { Hono } from "hono";
import { ssgParams } from "hono/ssg";
import { LessonDetail } from "@/components/screens/lesson-detail";
import { LessonList } from "@/components/screens/lesson-list";
import { findLesson, getLessons } from "@/features/lessons/queries";

const lessonPages = ssgParams(() => getLessons().map(({ slug }) => ({ slug })));

export const lessonsRoute = new Hono()
  // 一覧
  .get("/", (c) => {
    const lessons = getLessons();

    return c.render(<LessonList lessons={lessons} />, { title: "教材一覧" });
  })
  // 教材
  .get("/lessons/:slug", lessonPages, (c) => {
    const slug = c.req.param("slug");

    const lesson = findLesson(slug);
    if (!lesson) return c.notFound();

    return c.render(<LessonDetail lesson={lesson} />, { title: lesson.title });
  });
