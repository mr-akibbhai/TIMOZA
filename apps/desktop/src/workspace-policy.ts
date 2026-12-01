import type { Command, Snapshot } from "@timoza/types";

export function assertWorkspaceCommand(snapshot: Snapshot, workspaceId: string, command: Command) {
  const ownsTask = (id: string | null) => !!id && snapshot.data.task_cards.some(
    (c) => c.taskId === id && c.workspaceId === workspaceId && c.userId === snapshot.userId,
  );
  if (command.type === "editTask" && command.scope && command.scope !== "one") {
    const task = snapshot.data.tasks.find((t) => t.id === command.id);
    if (task?.seriesId && snapshot.data.tasks.some((t) => t.seriesId === task.seriesId && !t.deletedAt && !ownsTask(t.id)))
      throw Error("Manage a recurring series across notes from the dashboard");
  }
  const allowed = command.type === "createTask" ? command.workspaceId === workspaceId
    : command.type === "workspace" ? !command.id || command.id === workspaceId
    : command.type === "archiveWorkspace" ? command.id === workspaceId
    : command.type === "taskAction" || command.type === "editTask" || command.type === "syllabus" ? ownsTask(command.id)
    : command.type === "taskCard" || command.type === "checkItem" || command.type === "note" ? ownsTask(command.taskId)
    : false;
  if (!allowed) throw Error("Action is outside this note");
}
