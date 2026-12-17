import { mountReactScreen, ServerHtml } from "@ashunar0/hono-stack-page/react";
import { useState } from "react";
import { EDITOR_ID, type EditorProps } from "./props";
import "./editor.css";

function Editor({ text, steps }: EditorProps & { steps: DocumentFragment }) {
  const [value, setValue] = useState(text);
  return (
    <div className="editor">
      <ServerHtml html={steps} />
      <textarea value={value} onChange={(e) => setValue(e.target.value)} />
      <output>{value.length} 文字</output>
    </div>
  );
}

mountReactScreen<EditorProps>(EDITOR_ID, (props, html) => <Editor {...props} steps={html} />);
