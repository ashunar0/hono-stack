import { assetUrl, ReactScreen } from "@ashunar0/hono-stack-page";
import { WORKSPACE_ID, type WorkspaceProps } from "@/apps/workspace/props";
import type { Handson } from "@/features/handson/type";
import "./workspace-frame.css";

/** 手順はここで HTML にし、エディタとプレビューは React のアプリに任せる。 */
export function Workspace({ handson }: { handson: Handson }) {
  return (
    <>
      <h1>{handson.title}</h1>
      {/* 高さが決まった flex の中に置く。React の画面（.workspace）は、この枠の子として高さに収まる */}
      <div class="workspace-frame">
        <ReactScreen<WorkspaceProps>
          id={WORKSPACE_ID}
          props={{ files: handson.files }}
          src={assetUrl("src/apps/workspace/workspace.tsx")}
        >
          <handson.Content />
        </ReactScreen>
      </div>
    </>
  );
}
