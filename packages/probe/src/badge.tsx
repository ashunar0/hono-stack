/** @jsxImportSource hono/jsx */
import type { Child } from "hono/jsx";

export function Badge({ children }: { children: Child }) {
  return <span data-scope="probe-badge">{children}</span>;
}
