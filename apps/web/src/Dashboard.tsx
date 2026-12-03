import { compareDeadlines } from "@timoza/utils";
import { statistics } from "@timoza/core";
import { Button, Countdown, Empty } from "@timoza/ui";
import { dateKey, formatDate } from "@timoza/utils";
import {
  Activity,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronRight,
  Clock3,
  Flag,
  Plus,
  StickyNote,
  Sun,
  Target,
} from "lucide-react";
import { useState } from "react";
import { MiniCalendar, PageHeading, TaskRow, TrendChart } from "./components";
import { useApp } from "./context";
import { useUI } from "./state";
export function Dashboard() {
  const { snapshot, settings, now, edit, execute } = useApp();
  const { setPage } = useUI();
  const [note, setNote] = useState("");
  const tasks = snapshot.data.tasks.filter((t) => !t.deletedAt && !t.archived);
  const stats = statistics(snapshot.data.tasks, settings.timezone, now);
  const upcoming = tasks
    .filter((t) => t.status === "open")
    .sort((a, b) => compareDeadlines(a, b));
  const next = upcoming.find((t) => Date.parse(t.deadline) > now);
  const today = tasks.filter(
    (t) =>
      dateKey(t.deadline, settings.timezone) ===
      dateKey(now, settings.timezone),
  );
  const events = snapshot.data.task_events
    .slice()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 4);
  const notes = snapshot.data.task_notes.filter((n) => !n.taskId);
  return (
    <>
      <PageHeading
        eyebrow={formatDate(now, settings.timezone, {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric",
        })}
        title="A little focus. A lot of possibility."
        description="Your time, your priorities. Let’s make today count."
      >
        <Button variant="secondary" onClick={() => setPage("calendar")}>
          <CalendarDays size={16} />
          View calendar
        </Button>
      </PageHeading>
      <div className="stats-grid">
        {[
          {
            label: "Total tasks",
            value: stats.total,
            icon: Flag,
            detail: "Across your workspace",
            tone: "neutral",
          },
          {
            label: "Completed",
            value: stats.completed,
            icon: CheckCheck,
            detail: `${stats.rate}% completion rate`,
            tone: "mint",
          },
          {
            label: "Due today",
            value: stats.today,
            icon: CalendarDays,
            detail: "A clear view of your day",
            tone: "blue",
          },
          {
            label: "Overdue",
            value: stats.overdue,
            icon: Clock3,
            detail: stats.overdue
              ? "Ready for a fresh plan"
              : "You’re all caught up",
            tone: "peach",
          },
        ].map((s) => (
          <div className="stat-card" key={s.label}>
            <div className="stat-top">
              <span>{s.label}</span>
              <span className={`stat-icon ${s.tone}`}>
                <s.icon size={18} />
              </span>
            </div>
            <strong>{s.value.toString().padStart(2, "0")}</strong>
            <small>{s.detail}</small>
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        <div className="dashboard-main">
          <section className="next-deadline">
            <div className="next-copy">
              <div className="eyebrow">
                <span className="live-dot" />
                NEXT ON YOUR HORIZON
              </div>
              <h2>{next?.title ?? "Your next chapter starts here."}</h2>
              <p>
                {next
                  ? formatDate(next.deadline, settings.timezone, {
                      dateStyle: settings.dateFormat,
                      timeStyle: "short",
                      hour12: !settings.hour24,
                    })
                  : "Give an important task a deadline. We’ll keep it in sight."}
              </p>
              {next ? (
                <button className="text-link" onClick={() => edit(next)}>
                  View task details <ChevronRight size={15} />
                </button>
              ) : (
                <Button onClick={() => edit()}>
                  <Plus size={16} />
                  Add your first task
                </Button>
              )}
            </div>
            {next ? (
              <Countdown deadline={next.deadline} now={now} large />
            ) : (
              <div className="horizon-art" aria-hidden="true">
                <div />
                <div />
                <div />
                <Clock3 />
              </div>
            )}
          </section>
          <section className="panel upcoming-panel">
            <div className="section-heading">
              <div className="row">
                <h2>Upcoming deadlines</h2>
                <span className="count-badge">{upcoming.length}</span>
              </div>
              <button
                className="text-link muted"
                onClick={() => setPage("tasks")}
              >
                View all tasks <ChevronRight size={15} />
              </button>
            </div>
            {upcoming.length ? (
              <div className="task-list">
                {upcoming.slice(0, 5).map((t) => (
                  <TaskRow key={t.id} task={t} />
                ))}
              </div>
            ) : (
              <Empty
                title="A clear horizon"
                text="Big projects and small steps belong here. Start with one task."
                action={() => edit()}
              />
            )}
            <button className="inline-add" onClick={() => edit()}>
              <Plus size={16} />
              Add a new task
            </button>
          </section>
          <div className="dashboard-bottom">
            <section className="panel">
              <div className="section-heading">
                <h2>Your weekly rhythm</h2>
                <span className="muted">Last 7 days</span>
              </div>
              <div className="chart-summary">
                <strong>{stats.rangeCompleted}</strong>
                <span>tasks completed</span>
                <span className="chart-legend">
                  <i />
                  Created <i />
                  Completed
                </span>
              </div>
              <TrendChart trend={stats.trend} />
              <p className="chart-footnote">
                {stats.start} — {stats.end} · {settings.timezone}
              </p>
            </section>
            <section className="panel activity-panel">
              <div className="section-heading">
                <h2>Recent activity</h2>
                <Activity size={17} />
              </div>
              {events.length ? (
                <div className="activity-list">
                  {events.map((e) => (
                    <div key={e.id}>
                      <span
                        className={`activity-icon ${e.kind === "completed" ? "mint" : ""}`}
                      >
                        {e.kind === "completed" ? (
                          <Check size={14} />
                        ) : (
                          <Plus size={14} />
                        )}
                      </span>
                      <div>
                        <p>{e.title}</p>
                        <small className="capitalize">
                          {e.kind.replaceAll("_", " ")} ·{" "}
                          {formatDate(e.createdAt, settings.timezone, {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="quiet-empty">
                  <Target size={27} />
                  <p>Progress starts with a first step.</p>
                  <small>Your task activity will appear here.</small>
                </div>
              )}
              <button
                className="text-link muted"
                onClick={() => setPage("history")}
              >
                Open history <ChevronRight size={15} />
              </button>
            </section>
          </div>
        </div>
        <aside className="dashboard-aside">
          <section className="panel">
            <MiniCalendar />
          </section>
          <section className="panel today-panel">
            <div className="section-heading">
              <h2>
                <Sun size={17} />
                Today’s focus
              </h2>
              <span className="count-badge">{today.length}</span>
            </div>
            {today.length ? (
              today.slice(0, 4).map((t) => (
                <button
                  className="schedule-item"
                  key={t.id}
                  onClick={() => edit(t)}
                >
                  <span>
                    {formatDate(t.deadline, settings.timezone, {
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: !settings.hour24,
                    })}
                  </span>
                  <strong>{t.title}</strong>
                  <i className={`schedule-priority ${t.priority}`} />
                </button>
              ))
            ) : (
              <p className="aside-empty">
                A little breathing room.
                <br />
                Add a task for today when you’re ready.
              </p>
            )}
            <button
              className="text-link"
              onClick={() => edit(undefined, dateKey(now, settings.timezone))}
            >
              <Plus size={15} />
              Plan your day
            </button>
          </section>
          <section className="panel notes-panel">
            <div className="section-heading">
              <h2>
                <StickyNote size={17} />A quick thought
              </h2>
              <span className="muted">Just for you</span>
            </div>
            {notes.slice(-2).map((n) => (
              <p className="quick-note" key={n.id}>
                {n.text}
              </p>
            ))}
            <textarea
              aria-label="Quick note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder="An idea, a reminder, a little inspiration…"
            />
            <div className="row">
              <small className="muted">Saved in this workspace</small>
              <Button
                size="sm"
                variant="ghost"
                disabled={!note.trim()}
                onClick={async () => {
                  await execute({ type: "note", taskId: null, text: note });
                  setNote("");
                }}
              >
                Save note
              </Button>
            </div>
          </section>
          <div className="gentle-message">
            <span>✦</span>
            <p>
              Small steps, taken daily,
              <br />
              become something remarkable.
            </p>
            <small>KEEP YOUR PROGRESS MOVING</small>
          </div>
        </aside>
      </div>
    </>
  );
}
