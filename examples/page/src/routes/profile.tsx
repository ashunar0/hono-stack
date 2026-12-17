import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { csrf } from "hono/csrf";
import { disableSSG } from "hono/ssg";
import { Profile } from "@/components/screens/profile";
import { NAME_MAX_LENGTH, parseName } from "@/features/profile/schema";

const COOKIE = "name";
const title = "プロフィール";

export const profileRoute = new Hono()
  // プロフィール。見る人によって中身が変わるので、書き出さずにリクエストごとに描く
  .get("/", disableSSG(), (c) => {
    const name = getCookie(c, COOKIE);

    c.header("Cache-Control", "private, no-store");
    return c.render(<Profile name={name} />, { title });
  })
  // 名前の保存
  .post("/", csrf(), async (c) => {
    const name = parseName((await c.req.parseBody()).name);

    if (name === undefined) {
      const error = `名前は1〜${NAME_MAX_LENGTH}文字で入力してください`;
      c.status(400);
      return c.render(<Profile name={getCookie(c, COOKIE)} error={error} />, { title });
    }

    setCookie(c, COOKIE, name, {
      httpOnly: true,
      sameSite: "Lax",
      // ローカルの http では、Secure を付けると保存されないブラウザがある
      secure: new URL(c.req.url).protocol === "https:",
      maxAge: 60 * 60 * 24 * 30,
    });
    return c.redirect("/me", 303);
  });
