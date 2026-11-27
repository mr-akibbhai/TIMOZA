import { statistics, taskState } from "@timoza/core";
import { priorities } from "@timoza/types";
import { Button, Empty } from "@timoza/ui";
import { csv, dateKey, download, formatDate } from "@timoza/utils";
import {
  Check,
  Clock3,
  Download,
  History as HistoryIcon,
  Search,
  Target,
  TrendingUp,
} from "lucide-react";
import { useState } from "react";
import { PageHeading, TrendChart } from "./components";
import { useApp } from "./context";
export function History() {
  const { snapshot, settings, edit } = useApp();
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("all");
  const [date, setDate] = useState("");
  const [category, setCategory] = useState("all");
  const [priority, setPriority] = useState("all");
  const events = snapshot.data.task_events
    .filter((e) => {
      const t = snapshot.data.tasks.find((t) => t.id === e.taskId);
      return (
        e.title.toLowerCase().includes(search.toLowerCase()) &&
        (kind === "all" || e.kind === kind) &&
        (!date || dateKey(e.createdAt, settings.timezone) === date) &&
        (category === "all" || t?.categoryId === category) &&
        (priority === "all" || t?.priority === priority)
      );
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return (
    <>
      <PageHeading
        eyebrow="EVERY STEP IS PART OF THE STORY"
        title="Progress, remembered."
        description="Your permanent activity record. Completed, overdue, and everything in between."
      >
        <Button
          variant="secondary"
          onClick={() =>
            download(
              "timoza-history.csv",
              csv([
                ["Time", "Task", "Activity", "Detail"],
                ...events.map((e) => [e.createdAt, e.title, e.kind, e.detail]),
              ]),
              "text/csv",
            )
          }
        >
          <Download size={16} />
          Export history
        </Button>
      </PageHeading>
      <section className="panel">
        <div className="filters">
          <label className="search-field">
            <Search size={16} />
            <input
              placeholder="Find a task in history…"
              aria-label="Search history"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter activity"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            <option value="all">All activities</option>
            {[
              "created",
              "completed",
              "overdue",
              "cancelled",
              "reopened",
              "rescheduled",
              "priority_changed",
              "category_changed",
              "archived",
              "deleted",
              "skipped",
            ].map((k) => (
              <option key={k} value={k}>
                {k.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Filter history date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <select
            aria-label="History category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="all">All categories</option>
            {snapshot.data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="History priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          >
            <option value="all">All priorities</option>
            {priorities.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </div>
        <div className="history-timeline">
          {events.map((e, i) => {
            const day = dateKey(e.createdAt, settings.timezone);
            const previous = events[i - 1];
            return (
              <div key={e.id}>
                {(!previous ||
                  dateKey(previous.createdAt, settings.timezone) !== day) && (
                  <h3 className="history-day">
                    {formatDate(e.createdAt, settings.timezone, {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </h3>
                )}
                <button
                  className="history-event"
                  onClick={() => {
                    const t = snapshot.data.tasks.find(
                      (t) => t.id === e.taskId,
                    );
                    if (t) edit(t);
                  }}
                >
                  <span
                    className={`history-icon ${e.kind === "completed" ? "mint" : e.kind === "overdue" ? "peach" : ""}`}
                  >
                    {e.kind === "completed" ? (
                      <Check size={17} />
                    ) : e.kind === "overdue" ? (
                      <Clock3 size={17} />
                    ) : (
                      <HistoryIcon size={17} />
                    )}
                  </span>
                  <div>
                    <span className="capitalize">
                      {e.kind.replaceAll("_", " ")}
                    </span>
                    <h3>{e.title}</h3>
                    <p>{e.detail}</p>
                  </div>
                  <time>
                    {formatDate(e.createdAt, settings.timezone, {
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: !settings.hour24,
                    })}
                  </time>
                </button>
              </div>
            );
          })}
        </div>
        {!events.length && (
          <Empty
            title="Your story is just beginning"
            text="Task changes appear here automatically and stay permanently."
          />
        )}
      </section>
    </>
  );
}
export function Analytics() {
  const { snapshot, settings, now } = useApp();
  const [days, setDays] = useState(7);
  const tasks = snapshot.data.tasks.filter((t) => !t.deletedAt);
  const stats = statistics(tasks, settings.timezone, now, days);
  const inRange = (iso: string | null) =>
    !!iso &&
    dateKey(iso, settings.timezone) >= stats.start &&
    dateKey(iso, settings.timezone) <= stats.end;
  const completed = tasks.filter(
    (t) => t.status === "completed" && inRange(t.completedAt),
  );
  const overdue = tasks.filter(
    (t) => taskState(t, now) === "overdue" && inRange(t.deadline),
  );
  const breakdown = (field: "categoryId" | "priority") => {
    const rows =
      field === "categoryId"
        ? [
            ...snapshot.data.categories.map((c) => ({
              id: c.id,
              name: c.name,
              color: c.color,
            })),
            { id: null, name: "Uncategorized", color: "#8c9ba5" },
          ]
        : priorities.map((p, i) => ({
            id: p,
            name: p,
            color: ["#ec8c91", "#eab579", "#b4a2e7", "#83b8c7"][i],
          }));
    return (
      <div className="breakdown">
        {rows.map((r) => {
          const n = completed.filter((t) => t[field] === r.id).length;
          return (
            <div key={r.id ?? "none"}>
              <div>
                <span>
                  <i style={{ background: r.color }} />
                  {r.name}
                </span>
                <strong>{n}</strong>
              </div>
              <div className="progress-track">
                <span
                  style={{
                    width: `${completed.length ? (n / completed.length) * 100 : 0}%`,
                    background: r.color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  };
  return (
    <>
      <PageHeading
        eyebrow="A CLEARER PICTURE OF YOUR PROGRESS"
        title="Find your rhythm."
        description={`${stats.start} — ${stats.end} · ${settings.timezone}`}
      >
        <select
          aria-label="Analytics date range"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          <option value={1}>Today</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
        </select>
      </PageHeading>
      <div className="stats-grid">
        <div className="stat-card">
          <span>Completed in range</span>
          <strong>{completed.length}</strong>
          <small>By completion timestamp</small>
        </div>
        <div className="stat-card">
          <span>Created in range</span>
          <strong>{stats.trend.reduce((n, d) => n + d.created, 0)}</strong>
          <small>By creation timestamp</small>
        </div>
        <div className="stat-card">
          <span>Currently overdue in range</span>
          <strong>{overdue.length}</strong>
          <small>Open tasks with deadlines in range</small>
        </div>
        <div className="stat-card">
          <span>All-time completion rate</span>
          <strong>{stats.rate}%</strong>
          <small>Completed ÷ non-cancelled tasks</small>
        </div>
      </div>
      <section className="panel">
        <div className="section-heading">
          <h2>Creation & completion trends</h2>
          <span className="chart-legend">
            <i />
            Created <i />
            Completed
          </span>
        </div>
        <TrendChart trend={stats.trend} />
        <p className="chart-footnote">
          Counts per calendar day in {settings.timezone}. Deleted tasks are
          excluded; archived tasks are included.
        </p>
      </section>
      <div className="two-columns">
        <section className="panel">
          <div className="section-heading">
            <h2>Completions by category</h2>
            <Target size={17} />
          </div>
          {breakdown("categoryId")}
        </section>
        <section className="panel">
          <div className="section-heading">
            <h2>Completions by priority</h2>
            <TrendingUp size={17} />
          </div>
          {breakdown("priority")}
        </section>
      </div>
    </>
  );
}
