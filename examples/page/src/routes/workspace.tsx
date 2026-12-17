import { Hono } from "hono";
import { ssgParams } from "hono/ssg";
import { Workspace } from "@/components/screens/workspace";
import { findHandson, getHandsonList } from "@/features/handson/queries";

const workspacePages = ssgParams(() => getHandsonList().map(({ slug }) => ({ slug })));

export const workspaceRoute = new Hono()
  // ワークスペース
  .get("/:slug", workspacePages, (c) => {
    const slug = c.req.param("slug");

    const handson = findHandson(slug);
    if (!handson) return c.notFound();

    return c.render(<Workspace handson={handson} />, { title: handson.title });
  });
