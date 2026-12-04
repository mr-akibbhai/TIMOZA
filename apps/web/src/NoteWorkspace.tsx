import { useApp } from "./context";
import { PaperNote } from "./PaperNote";

export function FloatingWorkspace({ workspaceId }: { workspaceId: string }) {
  const { snapshot } = useApp();
  const workspace = snapshot.data.workspaces.find((w) => w.id === workspaceId && !w.layout.closed);
  if (!workspace) return <div className="boot-screen"><p>This note is archived or unavailable in the current account.</p></div>;
  return <main className="floating-workspace-route"><PaperNote key={workspaceId} workspace={workspace} native /></main>;
}
