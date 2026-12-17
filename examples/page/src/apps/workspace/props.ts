import type { Files } from "@/features/handson/type";

/** Hono が描くページから、React のワークスペースに渡す値。JSON で渡す。 */
export type WorkspaceProps = { files: Files };

/** ページの中で、両者が目印にする id。 */
export const WORKSPACE_ID = "workspace";
