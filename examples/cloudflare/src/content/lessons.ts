import { type MdxModule, readMdxModule } from "@ashunar0/hono-stack-content";
import type { MdxContent } from "@ashunar0/hono-stack-content/hono";
import * as v from "valibot";

/** 教材の MDX（プロジェクトの外の cloudflare-content/lessons）。本文は開いたときに読む。 */
const modules = import.meta.glob<MdxModule<MdxContent>>("@content/lessons/*.mdx");

const Meta = v.object({ title: v.string() });

const bySlug = new Map(Object.entries(modules).map(([path, load]) => [path.split("/").at(-1)!.replace(/\.mdx$/, ""), { path, load }]));

export const lessonSlugs = () => [...bySlug.keys()];

export async function getLesson(slug: string) {
  const entry = bySlug.get(slug);
  if (!entry) return undefined;
  return readMdxModule(entry.path, await entry.load(), Meta);
}
