import type { PropsWithChildren } from "hono/jsx";
import "./code-block.css";

/** 教材のコードブロック。Markdown の ``` で書いたものが、すべてここを通る。 */
export function CodeBlock({ children }: PropsWithChildren) {
  return (
    <figure class="code-block">
      <pre>{children}</pre>
    </figure>
  );
}
