import { useEffect, useState } from "react";
import { v4 } from "uuid";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Plus,
  CalendarClock,
  Repeat2,
  Check,
  Trash2,
  Archive,
  RotateCcw,
  Ban,
} from "lucide-react";
import { Button, Modal } from "@timoza/ui";
import {
  priorities,
  type Task,
  type TaskInput,
  type Recurrence,
} from "@timoza/types";
import { toLocalInput, fromLocalInput, formatDate } from "@timoza/utils";
import { useApp } from "./context";
import { DesktopNoteButton } from "./DesktopNoteButton";
import { useUI } from "./state";
const formSchema = z.object({
  title: z.string().trim().min(1, "Give your task a title").max(240),
  description: z.string().max(10000),
  categoryId: z.string(),
  priority: z.enum(priorities),
  deadline: z.string().min(1, "Choose a deadline"),
  timezone: z.string(),
  labels: z.string(),
});
type Fields = z.infer<typeof formSchema>;
export function TaskForm({
  task,
  date,
  workspaceId,
  initialFocus,
  revealNote = false,
  close,
}: {
  task?: Task;
  date?: string;
  workspaceId?: string | null;
  initialFocus?: "deadline" | "description";
  revealNote?: boolean;
  close: () => void;
}) {
  const { snapshot, settings, execute, confirm } = useApp();
  const series = task?.seriesId
    ? snapshot.data.recurring_series.find((r) => r.id === task.seriesId)
    : undefined;
  const [error, setError] = useState("");
  const [recurring, setRecurring] = useState(!!series);
  const [frequency, setFrequency] = useState<Recurrence["frequency"]>(
    series?.rule.frequency ?? "weekly",
  );
  const [interval, setInterval] = useState(series?.rule.interval ?? 1);
  const [end, setEnd] = useState(
    series?.rule.end
      ? toLocalInput(series.rule.end, series.rule.timezone).split("T")[0]
      : "",
  );
  const [weekdays, setWeekdays] = useState<number[]>(
    series?.rule.weekdays ?? [],
  );
  const [reminders, setReminders] = useState<number[]>(
    task?.reminderMinutes ?? [60],
  );
  const [scope, setScope] = useState<"one" | "future" | "series">("one");
  const [note, setNote] = useState("");
  const [checklistText, setChecklistText] = useState(
    task?.checklist?.map((i) => i.text).join("\n") ?? "",
  );
  const zone = task?.timezone ?? settings.timezone;
  const defaultDeadline = date
    ? `${date}T18:00`
    : toLocalInput(new Date(Date.now() + 86400000).toISOString(), zone);
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<Fields>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: task?.title ?? "",
      description: task?.description ?? "",
      categoryId: task?.categoryId ?? "",
      priority: task?.priority ?? "medium",
      deadline: task ? toLocalInput(task.deadline, zone) : defaultDeadline,
      timezone: zone,
      labels: task?.labels.join(", ") ?? "",
    },
  });
  useEffect(() => {
    if (!initialFocus) return;
    const frame = requestAnimationFrame(() => setFocus(initialFocus));
    return () => cancelAnimationFrame(frame);
  }, [initialFocus, setFocus]);
  const submit = handleSubmit(async (values) => {
    try {
      setError("");
      const deadline = fromLocalInput(values.deadline, values.timezone);
      const input: TaskInput = {
        ...values,
        deadline,
        categoryId: values.categoryId || null,
        labels: values.labels
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean),
        reminderMinutes: reminders,
        checklist: checklistText
          .split("\n")
          .map((t) => t.trim())
          .filter(Boolean)
          .map((text, i, lines) => {
            const occurrence = lines
              .slice(0, i)
              .filter((t) => t === text).length;
            const prior = task?.checklist?.filter((item) => item.text === text)[
              occurrence
            ];
            return { id: prior?.id ?? v4(), text, done: prior?.done ?? false };
          }),
      };
      const recurrence: Recurrence | undefined = recurring
        ? {
            frequency,
            interval,
            start: series?.rule.start ?? deadline,
            end: end ? fromLocalInput(`${end}T23:59`, values.timezone) : null,
            timezone: values.timezone,
            weekdays,
            monthDay: Number(values.deadline.slice(8, 10)),
            exceptions: series?.rule.exceptions ?? [],
          }
        : undefined;
      await execute(
        task
          ? {
              type: "editTask",
              id: task.id,
              input,
              scope,
              rule: series && scope !== "one" ? recurrence : undefined,
            }
          : { type: "createTask", input, recurrence, workspaceId },
      );
      if (!task && revealNote && workspaceId && window.timoza)
        await window.timoza.workspaceWindow("open", snapshot.userId, workspaceId).catch(() => useUI.getState().notify("Task saved. Open it from Previous Tasks if its window is not visible."));
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save task");
    }
  });
  async function action(
    action: "complete" | "reopen" | "cancel" | "archive" | "delete" | "skip",
  ) {
    if (!task) return;
    if (action === "delete") {
      confirm(
        "Delete this task?",
        "The task will leave your lists. Its activity stays in your permanent history.",
        async () => {
          await execute({ type: "taskAction", id: task.id, action });
          close();
        },
      );
      return;
    }
    await execute({ type: "taskAction", id: task.id, action });
    close();
  }
  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title={task ? "Task details" : "Make room for what matters"}
      description={
        task
          ? "Edit the details, capture a note, or move this task forward."
          : "One clear task. One visible deadline."
      }
      wide
    >
      {!task && workspaceId && <p className="note-task-context">Note: <strong>{snapshot.data.workspaces.find((w) => w.id === workspaceId)?.name}</strong>. Your new task will be added to this note.</p>}
      <form onSubmit={submit} className="task-form">
        <label>
          Task title
          <input
            autoFocus
            placeholder="What would you like to get done?"
            {...register("title")}
          />
          {errors.title && (
            <small className="error">{errors.title.message}</small>
          )}
        </label>
        <label>
          Syllabus
          <textarea
            placeholder="A little context, a clear next step…"
            rows={3}
            {...register("description")}
          />
        </label>
        <label>
          Checklist{" "}
          <textarea
            aria-label="Checklist, one item per line"
            rows={3}
            maxLength={30000}
            placeholder="One step per line"
            value={checklistText}
            onChange={(e) => setChecklistText(e.target.value)}
          />
        </label>
        <div className="form-grid">
          <label>
            <span>
              <CalendarClock size={15} />
              Deadline
            </span>
            <input type="datetime-local" required {...register("deadline")} />
          </label>
          <label>
            Timezone
            <input list="timezones" {...register("timezone")} />
            <datalist id="timezones">
              {[
                "Asia/Dhaka",
                "UTC",
                "America/New_York",
                "Europe/London",
                "Asia/Kolkata",
                "Asia/Tokyo",
                "Australia/Sydney",
              ].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </datalist>
          </label>
          <label>
            Category
            <select {...register("categoryId")}>
              <option value="">Uncategorized</option>
              {snapshot.data.categories.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select {...register("priority")}>
              {priorities.map((p) => (
                <option key={p} value={p}>
                  {p[0].toUpperCase() + p.slice(1)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Labels <span className="muted">· separated by commas</span>
          <input placeholder="deep work, semester 4" {...register("labels")} />
        </label>
        <fieldset>
          <legend>Remind me before the deadline</legend>
          <div className="chip-options">
            {[
              [1440, "1 day"],
              [360, "6 hours"],
              [60, "1 hour"],
              [30, "30 min"],
              [10, "10 min"],
            ].map(([value, label]) => (
              <label
                key={value}
                className={reminders.includes(Number(value)) ? "selected" : ""}
              >
                <input
                  type="checkbox"
                  checked={reminders.includes(Number(value))}
                  onChange={(e) =>
                    setReminders(
                      e.target.checked
                        ? [...reminders, Number(value)]
                        : reminders.filter((v) => v !== value),
                    )
                  }
                />
                {label}
              </label>
            ))}
          </div>
          <label className="inline-label">
            Custom minutes
            <input
              type="number"
              min={0}
              max={525600}
              aria-label="Custom reminder minutes"
              onBlur={(e) => {
                if (e.target.value) {
                  setReminders([
                    ...new Set([...reminders, Number(e.target.value)]),
                  ]);
                  e.target.value = "";
                }
              }}
              placeholder="e.g. 45"
            />
          </label>
          <small className="muted">
            Enabled reminders:{" "}
            {reminders.length
              ? reminders
                  .sort((a, b) => b - a)
                  .map((v) => `${v}m`)
                  .join(", ")
              : "none"}
            . A deadline alert is also scheduled. Notification permission is
            managed in Settings.
          </small>
        </fieldset>
        {(!task || (series && scope !== "one")) && (
          <fieldset>
            <label className="check-label">
              <input
                type="checkbox"
                checked={recurring}
                disabled={!!series}
                onChange={(e) => setRecurring(e.target.checked)}
              />
              <Repeat2 size={16} />
              Repeat this task
            </label>
            {recurring && (
              <div className="recurrence-fields">
                <div className="form-grid">
                  <label>
                    Schedule
                    <select
                      value={frequency}
                      onChange={(e) =>
                        setFrequency(e.target.value as Recurrence["frequency"])
                      }
                    >
                      {["daily", "weekly", "monthly", "custom"].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Every{" "}
                    {frequency === "weekly"
                      ? "weeks"
                      : frequency === "monthly"
                        ? "months"
                        : "days"}
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={interval}
                      onChange={(e) => setInterval(Number(e.target.value))}
                    />
                  </label>
                  <label>
                    End date (optional)
                    <input
                      type="date"
                      value={end}
                      onChange={(e) => setEnd(e.target.value)}
                    />
                  </label>
                </div>
                {frequency === "weekly" && (
                  <div className="chip-options">
                    {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                      (d, i) => (
                        <label
                          key={d}
                          className={weekdays.includes(i + 1) ? "selected" : ""}
                        >
                          <input
                            type="checkbox"
                            checked={weekdays.includes(i + 1)}
                            onChange={(e) =>
                              setWeekdays(
                                e.target.checked
                                  ? [...weekdays, i + 1]
                                  : weekdays.filter((n) => n !== i + 1),
                              )
                            }
                          />
                          {d}
                        </label>
                      ),
                    )}
                  </div>
                )}
                <p className="muted">
                  Occurrences are generated 90 days ahead and extended
                  automatically. Monthly schedules use the last day when needed.
                </p>
              </div>
            )}
          </fieldset>
        )}
        {task?.seriesId && (
          <label>
            Apply changes to
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as typeof scope)}
            >
              <option value="one">This occurrence</option>
              <option value="future">This and future occurrences</option>
              <option value="series">Entire series</option>
            </select>
          </label>
        )}
        {error && (
          <div className="error-box" role="alert">
            {error}
          </div>
        )}
        <div className="form-footer">
          {task && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Delete task"
              onClick={() => void action("delete")}
            >
              <Trash2 size={17} />
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            <Check size={16} />
            {isSubmitting ? "Saving…" : task ? "Save changes" : "Create task"}
          </Button>
        </div>
      </form>
      {task && (
        <div className="task-extra">
          <div className="row wrap">
            <DesktopNoteButton task={task} />
            <Button
              variant="secondary"
              onClick={() =>
                void action(task.status === "completed" ? "reopen" : "complete")
              }
            >
              {task.status === "completed" ? (
                <RotateCcw size={15} />
              ) : (
                <Check size={15} />
              )}
              {task.status === "completed" ? "Reopen task" : "Complete task"}
            </Button>
            <Button variant="ghost" onClick={() => void action("archive")}>
              <Archive size={15} />
              Archive
            </Button>
            <Button
              variant="ghost"
              onClick={() => void action(task.seriesId ? "skip" : "cancel")}
            >
              <Ban size={15} />
              {task.seriesId ? "Skip occurrence" : "Cancel task"}
            </Button>
          </div>
          <h3>Notes</h3>
          {snapshot.data.task_notes
            .filter((n) => n.taskId === task.id)
            .map((n) => (
              <p className="task-note" key={n.id}>
                {n.text}
              </p>
            ))}
          <div className="row">
            <input
              placeholder="Add a note…"
              aria-label="Task note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <Button
              variant="secondary"
              disabled={!note.trim()}
              onClick={async () => {
                await execute({ type: "note", taskId: task.id, text: note });
                setNote("");
              }}
            >
              <Plus size={16} />
              Add
            </Button>
          </div>
          <h3>Activity</h3>
          <div className="mini-timeline">
            {snapshot.data.task_events
              .filter((e) => e.taskId === task.id)
              .slice()
              .reverse()
              .map((e) => (
                <div key={e.id}>
                  <span className="capitalize">
                    {e.kind.replaceAll("_", " ")}
                  </span>
                  <small>{formatDate(e.createdAt, settings.timezone)}</small>
                  <p>{e.detail}</p>
                </div>
              ))}
          </div>
        </div>
      )}
    </Modal>
  );
}
