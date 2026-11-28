import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ExternalLink, MoreHorizontal, Minus, Pin, PinOff, Plus, StickyNote, X } from "lucide-react";
import { taskState } from "@timoza/core";
import type { Task, Workspace, WorkspaceWindowPreferences } from "@timoza/types";
import { Button, Countdown, Modal } from "@timoza/ui";
import { formatDate } from "@timoza/utils";
import { useApp } from "./context";
import { useUI } from "./state";
import "./note-workspace.css";

const report = (error: unknown) => useUI.getState().notify(error instanceof Error ? error.message : String(error));

function NoteTask({ task, move }: { task: Task; move: () => void }) {
  const { now, settings, edit, execute, confirm } = useApp();
  const menu = useRef<HTMLDetailsElement>(null);
  const state = taskState(task, now);
  const run = (action: () => void) => { menu.current?.removeAttribute("open"); action(); };
  return (
    <article className={`note-list-task ${task.status}`} data-testid={`note-list-task-${task.id}`}>
      <input className="note-list-check" type="checkbox" checked={task.status === "completed"}
        aria-label={`${task.status === "completed" ? "Reopen" : "Complete"} ${task.title}`}
        onChange={() => void execute({ type: "taskAction", id: task.id, action: task.status === "completed" ? "reopen" : "complete" }).catch(() => {})} />
      <button className="note-list-title" onClick={() => edit(task)} title="Open full task details">{task.title}</button>
      <p className="note-list-description" title={task.description}>{task.description || "No description"}</p>
      <div className="note-list-timing">
        {task.status === "open" ? <Countdown deadline={task.deadline} now={now} /> : <span className="note-list-result">{task.status === "completed" ? "Completed" : "Cancelled"}</span>}
        {state === "overdue" && <strong className="note-list-overdue">Overdue</strong>}
      </div>
      <time className="note-list-deadline" dateTime={task.deadline}>
        {formatDate(task.deadline, task.timezone, { dateStyle: settings.dateFormat, timeStyle: "short", hour12: !settings.hour24 })} · {task.timezone}
      </time>
      <details className="note-task-menu" ref={menu}>
        <summary aria-label={`Task options: ${task.title}`}><MoreHorizontal size={17} /></summary>
        <div className="note-task-actions">
          <button onClick={() => run(() => edit(task))}>Edit task</button>
          <button onClick={() => run(() => edit(task, undefined, undefined, "deadline"))}>Change deadline</button>
          <button onClick={() => run(() => edit(task, undefined, undefined, "description"))}>Edit description</button>
          <button onClick={() => run(move)}>Move to another note</button>
          <button onClick={() => run(() => void execute({ type: "taskAction", id: task.id, action: task.status === "completed" ? "reopen" : "complete" }).catch(() => {}))}>
            {task.status === "completed" ? "Reopen task" : "Complete task"}
          </button>
          <button className="danger-text" onClick={() => run(() => confirm("Delete task?", `“${task.title}” will be removed from this note and retained in History. Its audit records will not be erased.`,
            () => execute({ type: "taskAction", id: task.id, action: "delete" })))}>Delete task</button>
        </div>
      </details>
    </article>
  );
}

export function NoteWorkspace({ workspace, native = false, close, onCreated }: {
  workspace: Workspace; native?: boolean; close: () => void; onCreated?: (id: string) => void;
}) {
  const { snapshot, settings, execute, edit, createNote, online } = useApp();
  const [title, setTitle] = useState(workspace.name), titleRef = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<"active" | "completed" | "all">("active");
  const [preferences, setPreferences] = useState<WorkspaceWindowPreferences>({ alwaysOnTop: true, mode: workspace.layout.mode, scrollTop: 0 });
  const [moving, setMoving] = useState<Task | null>(null), [removing, setRemoving] = useState(false);
  const [destination, setDestination] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const list = useRef<HTMLDivElement>(null), scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const assignedCards = useMemo(() => snapshot.data.task_cards.filter((c) => c.workspaceId === workspace.id), [snapshot.data.task_cards, workspace.id]);
  const tasks = useMemo(() => {
    const ids = new Set(assignedCards.map((c) => c.taskId));
    return snapshot.data.tasks.filter((t) => !t.deletedAt && !t.archived && ids.has(t.id));
  }, [assignedCards, snapshot.data.tasks]);
  const active = tasks.filter((t) => t.status === "open").length, completed = tasks.filter((t) => t.status === "completed").length;
  const visible = useMemo(() => tasks.filter((t) => view === "all" || (view === "completed" ? t.status === "completed" : t.status === "open")), [tasks, view]);
  const destinations = useMemo(() => snapshot.data.workspaces.filter((w) => w.id !== workspace.id && !w.layout.closed), [snapshot.data.workspaces, workspace.id]);
  const assigned = assignedCards.length;

  useEffect(() => { if (document.activeElement !== titleRef.current) setTitle(workspace.name); }, [workspace.name]);
  useEffect(() => {
    if (!native) return;
    let mounted = true;
    void window.timoza!.workspacePreferences(snapshot.userId, workspace.id).then((p) => {
      if (!mounted) return;
      setPreferences(p);
      if (list.current) list.current.scrollTop = p.scrollTop;
    }).catch(report);
    return () => { mounted = false; if (scrollTimer.current) clearTimeout(scrollTimer.current); };
  }, [native, snapshot.userId, workspace.id]);

  async function updatePreferences(patch: Partial<WorkspaceWindowPreferences>) {
    try {
      if (native) setPreferences(await window.timoza!.workspacePreferences(snapshot.userId, workspace.id, patch));
      else if (patch.mode) {
        await execute({ type: "workspace", id: workspace.id, layout: { mode: patch.mode } });
        setPreferences((p) => ({ ...p, ...patch }));
      }
    } catch (e) { report(e); }
  }
  async function rename() {
    const name = title.trim();
    if (!name) { setTitle(workspace.name); return; }
    if (name !== workspace.name) {
      try { await execute({ type: "workspace", id: workspace.id, name }); }
      catch { setTitle(workspace.name); }
    }
  }
  async function closeWindow() {
    if (native && list.current)
      await window.timoza!.workspacePreferences(snapshot.userId, workspace.id, { scrollTop: list.current.scrollTop }).catch(() => {});
    close();
  }
  return (
    <section className={`note-workspace tone-${workspace.color} mode-${preferences.mode}`} aria-label={`Task note ${workspace.name}`}>
      <header className="note-workspace-header">
        <div className="note-workspace-titlebar">
          <StickyNote size={18} aria-hidden="true" />
          <input ref={titleRef} value={title} maxLength={80} aria-label="Note title"
            onChange={(e) => setTitle(e.target.value)} onBlur={() => void rename()}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
          {native && <button className="note-header-icon" aria-label={`${preferences.alwaysOnTop ? "Unpin" : "Pin"} note ${workspace.name}`}
            aria-pressed={preferences.alwaysOnTop} title="Pin keeps this note always on top"
            onClick={() => void updatePreferences({ alwaysOnTop: !preferences.alwaysOnTop })}>
            {preferences.alwaysOnTop ? <Pin size={16} /> : <PinOff size={16} />}
          </button>}
          <details className="note-options">
            <summary aria-label={`Note options: ${workspace.name}`}><MoreHorizontal size={18} /></summary>
            <div className="note-options-content">
              <button onClick={() => { titleRef.current?.focus(); titleRef.current?.select(); }}>Rename note</button>
              <button onClick={() => void createNote().then((id) => onCreated?.(id)).catch(report)}>Create new note</button>
              {native && <label><input type="checkbox" checked={preferences.alwaysOnTop} onChange={(e) => void updatePreferences({ alwaysOnTop: e.target.checked })} />Always on top</label>}
              <label>Appearance<select aria-label="Note appearance" value={workspace.color} onChange={(e) => void execute({ type: "workspace", id: workspace.id, color: e.target.value as Workspace["color"] }).catch(() => {})}>
                {["mint", "violet", "blue", "rose", "amber"].map((c) => <option key={c}>{c}</option>)}
              </select></label>
              <label>Display<select aria-label="Note display mode" value={preferences.mode} onChange={(e) => void updatePreferences({ mode: e.target.value as WorkspaceWindowPreferences["mode"] })}>
                {["compact", "normal", "expanded"].map((m) => <option key={m}>{m}</option>)}
              </select></label>
              {native && <button onClick={() => void window.timoza!.widget("dashboard").catch(report)}><ExternalLink size={14} />Open dashboard</button>}
              <button className="danger-text" onClick={() => { setDestination(""); setError(""); setRemoving(true); }}>Delete note…</button>
            </div>
          </details>
          {native && <button className="note-header-icon" aria-label="Minimize note window" onClick={() => void window.timoza!.workspaceWindow("minimize", snapshot.userId, workspace.id).catch(report)}><Minus size={16} /></button>}
          <button className="note-header-icon" aria-label="Close note window" onClick={() => void closeWindow()}><X size={17} /></button>
        </div>
        <div className="note-workspace-toolbar">
          <span className="note-count" aria-live="polite">{active} active · {completed} completed</span>
          <Button size="sm" variant="secondary" onClick={() => edit(undefined, undefined, workspace.id)}><Plus size={15} />Add Task</Button>
        </div>
        <div className="note-list-tabs" role="group" aria-label="Note task filter">
          {(["active", "completed", "all"] as const).map((v) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{v === "active" ? "Active" : v === "completed" ? "Completed" : "All"}</button>)}
        </div>
      </header>
      <div ref={list} className="note-task-list" tabIndex={0} aria-label={`Tasks in ${workspace.name}`}
        onScroll={() => {
          if (!native) return;
          if (scrollTimer.current) clearTimeout(scrollTimer.current);
          const scrollTop = list.current?.scrollTop ?? 0;
          scrollTimer.current = setTimeout(() => void window.timoza!.workspacePreferences(snapshot.userId, workspace.id, { scrollTop }).catch(() => {}), 350);
        }}>
        {visible.map((task) => <NoteTask key={task.id} task={task} move={() => { setMoving(task); setDestination(""); setError(""); }} />)}
        {!visible.length && <div className="note-list-empty"><Check size={24} /><p>{view === "completed" ? "Completed tasks will appear here." : "A little room for your next task."}</p>
          {view !== "completed" && <Button size="sm" onClick={() => edit(undefined, undefined, workspace.id)}>Add a task</Button>}
        </div>}
      </div>
      <footer className="note-workspace-footer">
        {snapshot.conflicts.length ? <button onClick={() => {
          if (native) void window.timoza!.widget("dashboard").catch(report);
          else { close(); useUI.getState().setPage("sync"); }
        }}>Sync conflict · {native ? "Open dashboard" : "Review"}</button>
          : <span>{online ? "Saved locally" : "Offline · Saved locally"}</span>}
        <span>{settings.timezone}</span>
      </footer>
      <Modal open={!!moving} onOpenChange={(open) => { if (!open) setMoving(null); }} title="Move task to another note">
        <p>“{moving?.title}” keeps its ID, deadline and history.</p>
        <label>Destination<select aria-label="Move task destination" value={destination} onChange={(e) => setDestination(e.target.value)}><option value="">Inbox</option>{destinations.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
        {error && <p role="alert">{error}</p>}
        <div className="form-footer"><Button variant="ghost" onClick={() => setMoving(null)}>Cancel</Button><Button disabled={busy} onClick={async () => {
          if (!moving) return; setBusy(true);
          try { await execute({ type: "taskCard", taskId: moving.id, workspaceId: destination || null }); setMoving(null); }
          catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
        }}>Move task</Button></div>
      </Modal>
      <Modal open={removing} onOpenChange={setRemoving} title="Delete note safely?">
        <p>Move all {assigned} assigned tasks to the destination below, then archive “{workspace.name}”. No tasks or history records will be deleted. The archived note can be restored from Sticky Desk.</p>
        <label>Move tasks to<select aria-label="Delete note destination" value={destination} onChange={(e) => setDestination(e.target.value)}><option value="">Inbox</option>{destinations.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
        {error && <p role="alert">{error}</p>}
        <div className="form-footer"><Button variant="ghost" onClick={() => setRemoving(false)}>Cancel</Button><Button disabled={busy} onClick={async () => {
          setBusy(true); try { await execute({ type: "archiveWorkspace", id: workspace.id, destinationId: destination || null }); setRemoving(false); close(); }
          catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
        }}>Move tasks and archive note</Button></div>
      </Modal>
    </section>
  );
}

export function FloatingWorkspace({ workspaceId }: { workspaceId: string }) {
  const { snapshot } = useApp();
  const workspace = snapshot.data.workspaces.find((w) => w.id === workspaceId && !w.layout.closed);
  if (!workspace) return <div className="boot-screen"><p>This note is archived or unavailable in the current account.</p></div>;
  return <main className="floating-workspace-route"><NoteWorkspace key={workspaceId} workspace={workspace} native
    close={() => void window.timoza!.workspaceWindow("close", snapshot.userId, workspace.id).catch(report)} /></main>;
}
