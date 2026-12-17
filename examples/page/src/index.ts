import { Hono } from "hono";
import { brokenRoute } from "@/routes/broken";
import { lessonsRoute } from "@/routes/lessons";
import { profileRoute } from "@/routes/profile";
import { renderer } from "@/routes/renderer";
import { workspaceRoute } from "@/routes/workspace";

const app = new Hono()
  .use(renderer)
  .route("/", lessonsRoute)
  .route("/workspace", workspaceRoute)
  .route("/me", profileRoute);

// 描画に失敗したページでビルドが止まるかを確かめるときだけ足す（VITE_BROKEN_PAGE=1 vp build）
if (import.meta.env.VITE_BROKEN_PAGE) app.route("/broken", brokenRoute);

export default app;
