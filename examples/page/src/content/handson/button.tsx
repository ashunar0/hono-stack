import { CodeBlock } from "@/components/shared/code-block";
import { Message } from "@/components/shared/message";
import type { Handson } from "@/features/handson/type";

export const button: Handson = {
  slug: "button",
  title: "ボタンで文字を変える",
  files: {
    html: `<p id="text">こんにちは</p>\n<button id="button">変更</button>`,
    css: `button { font-size: 1rem; }`,
    js: `const text = document.querySelector("#text");\n`,
  },
  Content: () => (
    <>
      <ol>
        <li>
          <code>script.js</code> で、ボタンを <code>querySelector</code> で取得します
        </li>
        <li>
          <code>addEventListener</code> で、<strong>クリックされたときの処理</strong>を書きます
        </li>
      </ol>
      <CodeBlock>
        <code>{'button.addEventListener("click", () => {\n  text.textContent = "変わりました";\n});'}</code>
      </CodeBlock>
      <Message title="動作の確認">
        <p>コードを編集すると、プレビューに反映されます。</p>
      </Message>
    </>
  ),
};
