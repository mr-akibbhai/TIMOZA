import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Archive, Check, Clock3, Ellipsis, ExternalLink, Pencil, Plus, RotateCcw, Settings2 } from "lucide-react";
import { Button, Countdown, Modal } from "@timoza/ui";
import { taskState } from "@timoza/core";
import type { Task, Workspace } from "@timoza/types";
import { formatDate, fromLocalInput, orderNoteTasks, toLocalInput, UNNAMED_NOTE } from "@timoza/utils";
import { NativeWindowControls } from "./NativeWindowControls";
import { useApp } from "./context";
import "./paper-note.css";

function DeadlineEditor({ task, close }: { task: Task; close: () => void }) {
  const { execute } = useApp();
  const [value, setValue] = useState(toLocalInput(task.deadline, task.timezone));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return <Modal open title="Change deadline" onOpenChange={open => { if (!open && !busy) close(); }}>
    <form className="task-form" onSubmit={async e => {
      e.preventDefault();
      if (busy) return;
      setError("");
      setBusy(true);
      try {
        await execute({ type: "editTask", id: task.id, expectedVersion: task.version,
          input: { ...task, deadline: fromLocalInput(value, task.timezone) } });
        close();
      } catch (error) {
        setError(error instanceof Error ? error.message : "Could not save the deadline.");
      } finally { setBusy(false); }
    }}>
      <label>Deadline ({task.timezone})
        <input autoFocus required type="datetime-local" value={value} onChange={e => setValue(e.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="form-footer"><Button type="button" variant="ghost" disabled={busy} onClick={close}>Cancel</Button>
        <Button type="submit" disabled={busy}>Save deadline</Button></div>
    </form>
  </Modal>;
}

export function PaperTask({ task }: { task: Task }) {
  const { now, edit, execute } = useApp();
  const [deadline, setDeadline] = useState<Task | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pendingCompletion, setPendingCompletion] = useState<boolean | null>(null);
  const done = task.status === "completed";
  const topics = task.syllabusMode === "text" ? [] : task.checklist ?? [];
  const syllabus = task.syllabusMode === "topics" ? "" : task.description;
  async function run(command: Parameters<typeof execute>[0]) {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await execute(command); }
    catch (error) { setError(error instanceof Error ? error.message : "Could not update the task."); }
    finally { setBusy(false); }
  }

  return <article className={`paper-task${done ? " is-done" : ""}`} data-task-state={taskState(task, now)} data-testid={`paper-task-${task.id}`}>
    <div className="paper-task-heading">
      <h3 className="paper-task-title">{task.title}</h3>
      <label className="paper-completion">
        <input type="checkbox" aria-label={`Completed: ${task.title}`}
          checked={pendingCompletion ?? done} disabled={busy || task.archived || task.status === "cancelled"}
          onChange={e => {
            const checked = e.target.checked;
            setPendingCompletion(checked);
            void run({ type: "taskAction", id: task.id, action: checked ? "complete" : "reopen" })
              .finally(() => setPendingCompletion(null));
          }} />
      </label>
    </div>
    {task.shortDescription?.trim() && <p className="paper-description">{task.shortDescription}</p>}
    {syllabus.trim() && <p className="paper-syllabus-text">{syllabus}</p>}
    {topics.length > 0 && <ul className="paper-topics" aria-label={`Syllabus topics for ${task.title}`}>
      {topics.map(item => <li key={item.id}><label>
        <input type="checkbox" checked={item.done} disabled={busy || task.archived}
          onChange={e => void run({ type: "checkItem", taskId: task.id, itemId: item.id, done: e.target.checked })} />
        <span>{item.text}</span>
      </label></li>)}
    </ul>}
    {task.status === "open" && !task.archived && <div className="paper-countdown" data-deadline={task.deadline} aria-label={`Countdown for ${task.title}`} title={`Deadline: ${task.timezone}`}><Countdown deadline={task.deadline} now={now} /></div>}
    <div className="paper-task-controls">
      <button type="button" aria-label={`Edit ${task.title}`} onClick={() => edit(task)}><Pencil size={15} />Edit</button>
      <button type="button" aria-label={`Change deadline for ${task.title}`} title="Change deadline" onClick={() => setDeadline(task)}>
        <Clock3 size={16} />
        <time dateTime={task.deadline}>{formatDate(task.deadline, task.timezone, { dateStyle: "medium", timeStyle: "short" })}</time>
      </button>
      {task.archived ? <button type="button" disabled={busy} onClick={() => void run({ type: "restoreTask", id: task.id })}><RotateCcw size={15} />Restore</button> : <>
        {task.status === "cancelled" && <button type="button" aria-label={`Mark ${task.title} Active`} disabled={busy}
          onClick={() => void run({ type: "taskAction", id: task.id, action: "reopen" })}><RotateCcw size={15} />Undo</button>}
        <button type="button" aria-label={`Archive ${task.title}`} disabled={busy} onClick={() => void run({ type: "taskAction", id: task.id, action: "archive" })}><Archive size={15} />Archive</button>
      </>}
    </div>
    {error && <p role="alert">{error}</p>}
    {deadline && <DeadlineEditor task={deadline} close={() => setDeadline(null)} />}
  </article>;
}

const colors = [["White", "#ffffff"], ["Black", "#171717"], ["Grey", "#dedfe2"], ["Lavender", "#e9e1fa"], ["Sage", "#dcebe0"], ["Peach", "#f9e1d3"]];
function foreground(color: string) {
  const rgb = [1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16) / 255);
  const [r, g, b] = rgb.map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000000" : "#ffffff";
}

export function NoteOptions({ workspace, close, native }: { workspace: Workspace; close: () => void; native: boolean }) {
  const { execute, snapshot, confirm } = useApp();
  const [title, setTitle] = useState(workspace.name);
  const [color, setColor] = useState(workspace.customColor ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [destination, setDestination] = useState("");
  const [mode, setMode] = useState(workspace.layout.mode);
  const [savingMode, setSavingMode] = useState(false);
  useEffect(() => {
    if (!native) return;
    let active = true;
    setMode(workspace.layout.mode);
    setSavingMode(false);
    void window.timoza?.workspacePreferences(snapshot.userId, workspace.id)
      .then(prefs => { if (active) setMode(prefs.mode); }).catch(() => {});
    return () => { active = false; };
  }, [native, snapshot.userId, workspace.id]);
  return <Modal open title="Note options" onOpenChange={open => { if (!open && !busy) close(); }}>
    <form className="task-form" onSubmit={async e => {
      e.preventDefault();
      setBusy(true);
      setError("");
      try { await execute({ type: "workspace", id: workspace.id, name: title.trim() || UNNAMED_NOTE, customColor: color || null }); close(); }
      catch (error) { setError(error instanceof Error ? error.message : "Could not save the note."); }
      finally { setBusy(false); }
    }}>
      <label>Note name<input maxLength={80} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <fieldset><legend>Note color</legend>
        <div className="note-swatches">
          {colors.map(([label, value]) => <button key={label} type="button" aria-label={label} aria-pressed={color === value} style={{ background: value, color: foreground(value) }} onClick={() => setColor(value)}>{color === value && <Check size={16} />}</button>)}
        </div>
        <label className="custom-color">Custom color<input type="color" value={color || "#e9e1fa"} onChange={e => setColor(e.target.value)} /></label>
        <Button type="button" variant="ghost" onClick={() => setColor("")}>Use theme default</Button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="form-footer"><Button type="button" variant="ghost" disabled={busy} onClick={close}>Cancel</Button><Button type="submit" disabled={busy}>Save note</Button></div>
    </form>
    <details className="task-advanced">
      <summary>Manage note</summary>
      {native && <label>Note display mode<select aria-label="Note display mode" disabled={savingMode} value={mode} onChange={async e => {
        if (!window.timoza) return;
        const previous = mode;
        const selected = e.target.value as Workspace["layout"]["mode"];
        setMode(selected);
        setSavingMode(true);
        setError("");
        try { setMode((await window.timoza.workspacePreferences(snapshot.userId, workspace.id, { mode: selected })).mode); }
        catch (error) {
          setMode(previous);
          setError(error instanceof Error ? error.message : "Could not change the note size.");
        } finally { setSavingMode(false); }
      }}><option>compact</option><option>normal</option><option>expanded</option></select></label>}
      {native && <Button variant="ghost" onClick={() => {
        void window.timoza?.workspaceWindow("close", snapshot.userId, workspace.id)
          .then(close).catch(() => setError("Could not close the note."));
      }}>Close note</Button>}
      <label>Move tasks to<select value={destination} onChange={e => setDestination(e.target.value)}>
        <option value="">My Tasks</option>
        {snapshot.data.workspaces.filter(w => w.id !== workspace.id && !w.layout.closed).map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
      </select></label>
      <Button variant="secondary" onClick={() => confirm("Archive note?", "Its tasks and history will be kept.", async () => {
        await execute({ type: "archiveWorkspace", id: workspace.id, destinationId: destination || null });
        close();
      })}>Archive note</Button>
    </details>
  </Modal>;
}

export function PaperNote({ workspace, native = false }: { workspace: Workspace; native?: boolean }) {
  const { snapshot, openHistory, edit } = useApp();
  const [options, setOptions] = useState(false);
  const list = useRef<HTMLDivElement>(null), content = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tasks = useMemo(() => {
    const ids = new Set(snapshot.data.task_cards.filter(c => c.workspaceId === workspace.id).map(c => c.taskId));
    return orderNoteTasks(snapshot.data.tasks.filter(t => ids.has(t.id) && t.status !== "cancelled" && !t.archived && !t.deletedAt));
  }, [snapshot.data.task_cards, snapshot.data.tasks, workspace.id]);
  useEffect(() => {
    if (!native) return;
    let active = true;
    void window.timoza!.workspacePreferences(snapshot.userId, workspace.id).then(p => {
      if (active && list.current) list.current.scrollTop = p.scrollTop;
    }).catch(() => {});
    const observer = new ResizeObserver(() => {
      if (content.current) void window.timoza!.fitWorkspace(snapshot.userId, workspace.id, Math.ceil(content.current.scrollHeight + 58)).catch(() => {});
    });
    if (content.current) observer.observe(content.current);
    return () => { active = false; observer.disconnect(); if (timer.current) clearTimeout(timer.current); };
  }, [native, snapshot.userId, workspace.id]);
  const style = workspace.customColor ? { "--note-paper": workspace.customColor, "--note-ink": foreground(workspace.customColor) } as CSSProperties : undefined;
  return <section className={`paper-note tone-${workspace.color}`} style={style} aria-label={`Task note ${workspace.name}`}>
    <div className="paper-drag-strip">
      <button className="paper-icon" aria-label="Open My Tasks" title="My Tasks" onClick={() => openHistory(workspace.id)}><Ellipsis size={22} /></button>
      <h2 className="paper-note-name">{workspace.name}</h2>
      {!native && window.timoza && <button className="paper-icon" aria-label={`Open ${workspace.name} on desktop`} title="Open on desktop" onClick={() => void window.timoza!.workspaceWindow("open", snapshot.userId, workspace.id).catch(() => {})}><ExternalLink size={16} /></button>}
      <button type="button" className="paper-icon" aria-label="Add Task" title="Add Task" onClick={() => edit(undefined, undefined, workspace.id)}>
        <Plus size={16} aria-hidden="true" />
      </button>
      <button className="paper-icon" aria-label="Note options" title="Note options" onClick={() => setOptions(true)}><Settings2 size={17} /></button>
      {native && <NativeWindowControls />}
    </div>
    <div className="paper-scroll" ref={list} tabIndex={0} aria-label={`Tasks in ${workspace.name}`} onScroll={() => {
      if (!native) return;
      if (timer.current) clearTimeout(timer.current);
      const scrollTop = list.current?.scrollTop ?? 0;
      timer.current = setTimeout(() => void window.timoza!.workspacePreferences(snapshot.userId, workspace.id, { scrollTop }).catch(() => {}), 200);
    }}><div ref={content} className="paper-content">
      {tasks.map(task => <PaperTask key={task.id} task={task} />)}
      {!tasks.length && <p className="paper-empty">No tasks in this note yet.</p>}
    </div></div>
    {options && <NoteOptions key={snapshot.userId + workspace.id} workspace={workspace} native={native} close={() => setOptions(false)} />}
  </section>;
}

export function LegacyPaperNote({ taskId }: { taskId: string }) {
  const { snapshot, openHistory } = useApp();
  const task = snapshot.data.tasks.find(t => t.id === taskId && !t.deletedAt);
  return <main className="floating-workspace-route"><section className="paper-note tone-mint">
    <div className="paper-drag-strip"><button className="paper-icon" aria-label="Open My Tasks" onClick={() => openHistory()}><Ellipsis size={22} /></button><NativeWindowControls /></div>
    <div className="paper-scroll"><div className="paper-content">{task && <PaperTask task={task} />}</div></div>
  </section></main>;
}
