import type { Snapshot, Task } from "@timoza/types";
import { v5 } from "uuid";

export const expiryEventId = (task: Pick<Task, "id" | "deadline">) => v5(`deadline-completed:${new Date(task.deadline).toISOString()}`, task.id);
export function needsExpiryCompletion(task: Task, events: Snapshot["data"]["task_events"], now: number) {
  if (task.status !== "open" || task.archived || task.deletedAt || !Number.isFinite(Date.parse(task.deadline)) || Date.parse(task.deadline) > now) return false;
  // Once per deadline, including after replay, pull or an explicit manual reopen.
  if (events.some((e) => e.taskId === task.id && (e.id === expiryEventId(task) ||
    ((e.kind === "reopened" || e.kind === "unarchived") && e.context && Date.parse(e.context.deadline) === Date.parse(task.deadline) && Date.parse(e.createdAt) >= Date.parse(task.deadline))))) return false;
  return true;
}
