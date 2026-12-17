import { CodeBlock } from "@/components/shared/code-block";
import { Message } from "@/components/shared/message";
import type { LessonMeta } from "@/features/lessons/type";

export const meta: LessonMeta = {
  title: "JSX で HTML を書く",
  description: "Hono JSX で、サーバー側の部品を作ります。",
  order: 1,
};

export default function Content() {
  return (
    <>
      <p>
        Hono JSX の部品は、<strong>HTML を返す関数</strong>です。サーバーで実行され、ブラウザには HTML だけが届きます。
      </p>
      <CodeBlock>
        <code>{"const Hello = ({ name }) => <p>こんにちは、{name}さん</p>;"}</code>
      </CodeBlock>
      <Message title="このページには島がない">
        <p>届く JavaScript は、島を探すための小さなスクリプトだけです。</p>
      </Message>
      <p>
        <a href="/workspace/button">ワークスペースで練習する</a>
      </p>
    </>
  );
}
