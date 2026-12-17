import type { PropsWithChildren } from "hono/jsx";

export function Message({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <aside class="message">
      <strong>{title}</strong>
      {children}
    </aside>
  );
}
