import { computed } from "hono/jsx/signal";
import type { Start } from "@ashunar0/hono-stack-page";
import type { ScoreProps } from "./type";
import { solved } from "./solved";

export const start: Start = "visible";

/** ページ内の理解度チェックの正解数。 */
export default function Score({ total }: ScoreProps) {
  const count = computed(() => solved.value.length);
  return (
    <p class="score">
      正解数: {count} / {total}
    </p>
  );
}
