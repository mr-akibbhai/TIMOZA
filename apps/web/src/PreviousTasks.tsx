import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@timoza/ui";
import type { Workspace, WorkspaceWindowPreferences } from "@timoza/types";
import { formatDate, PRODUCT_VERSION_LABEL, UNNAMED_NOTE, compareDeadlines } from "@timoza/utils";
import { CreateNoteButton } from "./CreateNoteButton";
import { NativeWindowControls } from "./NativeWindowControls";
import { useApp } from "./context";
import { useUI } from "./state";
import "./paper-note.css";

export function PreviousTasks({ selectedNote, selectNote, openTask, advanced, close, activation = 0 }: {
  activation?: number;
  selectedNote: string | null; selectNote: (id: string | null) => void;
  openTask: (id: string) => Promise<void>; advanced: () => void; close?: () => void;
}) {
  const { snapshot, execute, edit, openAuth, email, syncing, syncError } = useApp();
  const [search, setSearch] = useState(""), [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const note = snapshot.data.workspaces.find((w) => w.id === selectedNote);
  const [name, setName] = useState(note?.name ?? "");
  const [preferences, setPreferences] = useState<WorkspaceWindowPreferences | null>(null);
  const preferenceScope = useRef(0);
  useEffect(() => { let active = true; preferenceScope.current++; setName(note?.name ?? ""); setPreferences(null);
    if (note && window.timoza) void window.timoza.workspacePreferences(snapshot.userId, note.id).then((p) => { if (active) setPreferences(p); }).catch(() => {});
    return () => { active = false; preferenceScope.current++; };
  }, [note?.id, note?.name, snapshot.userId, activation]);
  const run = async (action: () => Promise<void>) => {
    if (busy) return; setBusy(true); setError("");
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : "Could not open this task"); } finally { setBusy(false); }
  };
  function setWindowMode(mode: WorkspaceWindowPreferences["mode"]) {
    if (!note || !preferences || busy) return;
    const previous = preferences, scope = preferenceScope.current;
    // Acknowledge controlled input changes before awaiting native IPC.
    setPreferences({ ...previous, mode });
    void run(async () => {
      try {
        const saved = await window.timoza!.workspacePreferences(snapshot.userId, note.id, { mode });
        if (scope === preferenceScope.current) setPreferences(saved);
      } catch (e) {
        if (scope !== preferenceScope.current) return;
        setPreferences(previous);
        throw e;
      }
    });
  }
  const tasks = useMemo(() => snapshot.data.tasks.filter((t) => !t.deletedAt && `${t.title} ${t.description}`.toLowerCase().includes(search.toLowerCase()) &&
    (filter === "all" || (filter === "archived" ? t.archived : filter === "completed" ? t.status === "completed" : t.status === "open" && !t.archived)))
    .sort((a, b) => filter === "active" ? compareDeadlines(a, b) : Date.parse(b.updatedAt) - Date.parse(a.updatedAt)), [snapshot.data.tasks, search, filter]);
  return <main className="previous-tasks">
    <div className="previous-heading"><div><span className="product-version">TIMOZA {PRODUCT_VERSION_LABEL}</span>{!close && <h1>Previous Tasks</h1>}</div><NativeWindowControls /></div>
    <div className="previous-toolbar"><input aria-label="Search Previous Tasks" placeholder="Find a previous task…" value={search} onChange={(e) => setSearch(e.target.value)} />
      <select aria-label="Previous task status" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">All tasks</option><option value="active">Active</option><option value="completed">Completed</option><option value="archived">Archived</option></select></div>
    <div className="previous-tools"><label>Note <select aria-label="Current note" value={note?.id ?? ""} onChange={(e) => selectNote(e.target.value || null)}>
      <option value="">Choose a note</option>{snapshot.data.workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}{w.layout.closed ? " (archived)" : ""}</option>)}
    </select></label>
      <Button disabled={busy || !note} onClick={() => void run(async () => {
        if (!note) return;
        const id = note.id;
        if (note?.layout.closed || note?.layout.minimized) await execute({ type: "workspace", id, layout: { closed: false, minimized: false } });
        selectNote(id); edit(undefined, undefined, id);
      })}>Add to This Note</Button>
      <CreateNoteButton disabled={busy} onCreated={(id) => { selectNote(id); close?.(); }} />
      {close && <Button variant="ghost" onClick={close}>Back to notes</Button>}
    </div>
    <p className="note-task-context">{note ? <>Selected note: <strong>{note.name}</strong>. Your new task will be added to this note.</> : "Choose a note or create a new one to add tasks."}</p>
    {note && <details className="previous-note-tools"><summary>Note options: {note.name}</summary><div className="previous-tools">
      <label>Note Name (Optional) <input aria-label="Note title" placeholder={UNNAMED_NOTE} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} onBlur={() => { const nextName = name.trim() || UNNAMED_NOTE; if (nextName !== note.name) void run(() => execute({ type: "workspace", id: note.id, name: nextName })); }} /></label>
      <label>Paper <select aria-label="Note appearance" value={note.color} onChange={(e) => void run(() => execute({ type: "workspace", id: note.id, color: e.target.value as Workspace["color"] }))}>
        {["mint", "violet", "blue", "rose", "amber"].map((c) => <option key={c}>{c}</option>)}
      </select></label>
      {window.timoza && <>
        <Button variant="ghost" onClick={() => void run(async () => { await window.timoza!.workspaceWindow("open", snapshot.userId, note.id); setPreferences(await window.timoza!.workspacePreferences(snapshot.userId, note.id)); })}>Show note on Desktop</Button>
        {preferences && <>
          <label>Size <select aria-label="Note display mode" value={preferences.mode} disabled={busy} onChange={(e) => setWindowMode(e.currentTarget.value as WorkspaceWindowPreferences["mode"])}>{["compact", "normal", "expanded"].map((m) => <option key={m}>{m}</option>)}</select></label>
          <Button variant="ghost" onClick={() => void run(() => window.timoza!.workspaceWindow("minimize", snapshot.userId, note.id))}>Minimize note</Button>
          <Button variant="ghost" onClick={() => void run(async () => { await window.timoza!.workspaceWindow("close", snapshot.userId, note.id); setPreferences(null); })}>Close note</Button>
        </>}
      </>}
    </div></details>}
    {error && <p role="alert">{error}</p>}
    <div className="previous-list" aria-label="Previous task list">
      {tasks.map((task) => <button className="previous-task" key={task.id} aria-label={`Open task: ${task.title}`} disabled={busy} onClick={() => void run(() => openTask(task.id))}>
        <strong>{task.title}</strong><span>{task.archived ? "Archived" : task.status === "completed" ? "Completed" : task.status === "cancelled" ? "Cancelled" : "Active"} · {snapshot.data.workspaces.find((w) => w.id === snapshot.data.task_cards.find((c) => c.taskId === task.id)?.workspaceId)?.name ?? "Earlier task"}</span>
        <time dateTime={task.completedAt ?? task.deadline}>{task.completedAt ? "Completed " : "Deadline "}{formatDate(task.completedAt ?? task.deadline, task.timezone, { dateStyle: "medium", timeStyle: "short" })}</time>
      </button>)}
      {!tasks.length && <p className="muted">{search ? "No matching tasks." : "Your tasks will be kept here, including completed and archived tasks."}</p>}
    </div>
    <div className="previous-tools"><Button variant="ghost" onClick={() => { if (email) { advanced(); useUI.getState().setPage("settings"); } else openAuth(); }}>{email ? "Account" : "Sign in / register"}</Button><Button variant="ghost" onClick={advanced}>More tools</Button>
      <span className="muted">{syncError ? "Sync needs attention" : snapshot.conflicts.length ? "Conflicts need review" : syncing ? "Syncing…" : "Changes saved locally"}</span>
    </div>
  </main>;
}
