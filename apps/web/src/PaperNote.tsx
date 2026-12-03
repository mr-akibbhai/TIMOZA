import { useEffect, useMemo, useRef, useState } from "react";
import { Menu, Check, X } from "lucide-react";
import { Button, Countdown, Modal } from "@timoza/ui";
import { taskState } from "@timoza/core";
import type { Task, Workspace } from "@timoza/types";
import { formatDate, orderNoteTasks } from "@timoza/utils";
import { NativeWindowControls } from "./NativeWindowControls";
import { useApp } from "./context";
import "./paper-note.css";

export function PaperTask({ task }: { task: Task }) {
  const { snapshot, now, edit, execute, confirm } = useApp();
  const [expanded, setExpanded] = useState(false), [actions, setActions] = useState(false);
  const [draft, setDraft] = useState(task.description), [baseVersion, setBaseVersion] = useState(task.version);
  const [error, setError] = useState(""), [saving, setSaving] = useState(false);
  const [moving, setMoving] = useState(false), [destination, setDestination] = useState("");
  const [acting, setActing] = useState(false);
  const done = task.status === "completed";
  async function act(action: "complete" | "reopen" | "archive") {
    if (acting) return; setActing(true); setError("");
    try { await execute({ type: "taskAction", id: task.id, action }); }
    catch (e) { setError(e instanceof Error ? e.message : "Task could not be changed"); }
    finally { setActing(false); }
  }
  const busy = useRef<Promise<boolean> | null>(null), dirty = useRef(false);
  useEffect(() => {
    if (!dirty.current) { setDraft(task.description); setBaseVersion(task.version); }
  }, [task.description, task.version]);
  function save(): Promise<boolean> {
    // Blur and a collapse click share one save and both wait for its outcome.
    if (busy.current) return busy.current;
    if (!dirty.current || draft === task.description) { dirty.current = false; return Promise.resolve(true); }
    setSaving(true); setError("");
    const pending = Promise.resolve().then(() => execute({ type: "syllabus", id: task.id, text: draft, expectedVersion: baseVersion }))
      .then(() => { dirty.current = false; return true; }, (e: unknown) => {
        setError(e instanceof Error ? e.message : "Syllabus could not be saved"); return false;
      }).finally(() => { busy.current = null; setSaving(false); });
    busy.current = pending;
    return pending;
  }
  return <article className={`paper-task${done ? " is-done" : ""}`} data-task-state={taskState(task, now)} data-testid={`paper-task-${task.id}`}
    onContextMenu={(e) => { e.preventDefault(); setActions(true); }}>
    <div className="paper-task-heading"><button className="paper-task-title" aria-label={`Task actions: ${task.title}`} aria-expanded={actions}
      onClick={() => setActions(!actions)} onKeyDown={(e) => { if (e.key === "Escape") setActions(false); }}>{task.title}</button>
      <div className="paper-task-controls"><button aria-label={`Mark ${task.title} ${done ? "Active" : "Done"}`} aria-pressed={done} title={done ? "Mark Active" : "Mark Done"} disabled={acting} onClick={() => void act(done ? "reopen" : "complete")}><Check size={18} /></button><button aria-label={`Archive ${task.title}`} title="Archive task" disabled={acting} onClick={() => void act("archive")}><X size={18} /></button></div></div>
    {done && <span className="paper-done-label">Done</span>}
    {actions && <div className="paper-task-actions" role="menu" aria-label={`Actions for ${task.title}`}>
      <button role="menuitem" onClick={() => { setActions(false); edit(task); }}>Edit task</button>
      <button role="menuitem" onClick={() => { setActions(false); edit(task, undefined, undefined, "deadline"); }}>Change deadline</button>
      <button role="menuitem" onClick={() => { setActions(false); setMoving(true); }}>Move to another note</button>
      <button role="menuitem" onClick={() => { setActions(false); void act(done ? "reopen" : "complete"); }}>{done ? "Mark Active" : "Done"}</button>
      <button role="menuitem" onClick={() => { setActions(false); void execute({ type: "taskAction", id: task.id, action: "archive" }).catch(() => {}); }}>Archive task</button>
      <button role="menuitem" onClick={() => { setActions(false); confirm("Delete task?", "The task will leave active notes. Its records remain in retained History.", () => execute({ type: "taskAction", id: task.id, action: "delete" })); }}>Delete task</button>
      <button role="menuitem" onClick={() => setActions(false)}>Close actions</button>
    </div>}
    <button className="paper-syllabus-toggle" aria-expanded={expanded} aria-controls={`syllabus-${task.id}`}
      onClick={() => { if (expanded && dirty.current) void save().then((ok) => { if (ok) setExpanded(false); }); else setExpanded(!expanded); }}>Syllabus <span aria-hidden="true">{expanded ? "−" : "+"}</span></button>
    {expanded && <div className="paper-syllabus" id={`syllabus-${task.id}`}>
      <textarea aria-label={`Syllabus for ${task.title}`} rows={Math.min(8, Math.max(3, draft.split("\n").length))}
        maxLength={10000} value={draft} disabled={saving}
        onChange={(e) => { dirty.current = true; setDraft(e.target.value); }} onBlur={() => void save()} />
      <div className="paper-syllabus-tools">
        <button disabled={saving || draft === task.description} onMouseDown={(e) => e.preventDefault()} onClick={() => void save()}>{saving ? "Saving…" : "Save syllabus"}</button>
        {dirty.current && <button onMouseDown={(e) => e.preventDefault()} onClick={() => confirm("Discard this syllabus draft?", "The last saved syllabus will be kept.", async () => {
          dirty.current = false; setDraft(task.description); setBaseVersion(task.version); setError("");
        })}>Reset to saved</button>}
        <span>{formatDate(task.deadline, task.timezone, { dateStyle: "medium", timeStyle: "short" })} · {task.timezone}</span>
      </div>
      {error && <div className="paper-save-error" role="alert"><p>{error}</p><p>Latest saved syllabus:</p><pre>{task.description || "(empty)"}</pre>
        <button onClick={() => { setBaseVersion(task.version); setError(""); }}>Keep my draft for review</button></div>}
    </div>}
    {!done && <div className="paper-countdown" data-deadline={task.deadline} aria-label={`Countdown for ${task.title}`} title={`Deadline: ${formatDate(task.deadline, task.timezone, { dateStyle: "medium", timeStyle: "short" })} · ${task.timezone}`}>
      <Countdown deadline={task.deadline} now={now} />
    </div>}
    {error && !expanded && <p role="alert">{error}</p>}
    <Modal open={moving} onOpenChange={setMoving} title="Move task to another note">
      <label>Destination<select aria-label="Move task destination" value={destination} onChange={(e) => setDestination(e.target.value)}>
        <option value="">Previous Tasks only</option>{snapshot.data.workspaces.filter((w) => !w.layout.closed).map((w) => <option value={w.id} key={w.id}>{w.name}</option>)}
      </select></label>
      {error && <p role="alert">{error}</p>}
      <div className="form-footer"><Button variant="ghost" onClick={() => setMoving(false)}>Cancel</Button><Button onClick={() => void execute({ type: "taskCard", taskId: task.id, workspaceId: destination || null }).then(() => setMoving(false)).catch((e: Error) => setError(e.message))}>Move task</Button></div>
    </Modal>
  </article>;
}

export function PaperNote({ workspace, native = false }: { workspace: Workspace; native?: boolean }) {
  const { snapshot, openHistory } = useApp();
  const list = useRef<HTMLDivElement>(null), content = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tasks = useMemo(() => {
    const ids = new Set(snapshot.data.task_cards.filter((c) => c.workspaceId === workspace.id).map((c) => c.taskId));
    return orderNoteTasks(snapshot.data.tasks.filter((t) => ids.has(t.id) && t.status !== "cancelled" && !t.archived && !t.deletedAt));
  }, [snapshot.data.task_cards, snapshot.data.tasks, workspace.id]);
  useEffect(() => {
    if (!native) return;
    let active = true;
    void window.timoza!.workspacePreferences(snapshot.userId, workspace.id).then((p) => { if (active && list.current) list.current.scrollTop = p.scrollTop; }).catch(() => {});
    const observer = new ResizeObserver(() => {
      if (content.current) void window.timoza!.fitWorkspace(snapshot.userId, workspace.id, Math.ceil(content.current.scrollHeight + 54)).catch(() => {});
    });
    if (content.current) observer.observe(content.current);
    return () => { active = false; observer.disconnect(); if (timer.current) clearTimeout(timer.current); };
  }, [native, snapshot.userId, workspace.id]);
  return <section className={`paper-note tone-${workspace.color}`} aria-label={`Task note ${workspace.name}`}>
    <div className="paper-drag-strip"><button className="paper-history-button" aria-label="Open Previous Tasks" title="Previous Tasks and note options" onClick={() => openHistory(workspace.id)}><Menu size={21} /></button><span className="paper-note-name">{workspace.name}</span>{native && <NativeWindowControls />}</div>
    <div className="paper-scroll" ref={list} tabIndex={0} aria-label={`Tasks in ${workspace.name}`} onScroll={() => {
      if (!native) return;
      if (timer.current) clearTimeout(timer.current);
      const scrollTop = list.current?.scrollTop ?? 0;
      timer.current = setTimeout(() => void window.timoza!.workspacePreferences(snapshot.userId, workspace.id, { scrollTop }).catch(() => {}), 200);
    }}><div ref={content} className="paper-content">
      {tasks.map((task) => <PaperTask key={task.id} task={task} />)}
      {!tasks.length && <p className="paper-empty">Open the menu to add your first task.</p>}
    </div></div>
  </section>;
}

// Old per-task window preferences remain readable during the 1.2.1 upgrade.
// Opening its menu binds that task to its existing/recovered multi-task note.
export function LegacyPaperNote({ taskId }: { taskId: string }) {
  const { snapshot, openHistory } = useApp();
  const task = snapshot.data.tasks.find((t) => t.id === taskId && !t.deletedAt);
  return <main className="floating-workspace-route"><section className="paper-note tone-mint">
    <div className="paper-drag-strip"><button className="paper-history-button" aria-label="Open Previous Tasks" onClick={() => openHistory()}><Menu size={21} /></button><NativeWindowControls /></div>
    <div className="paper-scroll"><div className="paper-content">{task && <PaperTask task={task} />}</div></div>
  </section></main>;
}
