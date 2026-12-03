import { useApp } from "./context";
import { PaperNote } from "./PaperNote";
import { CreateNoteButton } from "./CreateNoteButton";
import { PRODUCT_VERSION_LABEL } from "@timoza/utils";
import "./paper-note.css";

export function PaperDesk() {
  const { snapshot, openHistory } = useApp();
  const notes = snapshot.data.workspaces.filter((w) => !w.layout.closed && !w.layout.minimized && (() => {
    const ids = new Set(snapshot.data.task_cards.filter((c) => c.workspaceId === w.id).map((c) => c.taskId));
    return ids.size === 0 || snapshot.data.tasks.some((t) => ids.has(t.id) && t.status !== "cancelled" && !t.archived && !t.deletedAt);
  })());
  return <main className="paper-desk" aria-label="Sticky notes">
    <div className="paper-desk-toolbar"><span className="product-version">TIMOZA {PRODUCT_VERSION_LABEL}</span><CreateNoteButton /></div>
    {notes.map((w) => <div className="paper-desk-window" key={w.id}><PaperNote workspace={w} /></div>)}
    {!notes.length && <section className="paper-note paper-desk-empty"><div className="paper-drag-strip"><button className="paper-history-button" aria-label="Open Previous Tasks" onClick={() => openHistory()}>☰</button></div><p className="paper-content paper-empty">Open the menu to create a note or restore a previous task.</p></section>}
  </main>;
}
