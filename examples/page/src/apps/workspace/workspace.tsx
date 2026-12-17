import { mountReactScreen } from "@ashunar0/hono-stack-page/react";
import { WORKSPACE_ID, type WorkspaceProps } from "./props";
import { Shell } from "./shell";

mountReactScreen<WorkspaceProps>(WORKSPACE_ID, (props, html) => <Shell {...props} handson={html} />);
