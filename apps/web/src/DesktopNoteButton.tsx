import type { Task } from "@timoza/types";
import { Button } from "@timoza/ui";
import { Monitor } from "lucide-react";
import { useApp } from "./context";
import { useUI } from "./state";

export function DesktopNoteButton({ task }: { task: Task }) {
  const { snapshot } = useApp();
  if (!window.timoza || task.deletedAt) return null;
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="show-on-desktop"
      aria-label={`Show on Desktop: ${task.title}`}
      onClick={() => void window.timoza!.note("open", snapshot.userId, task.id)
        .catch((error: Error) => useUI.getState().notify(error.message))}
    >
      <Monitor size={15} /> Show on Desktop
    </Button>
  );
}
