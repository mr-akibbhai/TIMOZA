import { useState } from "react";
import { ExternalLink, Plus, StickyNote } from "lucide-react";
import { Button, Modal } from "@timoza/ui";
import { useApp } from "./context";
import { useUI } from "./state";
import { NoteWorkspace } from "./NoteWorkspace";

export function NoteLibrary() {
  const { snapshot, createNote, execute } = useApp();
  const [opened, setOpened] = useState<string | null>(null), [archived, setArchived] = useState(false);
  const note = snapshot.data.workspaces.find((w) => w.id === opened && !w.layout.closed);
  const fail = (e: unknown) => useUI.getState().notify(e instanceof Error ? e.message : String(e));
  return (
    <section className="note-library" aria-label="Your task notes">
      <div className="section-heading"><div><h2>Your notes</h2><p className="muted">One note. A list of things that matter.</p></div>
        <Button onClick={() => void createNote().then((id) => { if (!window.timoza) setOpened(id); }).catch(fail)}><Plus size={16} />Add Note</Button>
      </div>
      <div className="note-library-grid">
        {snapshot.data.workspaces.filter((w) => archived || !w.layout.closed).map((w) => {
          const ids = new Set(snapshot.data.task_cards.filter((c) => c.workspaceId === w.id).map((c) => c.taskId));
          const tasks = snapshot.data.tasks.filter((t) => ids.has(t.id) && !t.deletedAt && !t.archived);
          return <article className={`note-library-card tone-${w.color}`} key={w.id} data-testid={`note-library-${w.id}`}>
            <StickyNote size={20} /><div><h3>{w.name}</h3><p>{tasks.filter((t) => t.status === "open").length} active · {tasks.filter((t) => t.status === "completed").length} completed</p></div>
            <div className="row wrap">
              {w.layout.closed ? <Button size="sm" variant="secondary" onClick={() => void execute({ type: "workspace", id: w.id, layout: { closed: false } }).catch(() => {})}>Restore note {w.name}</Button>
                : <><Button size="sm" variant="secondary" aria-label={`Open note ${w.name}`} onClick={() => setOpened(w.id)}>Open note</Button>
                  {window.timoza && <Button size="sm" variant="ghost" aria-label={`Show note on Desktop: ${w.name}`} onClick={() => void window.timoza!.workspaceWindow("open", snapshot.userId, w.id).catch(fail)}><ExternalLink size={14} />Show on Desktop</Button>}</>}
            </div>
          </article>;
        })}
        {!snapshot.data.workspaces.length && <p className="muted">Create your first note, then add several tasks to it.</p>}
      </div>
      <label className="note-show-archived"><input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />Show archived notes</label>
      <Modal open={!!note} onOpenChange={(open) => { if (!open) setOpened(null); }} title="Task list" description="Manage the tasks in this note." wide>
        {note && <div className="note-dialog-content"><NoteWorkspace key={note.id} workspace={note} close={() => setOpened(null)} onCreated={setOpened} /></div>}
      </Modal>
    </section>
  );
}
