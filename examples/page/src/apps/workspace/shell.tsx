import { ServerHtml } from "@ashunar0/hono-stack-page/react";
import { useState } from "react";
import type { Files } from "@/features/handson/type";
import { toDocument } from "./lib/to-document";
import type { WorkspaceProps } from "./props";

const TABS: { key: keyof Files; label: string }[] = [
  { key: "html", label: "index.html" },
  { key: "css", label: "style.css" },
  { key: "js", label: "script.js" },
];

export function Shell({ files: initialFiles, handson }: WorkspaceProps & { handson: DocumentFragment }) {
  const [files, setFiles] = useState(initialFiles);
  const [active, setActive] = useState<keyof Files>("html");
  const activeLabel = TABS.find(({ key }) => key === active)!.label;

  return (
    <div className="workspace">
      <section aria-label="手順">
        <ServerHtml html={handson} />
      </section>

      <section className="editor" aria-label="エディタ">
        {TABS.map(({ key, label }) => (
          <button key={key} type="button" aria-pressed={key === active} onClick={() => setActive(key)}>
            {label}
          </button>
        ))}
        <textarea
          aria-label={activeLabel}
          spellCheck={false}
          value={files[active]}
          onChange={(event) => setFiles({ ...files, [active]: event.target.value })}
        />
      </section>

      {/* allow-same-origin を付けない。入力したコードから、このサイトの Cookie などを読めないようにする */}
      <iframe title="プレビュー" sandbox="allow-scripts" srcDoc={toDocument(files)} />
    </div>
  );
}
