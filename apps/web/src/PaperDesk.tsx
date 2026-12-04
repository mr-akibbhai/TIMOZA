import { StickyNote } from "lucide-react";
import { Button } from "@timoza/ui";
import { useApp } from "./context";
import { PaperNote } from "./PaperNote";
import { CreateNoteButton } from "./CreateNoteButton";

export function PaperDesk() {
  const { snapshot, execute } = useApp();
  const notes = snapshot.data.workspaces.filter(note => !note.layout.closed && !note.layout.minimized);
  const retained = snapshot.data.workspaces.filter(note => note.layout.closed || note.layout.minimized);
  return <section className="notes-dashboard" aria-labelledby="notes-title">
    <header className="redesign-heading">
      <div><h1 id="notes-title">Your notes</h1><p>Keep tasks and their deadlines together.</p></div>
      <CreateNoteButton />
    </header>
    <div className="notes-grid">
      {notes.map(note => <PaperNote workspace={note} key={note.id} />)}
    </div>
    {!notes.length && <div className="notes-empty"><StickyNote size={30} /><h2>Start with a note</h2><p>Create a note, then add your first task inside it.</p></div>}
    {retained.length > 0 && <details className="retained-notes"><summary>Hidden and archived notes</summary>
      {retained.map(note => <div className="row" key={note.id}><span>{note.name}</span>
        <Button size="sm" variant="secondary" onClick={() => void execute({ type: "workspace", id: note.id, layout: { minimized: false, closed: false } }).catch(() => {})}>Reopen note</Button>
      </div>)}
    </details>}
  </section>;
}
