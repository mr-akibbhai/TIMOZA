import { useMemo, useState } from "react";
import { Check, Clock3, Download, History as HistoryIcon, Search } from "lucide-react";
import { priorities, type TaskEvent } from "@timoza/types";
import { Button, Empty, Modal } from "@timoza/ui";
import { csv, dateKey, download, formatDate } from "@timoza/utils";
import { PageHeading } from "./components";
import { useApp } from "./context";
import "./note-workspace.css";

export function History() {
  const { snapshot, settings, edit, execute, confirm } = useApp();
  const [search, setSearch] = useState(""), [kind, setKind] = useState("all"), [date, setDate] = useState("");
  const [category, setCategory] = useState("all"), [priority, setPriority] = useState("all");
  const [visibility, setVisibility] = useState("visible"), [selected, setSelected] = useState<Set<string>>(new Set());
  const [detail, setDetail] = useState<TaskEvent | null>(null);
  const hidden = useMemo(() => new Set(snapshot.hiddenHistoryIds ?? []), [snapshot.hiddenHistoryIds]);
  const tasks = useMemo(() => new Map(snapshot.data.tasks.map((t) => [t.id, t])), [snapshot.data.tasks]);
  const events = useMemo(() => snapshot.data.task_events.filter((e) => {
    const task = tasks.get(e.taskId);
    return `${e.title} ${e.detail} ${e.context?.description ?? ""} ${e.context?.workspaceName ?? ""}`.toLowerCase().includes(search.toLowerCase()) &&
      (kind === "all" || e.kind === kind) && (!date || dateKey(e.createdAt, settings.timezone) === date) &&
      (category === "all" || task?.categoryId === category) && (priority === "all" || task?.priority === priority) &&
      (visibility === "all" || (visibility === "hidden" ? hidden.has(e.id) : !hidden.has(e.id)));
  }).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)), [snapshot.data.task_events, tasks, search, kind, date, category, priority, visibility, hidden, settings.timezone]);
  const unhidden = useMemo(() => snapshot.data.task_events.filter((e) => !hidden.has(e.id)).map((e) => e.id), [snapshot.data.task_events, hidden]);
  const selectedVisible = [...selected].filter((id) => !hidden.has(id)), selectedHidden = [...selected].filter((id) => hidden.has(id));
  const setVisibilityFor = async (ids: string[], hidden: boolean) => { await execute({ type: "historyVisibility", ids, hidden }); setSelected(new Set()); };
  const askHide = (ids: string[], all = false) => confirm(all ? "Clear all history from this view?" : "Hide selected history?",
    `Hide ${ids.length} existing activity entries for this account on this device${all ? ", including entries outside the current filters" : ""}. No records will be permanently removed. Active tasks, notes, audit history and synchronization records stay intact. Choose Hidden history to restore visibility.`,
    () => setVisibilityFor(ids, true));
  const pretty = (iso: string) => formatDate(iso, settings.timezone, { dateStyle: settings.dateFormat, timeStyle: "short", hour12: !settings.hour24 });
  return <>
    <PageHeading eyebrow="EVERY STEP IS PART OF THE STORY" title="Progress, remembered." description="Completed, deleted and cancelled tasks stay in your account history.">
      <Button variant="secondary" onClick={() => download("timoza-history.csv", csv([["Time", "Task", "Activity", "Detail", "Original deadline", "Note at event"],
        ...events.map((e) => [e.createdAt, e.title, e.kind, e.detail, e.context?.deadline ?? "", e.context?.workspaceName ?? ""])]), "text/csv")}><Download size={16} />Export history</Button>
    </PageHeading>
    <section className="panel">
      <div className="filters">
        <label className="search-field"><Search size={16} /><input aria-label="Search history" placeholder="Find a task, note or description…" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <select aria-label="Filter activity" value={kind} onChange={(e) => setKind(e.target.value)}><option value="all">All activities</option>
          {["created", "updated", "completed", "overdue", "cancelled", "reopened", "rescheduled", "priority_changed", "category_changed", "archived", "unarchived", "deleted", "note_added", "skipped"].map((k) => <option key={k} value={k}>{k.replaceAll("_", " ")}</option>)}
        </select>
        <input type="date" aria-label="Filter history date" value={date} onChange={(e) => setDate(e.target.value)} />
        <select aria-label="History category" value={category} onChange={(e) => setCategory(e.target.value)}><option value="all">All categories</option>{snapshot.data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select aria-label="History priority" value={priority} onChange={(e) => setPriority(e.target.value)}><option value="all">All priorities</option>{priorities.map((p) => <option key={p}>{p}</option>)}</select>
        <select aria-label="History visibility" value={visibility} onChange={(e) => { setVisibility(e.target.value); setSelected(new Set()); }}><option value="visible">Visible history</option><option value="hidden">Hidden history</option><option value="all">All retained history</option></select>
      </div>
      <div className="history-tools">
        <label><input type="checkbox" aria-label="Select all shown history" checked={events.length > 0 && events.every((e) => selected.has(e.id))} onChange={(e) => setSelected(e.target.checked ? new Set(events.map((e) => e.id)) : new Set())} />Select shown</label>
        <Button size="sm" variant="ghost" disabled={!selectedVisible.length} onClick={() => askHide(selectedVisible)}>Hide selected ({selectedVisible.length})</Button>
        <Button size="sm" variant="ghost" disabled={!selectedHidden.length} onClick={() => void setVisibilityFor(selectedHidden, false).catch(() => {})}>Restore selected</Button>
        <Button size="sm" variant="ghost" disabled={!unhidden.length} onClick={() => askHide(unhidden, true)}>Clear history view</Button>
      </div>
      <p className="muted">History is append-only. Hide controls affect this account’s view on this device; retained audit records and active tasks are preserved.</p>
      <div className="history-timeline">
        {events.map((e, i) => <div key={e.id}>
          {(!events[i - 1] || dateKey(events[i - 1].createdAt, settings.timezone) !== dateKey(e.createdAt, settings.timezone)) && <h3 className="history-day">{formatDate(e.createdAt, settings.timezone, { dateStyle: "long" })}</h3>}
          <article className="history-entry" data-testid={`history-entry-${e.id}`}>
            <div className="history-entry-controls"><label><input className="history-entry-select" type="checkbox" aria-label={`Select history: ${e.title}, ${e.kind.replaceAll("_", " ")}, ${pretty(e.createdAt)}`} checked={selected.has(e.id)} onChange={(event) => setSelected((prior) => { const next = new Set(prior); event.target.checked ? next.add(e.id) : next.delete(e.id); return next; })} />{hidden.has(e.id) ? "Hidden on this device" : "Activity record"}</label>
              <button onClick={() => void setVisibilityFor([e.id], !hidden.has(e.id)).catch(() => {})}>{hidden.has(e.id) ? "Restore entry" : "Hide entry"}</button>
            </div>
            <button className="history-event" onClick={() => setDetail(e)}>
              <span className={`history-icon ${e.kind === "completed" ? "mint" : e.kind === "overdue" ? "peach" : ""}`}>{e.kind === "completed" ? <Check size={17} /> : e.kind === "overdue" ? <Clock3 size={17} /> : <HistoryIcon size={17} />}</span>
              <div><span className="capitalize">{e.kind.replaceAll("_", " ")}</span><h3>{e.title}</h3><p>{e.detail}</p></div><time>{formatDate(e.createdAt, settings.timezone, { timeStyle: "short", hour12: !settings.hour24 })}</time>
            </button>
            <div className="history-context">{e.context ? <>
              <p>Deadline at event: {pretty(e.context.deadline)} · Note: {e.context.workspaceName ?? "Inbox"}</p>
              {e.context.completedAt && <p>Completed: {pretty(e.context.completedAt)}</p>}
              <p className="history-context-description" title={e.context.description}>{e.context.description}</p>
            </> : <p>Earlier record · original deadline and note snapshot unavailable.</p>}</div>
          </article>
        </div>)}
      </div>
      {!events.length && <Empty title="No history in this view" text="Adjust your filters or choose Hidden history to restore entries." />}
    </section>
    <Modal open={!!detail} onOpenChange={(open) => { if (!open) setDetail(null); }} title={detail?.title ?? "History details"} description="Retained activity snapshot">
      {detail && <div className="history-snapshot"><p>{detail.detail}</p><p>Recorded: {pretty(detail.createdAt)}</p>
        {detail.context ? <><p>Original deadline: {pretty(detail.context.deadline)}</p><p>Note at event: {detail.context.workspaceName ?? "Inbox"}</p><p>{detail.context.description}</p>{detail.context.completedAt && <p>Completed: {pretty(detail.context.completedAt)}</p>}</> : <p>This older activity has no original description/deadline/note snapshot. Its stored record is preserved.</p>}
        {snapshot.data.tasks.some((t) => t.id === detail.taskId && !t.deletedAt) && <Button variant="secondary" onClick={() => { const task = snapshot.data.tasks.find((t) => t.id === detail.taskId)!; setDetail(null); edit(task); }}>Open current task</Button>}
      </div>}
    </Modal>
  </>;
}
