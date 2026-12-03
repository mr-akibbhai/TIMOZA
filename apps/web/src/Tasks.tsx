import { compareDeadlines } from "@timoza/utils";
import { taskState } from "@timoza/core";
import { priorities } from "@timoza/types";
import { Button, Countdown, Empty } from "@timoza/ui";
import { formatDate } from "@timoza/utils";
import { Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeading, TaskRow } from "./components";
import { useApp } from "./context";
import { useUI } from "./state";
export function Tasks() {
  const { snapshot, now, edit } = useApp();
  const { search, setSearch } = useUI();
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("all");
  const [priority, setPriority] = useState("all");
  const [sort, setSort] = useState("deadline");
  const [archived, setArchived] = useState(false);
  const tasks = useMemo(
    () =>
      snapshot.data.tasks
        .filter(
          (t) =>
            !t.deletedAt &&
            t.archived === archived &&
            (status === "all" || taskState(t, now) === status) &&
            (category === "all" || t.categoryId === category) &&
            (priority === "all" || t.priority === priority) &&
            `${t.title} ${t.description} ${t.labels.join(" ")}`
              .toLowerCase()
              .includes(search.toLowerCase()),
        )
        .sort((a, b) =>
          sort === "title"
            ? a.title.localeCompare(b.title)
            : sort === "priority"
              ? priorities.indexOf(a.priority) - priorities.indexOf(b.priority)
              : sort === "newest"
                ? Date.parse(b.createdAt) - Date.parse(a.createdAt)
                : compareDeadlines(a, b),
        ),
    [snapshot, now, status, category, priority, sort, search, archived],
  );
  return (
    <>
      <PageHeading
        eyebrow="A PLACE FOR EVERY PRIORITY"
        title="Your tasks, in focus."
        description="Turn what’s on your mind into your next clear step."
      >
        <Button onClick={() => edit()}>
          <Plus size={16} />
          New task
        </Button>
      </PageHeading>
      <div className="tabs">
        {[
          "all",
          "upcoming",
          "due soon",
          "overdue",
          "completed",
          "cancelled",
        ].map((s) => (
          <button
            key={s}
            className={status === s ? "active" : ""}
            onClick={() => setStatus(s)}
          >
            {s === "all" ? "All tasks" : s}
          </button>
        ))}
        <button
          className={archived ? "active" : ""}
          onClick={() => setArchived(!archived)}
        >
          Archive {archived ? "on" : "off"}
        </button>
      </div>
      <section className="panel">
        <div className="filters">
          <label className="search-field">
            <Search size={16} />
            <input
              placeholder="Search tasks or labels…"
              aria-label="Search tasks"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter category"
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
            aria-label="Filter priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          >
            <option value="all">All priorities</option>
            {priorities.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <select
            aria-label="Sort tasks"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="deadline">Deadline first</option>
            <option value="priority">Priority first</option>
            <option value="newest">Newest first</option>
            <option value="title">Title A–Z</option>
          </select>
        </div>
        <div className="list-caption">
          <span>
            {tasks.length} {tasks.length === 1 ? "task" : "tasks"}
          </span>
          <span>DEADLINES IN YOUR TIMEZONE</span>
        </div>
        {tasks.length ? (
          tasks.map((t) => <TaskRow key={t.id} task={t} />)
        ) : (
          <Empty
            title="Nothing in this view yet"
            text="Create a task or adjust your filters to find what you’re looking for."
            action={() => edit()}
          />
        )}
      </section>
    </>
  );
}
export function CountdownPage() {
  const { snapshot, now, settings, edit } = useApp();
  const tasks = snapshot.data.tasks
    .filter((t) => t.status === "open" && !t.deletedAt && !t.archived)
    .sort((a, b) => compareDeadlines(a, b));
  return (
    <>
      <PageHeading
        eyebrow="KEEP YOUR TIME VISIBLE"
        title="Every moment has a purpose."
        description="A live view of the deadlines that matter to you."
      />
      <div className="countdown-grid">
        {tasks.map((t) => (
          <button
            className={`panel countdown-card ${taskState(t, now) === "overdue" ? "is-overdue" : ""}`}
            key={t.id}
            onClick={() => edit(t)}
          >
            <div className="section-heading">
              <span className={`priority priority-${t.priority}`}>
                {t.priority}
              </span>
              <span className="muted">
                {snapshot.data.categories.find((c) => c.id === t.categoryId)
                  ?.name ?? "Uncategorized"}
              </span>
            </div>
            <h2>{t.title}</h2>
            <p>
              {formatDate(t.deadline, settings.timezone, {
                dateStyle: settings.dateFormat,
                timeStyle: "short",
                hour12: !settings.hour24,
              })}
            </p>
            <Countdown deadline={t.deadline} now={now} large />
            <div className="countdown-card-footer">
              {taskState(t, now)} · {t.timezone}
            </div>
          </button>
        ))}
      </div>
      {!tasks.length && (
        <section className="panel">
          <Empty
            title="Give your next goal a little space"
            text="Your open tasks will count down here, second by second."
            action={() => edit()}
          />
        </section>
      )}
    </>
  );
}
