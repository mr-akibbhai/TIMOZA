import { Temporal } from "@js-temporal/polyfill";
import { taskState } from "@timoza/core";
import type { Task } from "@timoza/types";
import { Button, Countdown, cn } from "@timoza/ui";
import { dateKey, formatDate } from "@timoza/utils";
import {
  Archive,
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flag,
  MoreHorizontal,
  Repeat2,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { useApp } from "./context";
import { DesktopNoteButton } from "./DesktopNoteButton";
export function TaskRow({
  task,
  compact = false,
}: {
  task: Task;
  compact?: boolean;
}) {
  const { snapshot, settings, now, execute, edit, confirm } = useApp();
  const state = taskState(task, now);
  const category = snapshot.data.categories.find(
    (c) => c.id === task.categoryId,
  );
  async function action(action: "archive" | "unarchive" | "cancel" | "delete") {
    const run = () => execute(action === "unarchive" ? { type: "restoreTask", id: task.id } : { type: "taskAction", id: task.id, action });
    if (action === "delete")
      confirm(
        "Delete task?",
        `“${task.title}” will leave your lists. Activity history is preserved.`,
        run,
      );
    else await run();
  }
  return (
    <div
      className={cn(
        "task-row",
        compact && "task-row-compact",
        state === "completed" && "task-row-completed",
      )}
      draggable={!compact}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/timoza-task", task.id);
        e.dataTransfer.effectAllowed = "move";
      }}
    >
      <button
        className={cn("task-check", task.status === "completed" && "checked")}
        aria-label={`${task.status === "completed" ? "Reopen" : "Complete"} ${task.title}`}
        onClick={() =>
          void execute({
            type: "taskAction",
            id: task.id,
            action: task.status === "completed" ? "reopen" : "complete",
          })
        }
      >
        {task.status === "completed" && <Check size={14} />}
      </button>
      <button
        className="task-title-button"
        aria-label={`Edit ${task.title}`}
        onClick={() => edit(task)}
      >
        <span className="task-title">
          {task.title}
          {task.seriesId && <Repeat2 size={13} />}
        </span>
        <span className="task-meta">
          {category && (
            <span>
              <i style={{ background: category.color }} />
              {category.name}
            </span>
          )}
          <span>
            {formatDate(task.deadline, settings.timezone, {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              hour12: !settings.hour24,
            })}
          </span>
        </span>
      </button>
      {!compact && (
        <>
          <span className={`priority priority-${task.priority}`}>
            <Flag size={12} />
            {task.priority}
          </span>
          <span className={`status status-${state.replace(" ", "-")}`}>
            {state}
          </span>
        </>
      )}
      <div className="task-countdown">
        {task.status === "open" ? (
          <Countdown deadline={task.deadline} now={now} />
        ) : (
          <span className="muted capitalize">{task.status}</span>
        )}
      </div>
      {!compact && (
        <details className="task-menu">
          <summary aria-label={`Actions for ${task.title}`}>
            <MoreHorizontal size={18} />
          </summary>
          <div className="dropdown">
            <button onClick={() => edit(task)}>
              <Clock3 size={15} />
              Edit details
            </button>
            <button
              onClick={() =>
                void action(task.archived ? "unarchive" : "archive")
              }
            >
              <Archive size={15} />
              {task.archived ? "Restore task" : "Archive"}
            </button>
            <button onClick={() => void action("cancel")}>
              <Ban size={15} />
              Cancel task
            </button>
            <button
              className="danger-text"
              onClick={() => void action("delete")}
            >
              <Trash2 size={15} />
              Delete
            </button>
          </div>
        </details>
      )}
      <DesktopNoteButton task={task} />
    </div>
  );
}
export function MiniCalendar({ onDate }: { onDate?: (date: string) => void }) {
  const { settings, now, snapshot, edit } = useApp();
  const today = Temporal.PlainDate.from(dateKey(now, settings.timezone));
  const [month, setMonth] = useState(today.with({ day: 1 }));
  const start = month.subtract({
    days: (month.dayOfWeek - settings.weekStart + 7) % 7,
  });
  return (
    <div className="mini-calendar">
      <div className="section-heading">
        <h3>
          {month.toLocaleString("en-GB", { month: "long", year: "numeric" })}
        </h3>
        <div className="row">
          <Button
            size="icon"
            variant="ghost"
            aria-label="Previous month"
            onClick={() => setMonth(month.subtract({ months: 1 }))}
          >
            <ChevronLeft size={16} />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Next month"
            onClick={() => setMonth(month.add({ months: 1 }))}
          >
            <ChevronRight size={16} />
          </Button>
        </div>
      </div>
      <div className="mini-grid">
        {Array.from(
          { length: 7 },
          (_, i) =>
            ["S", "M", "T", "W", "T", "F", "S"][(i + settings.weekStart) % 7],
        ).map((d, i) => (
          <span key={`day${i}`} className="weekday">
            {d}
          </span>
        ))}
        {Array.from({ length: 42 }, (_, i) => start.add({ days: i })).map(
          (d) => {
            const key = d.toString();
            const has = snapshot.data.tasks.some(
              (t) =>
                !t.deletedAt && dateKey(t.deadline, settings.timezone) === key,
            );
            return (
              <button
                key={key}
                aria-label={key}
                className={cn(
                  d.month !== month.month && "outside",
                  key === today.toString() && "today",
                  has && "has-task",
                )}
                onClick={() => (onDate ? onDate(key) : edit(undefined, key))}
              >
                {d.day}
                {has && <i />}
              </button>
            );
          },
        )}
      </div>
    </div>
  );
}
export function TrendChart({
  trend,
}: {
  trend: Array<{ date: string; created: number; completed: number }>;
}) {
  const max = Math.max(
    2,
    Math.ceil(
      Math.max(0, ...trend.flatMap((d) => [d.created, d.completed])) / 2,
    ) * 2,
  );
  return (
    <div
      className="trend-chart"
      role="img"
      aria-label={`Task activity: ${trend.map((t) => `${t.date}: ${t.created} created, ${t.completed} completed`).join("; ")}`}
    >
      <div className="chart-axis">
        <span>{max}</span>
        <span>{Math.round(max / 2)}</span>
        <span>0</span>
      </div>
      <div className="chart-bars">
        {trend.map((d) => (
          <div
            className="chart-column"
            key={d.date}
            title={`${d.date}: ${d.created} created, ${d.completed} completed`}
          >
            <div className="chart-bar-pair">
              <div
                className="bar bar-created"
                style={{ height: `${(d.created / max) * 100}%` }}
              />
              <div
                className="bar bar-completed"
                style={{ height: `${(d.completed / max) * 100}%` }}
              />
            </div>
            <span>
              {trend.length <= 7
                ? new Date(`${d.date}T12:00:00Z`).toLocaleDateString("en", {
                    weekday: "short",
                  })
                : d.date.slice(-2)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
export function PageHeading({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children && <div className="heading-actions">{children}</div>}
    </div>
  );
}
