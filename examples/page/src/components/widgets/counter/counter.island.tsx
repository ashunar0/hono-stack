import { signal } from "hono/jsx/signal";
import type { Start } from "@ashunar0/hono-stack-page";
import "./counter.css";

// 急がない部品なので、ブラウザが手すきになってから起動する
export const start: Start = "idle";

/** 押した回数を数える。 */
export default function Counter({ initial }: { initial: number }) {
  const count = signal(initial);
  return (
    <p class="counter">
      <button type="button" onClick={() => count.value++}>
        count.value++
      </button>{" "}
      <output>{count}</output>
    </p>
  );
}
