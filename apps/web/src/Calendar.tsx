import { compareDeadlines } from "@timoza/utils";
import { Temporal } from "@js-temporal/polyfill";
import { taskState } from "@timoza/core";
import { Button, cn, Empty } from "@timoza/ui";
import {
  dateKey,
  formatDate,
  fromLocalInput,
  toLocalInput,
} from "@timoza/utils";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { PageHeading, TaskRow } from "./components";
import { useApp } from "./context";
import { useUI } from "./state";
export function Calendar() {
  const { notify } = useUI();
  const { snapshot, settings, now, edit, execute, confirm } = useApp();
  const today = Temporal.PlainDate.from(dateKey(now, settings.timezone));
  const [cursor, setCursor] = useState(today);
  const [view, setView] = useState("month");
  const tasks = snapshot.data.tasks.filter((t) => !t.deletedAt && !t.archived);
  const month = cursor.with({ day: 1 });
  const start =
    view === "month"
      ? month.subtract({ days: (month.dayOfWeek - settings.weekStart + 7) % 7 })
      : view === "week"
        ? cursor.subtract({
            days: (cursor.dayOfWeek - settings.weekStart + 7) % 7,
          })
        : cursor;
  const count = view === "month" ? 42 : view === "week" ? 7 : 1;
  const days = Array.from({ length: count }, (_, i) => start.add({ days: i }));
  function move(direction: number) {
    setCursor(
      view === "month"
        ? cursor.add({ months: direction })
        : cursor.add({ days: direction * (view === "week" ? 7 : 1) }),
    );
  }
  async function drop(id: string, key: string) {
    const t = tasks.find((t) => t.id === id);
    if (!t) return;
    const local = toLocalInput(t.deadline, settings.timezone);
    const deadline = fromLocalInput(
      `${key}T${local.split("T")[1]}`,
      settings.timezone,
    );
    confirm(
      "Reschedule task?",
      `Move “${t.title}” to ${key}, keeping the same time in ${settings.timezone}?`,
      () =>
        execute({
          type: "editTask",
          id: t.id,
          input: { ...t, deadline },
          scope: "one",
        }),
    );
  }
  return (
    <>
      <PageHeading
        eyebrow="MAKE SPACE FOR WHAT MATTERS"
        title="Your time, beautifully mapped."
        description={`Plan in ${settings.timezone}. Every deadline stays an absolute moment.`}
      >
        <Button onClick={() => edit(undefined, cursor.toString())}>
          <Plus size={16} />
          New task
        </Button>
      </PageHeading>
      <section className="panel calendar-panel">
        <div className="calendar-toolbar">
          <div className="row">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous calendar period"
              onClick={() => move(-1)}
            >
              <ChevronLeft size={18} />
            </Button>
            <h2>
              {cursor.toLocaleString(
                "en-GB",
                view === "month"
                  ? { month: "long", year: "numeric" }
                  : { day: "numeric", month: "long", year: "numeric" },
              )}
            </h2>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next calendar period"
              onClick={() => move(1)}
            >
              <ChevronRight size={18} />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCursor(today)}
            >
              Today
            </Button>
          </div>
          <div className="segmented">
            {["month", "week", "day", "agenda"].map((v) => (
              <button
                key={v}
                className={view === v ? "active" : ""}
                onClick={() => setView(v)}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
        {view === "agenda" ? (
          <div className="agenda">
            {tasks
              .filter(
                (t) =>
                  dateKey(t.deadline, settings.timezone) >= cursor.toString(),
              )
              .sort((a, b) => compareDeadlines(a, b))
              .map((t) => (
                <TaskRow task={t} key={t.id} />
              ))}
            {!tasks.some(
              (t) =>
                dateKey(t.deadline, settings.timezone) >= cursor.toString(),
            ) && (
              <Empty
                title="Nothing on the agenda"
                text="Start planning from this date."
                action={() => edit(undefined, cursor.toString())}
              />
            )}
          </div>
        ) : (
          <>
            <div
              className={`calendar-weekdays ${view === "day" ? "single" : ""}`}
            >
              {Array.from(
                { length: view === "day" ? 1 : 7 },
                (_, i) => days[i],
              ).map((d) => (
                <span key={d.toString()}>
                  {d.toLocaleString("en", { weekday: "short" })}
                </span>
              ))}
            </div>
            <div
              className={cn(
                "calendar-grid",
                view === "week" && "calendar-week",
                view === "day" && "calendar-day",
              )}
            >
              {days.map((d) => {
                const key = d.toString();
                const dayTasks = tasks
                  .filter((t) => dateKey(t.deadline, settings.timezone) === key)
                  .sort(
                    (a, b) => compareDeadlines(a, b),
                  );
                return (
                  <div
                    className={cn(
                      "calendar-cell",
                      d.month !== cursor.month && view === "month" && "outside",
                      key === today.toString() && "is-today",
                    )}
                    key={key}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      void drop(
                        e.dataTransfer.getData("text/timoza-task"),
                        key,
                      ).catch((error) =>
                        notify(
                          error instanceof Error
                            ? error.message
                            : String(error),
                        ),
                      );
                    }}
                  >
                    <button
                      className="calendar-date"
                      onClick={() => edit(undefined, key)}
                      aria-label={`Add task on ${key}`}
                    >
                      <span>{d.day}</span>
                      <Plus size={14} />
                    </button>
                    {dayTasks.map((t) => (
                      <button
                        className={`calendar-task priority-border-${t.priority} ${taskState(t, now)}`}
                        draggable
                        key={t.id}
                        onDragStart={(e) =>
                          e.dataTransfer.setData("text/timoza-task", t.id)
                        }
                        onClick={() => edit(t)}
                      >
                        <span>{t.title}</span>
                        <small>
                          {formatDate(t.deadline, settings.timezone, {
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: !settings.hour24,
                          })}
                        </small>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </>
        )}
        <p className="calendar-hint">
          Click a date to create · Drag a task to reschedule ·{" "}
          {settings.timezone}
        </p>
      </section>
    </>
  );
}
