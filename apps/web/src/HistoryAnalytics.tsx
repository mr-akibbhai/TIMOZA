import { statistics, taskState } from "@timoza/core";
import { priorities } from "@timoza/types";
import { dateKey } from "@timoza/utils";
import { Target, TrendingUp } from "lucide-react";
import { useState } from "react";
import { PageHeading, TrendChart } from "./components";
import { useApp } from "./context";
export { History } from "./HistoryView";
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
