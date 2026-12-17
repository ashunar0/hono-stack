import { assetUrl, ReactScreen } from "@ashunar0/hono-stack-page";
import { Hono } from "hono";
import { EDITOR_ID, type EditorProps } from "@/apps/editor/props";
import Counter from "@/components/widgets/counter/counter.island";
import { getLesson, lessonSlugs } from "@/content/lessons";
import { counter } from "@/features/counter/queries";

export const pagesRoute = new Hono()
  .get("/", (c) =>
    c.render(
      <>
        <h1>Cloudflare の見本</h1>
        <ul class="links">
          {lessonSlugs().map((slug) => (
            <li>
              <a href={`/lessons/${slug}`}>教材: {slug}</a>
            </li>
          ))}
          <li>
            <a href="/counter">島と Durable Object</a>
          </li>
          <li>
            <a href="/editor">React の画面</a>
          </li>
        </ul>
      </>,
      { title: "Cloudflare の見本" },
    ),
  )
  .get("/lessons/:slug", async (c) => {
    const lesson = await getLesson(c.req.param("slug"));
    if (!lesson) return c.notFound();
    const { Content } = lesson;
    return c.render(
      <article>
        <h1>{lesson.meta.title}</h1>
        <nav class="toc">
          <ul>
            {lesson.headings.map((h) => (
              <li>
                <a href={`#${h.slug}`}>{h.text}</a>
              </li>
            ))}
          </ul>
        </nav>
        <Content />
      </article>,
      { title: lesson.meta.title },
    );
  })
  .get("/counter", async (c) =>
    c.render(
      <>
        <h1>島と Durable Object</h1>
        <Counter name="page" initial={await counter("page").value()} />
      </>,
      { title: "島と Durable Object" },
    ),
  )
  .get("/editor", (c) =>
    c.render(
      <>
        <h1>React の画面</h1>
        {/* 高さが決まった flex の中に置く。React の画面（.editor）は、この枠の子として高さに収まる */}
        <div class="frame">
          <ReactScreen<EditorProps>
            id={EDITOR_ID}
            props={{ text: "こんにちは" }}
            src={assetUrl("src/apps/editor/editor.tsx")}
            css
          >
            <p class="steps">文字を書き換えると、下に文字数が出る。</p>
          </ReactScreen>
        </div>
      </>,
      { title: "React の画面" },
    ),
  );
