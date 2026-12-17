import { Hono } from "hono";

/** 描画に失敗するページ。ビルドが止まることを確かめるためだけにある。 */
export const brokenRoute = new Hono().get("/", () => {
  throw new Error("わざと失敗するページ");
});
