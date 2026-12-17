import { CodeBlock } from "@/components/shared/code-block";
import { Message } from "@/components/shared/message";
import Counter from "@/components/widgets/counter/counter.island";
import Quiz from "@/components/widgets/quiz/quiz.island";
import Score from "@/components/widgets/quiz/score.island";
import type { LessonMeta } from "@/features/lessons/type";

export const meta: LessonMeta = {
  title: "signal で状態を持つ",
  description: "変わる値を signal に入れて、画面に反映します。",
  order: 2,
};

export default function Content() {
  return (
    <>
      <p>
        <code>signal</code> は、<strong>変わる値</strong>を入れておく箱です。値は <code>.value</code> で読み書きします。
      </p>
      <CodeBlock>
        <code>{"const count = signal(0);\ncount.value++;"}</code>
      </CodeBlock>
      <Counter initial={0} />
      <Message title="部品の外にも置ける">
        <p>
          別のファイルに置いた signal は、複数の島から <strong>import するだけ</strong>で共有できます。
        </p>
        <ul>
          <li>専用の仕組みは要りません</li>
          <li>値が変わると、使っている所が更新されます</li>
        </ul>
      </Message>

      <h2>理解度チェック</h2>
      <Quiz
        question="count の値を 1 増やす書き方はどれ？"
        choices={["count++", "count.value++", "signal(count + 1)"]}
        answer={1}
      />
      <Quiz question="2 つの島で signal を共有するには？" choices={["同じ signal を import する", "props で渡す"]} answer={0} />
      <Score total={2} />
    </>
  );
}
