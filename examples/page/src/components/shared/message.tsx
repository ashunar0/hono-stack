import type { PropsWithChildren } from "hono/jsx";
import styles from "./message.module.css";

export function Message({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <aside class={styles.message}>
      <strong>{title}</strong>
      {children}
    </aside>
  );
}
