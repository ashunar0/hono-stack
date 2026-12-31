import { computed, signal } from "hono/jsx/signal";
import type { QuizProps } from "./type";
import { solved } from "./solved";
import "./quiz.css";

/** 理解度チェック。選択すると、その場で正誤を表示する。 */
export default function Quiz({ question, choices, answer }: QuizProps) {
  const selected = signal<number | null>(null);
  const result = computed(() => {
    if (selected.value === null) return "";
    return selected.value === answer ? "正解です" : "不正解です";
  });

  const select = (index: number) => {
    selected.value = index;
    const others = solved.value.filter((q) => q !== question);
    solved.value = index === answer ? [...others, question] : others;
  };

  return (
    <section class="quiz">
      <p>{question}</p>
      {choices.map((choice, index) => (
        <button type="button" onClick={() => select(index)}>
          {choice}
        </button>
      ))}
      <output>{result}</output>
    </section>
  );
}
