import { useState } from "react";
import { Plus } from "lucide-react";
import { orderNoteTasks } from "@timoza/utils";
import { Button } from "@timoza/ui";
import { useApp } from "./context";
import { CreateNoteButton } from "./CreateNoteButton";
import { PaperTask } from "./PaperNote";
import { useUI } from "./state";

const views = ["All Tasks", "Upcoming", "Completed", "Cancelled"] as const;

export function MyTasks({ noteId }: { noteId: string | null }) {
  const { snapshot, edit } = useApp();
  const [view, setView] = useState<(typeof views)[number]>("All Tasks");
  const note = snapshot.data.workspaces.find(w => w.id === noteId && !w.layout.closed);
  const tasks = snapshot.data.tasks.filter(task => !task.deletedAt);
  const archived = tasks.filter(task => task.archived);
  const visible = orderNoteTasks(tasks.filter(task => !task.archived &&
    (view === "All Tasks" || task.status === (view === "Upcoming" ? "open" : view === "Completed" ? "completed" : "cancelled"))));

  return <section className="my-tasks" aria-labelledby="my-tasks-title">
    <header className="redesign-heading">
      <h1 id="my-tasks-title">My Tasks</h1>
      <div className="row wrap">
        <Button variant="secondary" onClick={() => edit(undefined, undefined, note?.id)}><Plus size={17} />Create New Task</Button>
        <CreateNoteButton onCreated={() => useUI.getState().setPage("desk")} />
      </div>
    </header>
    <div className="task-views" role="group" aria-label="Task views">
      {views.map(label => <button type="button" key={label} aria-pressed={label === view} onClick={() => setView(label)}>{label}</button>)}
    </div>
    <div className="my-tasks-grid">{visible.map(task => <PaperTask key={task.id} task={task} />)}</div>
    {!visible.length && <p className="notes-empty">No tasks in this view.</p>}
    {archived.length > 0 && <details className="retained-notes">
      <summary>Archived tasks ({archived.length})</summary>
      <div className="my-tasks-grid">{archived.map(task => <PaperTask key={task.id} task={task} />)}</div>
    </details>}
  </section>;
}
