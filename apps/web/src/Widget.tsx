import { Button, Countdown, cn } from "@timoza/ui";
import { formatDate } from "@timoza/utils";
import {
  Check,
  ExternalLink,
  Eye,
  GripHorizontal,
  Maximize2,
  Minimize2,
  Minus,
  Monitor,
  Pin,
  Plus,
} from "lucide-react";
import { useEffect, useState } from "react";
import { PageHeading } from "./components";
import { useApp } from "./context";
export function MiniWidget({ preview = false }: { preview?: boolean }) {
  const { snapshot, now, settings, edit, execute } = useApp();
  const [note, setNote] = useState("");
  const p = settings.widget;
  const tasks = snapshot.data.tasks
    .filter((t) => t.status === "open" && !t.archived && !t.deletedAt)
    .sort((a, b) => Date.parse(a.deadline) - Date.parse(b.deadline));
  async function toggle() {
    const widget = { ...p, expanded: !p.expanded };
    await execute({ type: "settings", patch: { widget } });
    await window.timoza?.preferences(widget);
  }
  return (
    <div
      className={cn(
        "mini-widget",
        p.expanded && "expanded",
        preview && "widget-preview",
      )}
    >
      <div className="widget-titlebar">
        <div className="widget-drag">
          <span className="brand-mark small">T</span>
          <strong>
            TIMOZA<span>mini</span>
          </strong>
          <GripHorizontal size={16} />
        </div>
        <div className="widget-controls">
          <button
            aria-label={p.expanded ? "Compact widget" : "Expand widget"}
            onClick={() => void toggle()}
          >
            {p.expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
          <button
            aria-label="Hide widget"
            onClick={() => void window.timoza?.widget("hide")}
            disabled={preview}
          >
            <Minus size={16} />
          </button>
        </div>
      </div>
      <div className="widget-body">
        <div className="section-heading">
          <span className="widget-date">
            {formatDate(now, settings.timezone, {
              weekday: "short",
              month: "short",
              day: "numeric",
            })}
          </span>
          <span className="widget-live">
            <i />
            In focus
          </span>
        </div>
        {tasks.length ? (
          (p.expanded ? tasks : tasks.slice(0, 2)).map((t, i) => (
            <div
              className={cn("widget-task", i === 0 && "featured")}
              key={t.id}
            >
              <div className="row">
                <button
                  className="task-check"
                  aria-label={`Complete ${t.title}`}
                  onClick={() =>
                    void execute({
                      type: "taskAction",
                      id: t.id,
                      action: "complete",
                    })
                  }
                >
                  <Check size={13} />
                </button>
                <button className="widget-task-title" onClick={() => edit(t)}>
                  {t.title}
                </button>
              </div>
              <Countdown deadline={t.deadline} now={now} large={i === 0} />
              {p.expanded && (
                <p className="widget-task-meta">
                  {snapshot.data.categories.find((c) => c.id === t.categoryId)
                    ?.name ?? "Uncategorized"}{" "}
                  · {t.priority} ·{" "}
                  {formatDate(t.deadline, settings.timezone, {
                    dateStyle: settings.dateFormat,
                    timeStyle: "short",
                    hour12: !settings.hour24,
                  })}
                </p>
              )}
            </div>
          ))
        ) : (
          <div className="widget-empty">
            <span>✦</span>
            <h3>A little space to focus.</h3>
            <p>Add your next task to keep time in sight.</p>
          </div>
        )}
        {p.expanded && (
          <form
            className="widget-note"
            onSubmit={(event) => {
              event.preventDefault();
              void execute({ type: "note", taskId: null, text: note })
                .then(() => setNote(""))
                .catch(() => {});
            }}
          >
            <label>
              Quick note
              <input
                aria-label="Widget quick note"
                placeholder="Keep a thought close…"
                value={note}
                maxLength={20000}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              disabled={!note.trim()}
            >
              Save note
            </Button>
            {snapshot.data.task_notes.filter((n) => !n.taskId).at(-1) && (
              <p>
                {snapshot.data.task_notes.filter((n) => !n.taskId).at(-1)!.text}
              </p>
            )}
          </form>
        )}
      </div>
      <div className="widget-footer">
        <Button variant="ghost" size="sm" onClick={() => edit()}>
          <Plus size={16} />
          Quick add
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Open dashboard"
          onClick={() => void window.timoza?.widget("dashboard")}
          disabled={preview}
        >
          <ExternalLink size={15} />
        </Button>
      </div>
    </div>
  );
}
export function WidgetPage() {
  const { settings, execute } = useApp();
  const [p, setPreferences] = useState(settings.widget);
  useEffect(() => setPreferences(settings.widget), [settings.widget]);
  async function update(patch: Partial<typeof p>) {
    const widget = { ...p, ...patch };
    setPreferences(widget);
    await execute({ type: "settings", patch: { widget } });
    await window.timoza?.preferences(widget);
  }
  return (
    <>
      <PageHeading
        eyebrow="A SMALL WINDOW. A CLEARER DAY."
        title="Keep your next step in sight."
        description="TIMOZA Mini stays close while you get on with your work."
      >
        {window.timoza && (
          <Button onClick={() => void window.timoza!.widget("show")}>
            <Eye size={16} />
            Show floating widget
          </Button>
        )}
      </PageHeading>
      <div className="widget-page-grid">
        <div className="widget-stage">
          <div className="widget-stage-caption">
            <Monitor size={17} />
            LIVE PREVIEW · YOUR TASKS
          </div>
          <MiniWidget preview />
          <p>
            Keep your time visible.
            <br />
            Keep your progress moving.
          </p>
        </div>
        <section className="panel widget-settings">
          <h2>Small details. Your way.</h2>
          <p className="muted">
            {window.timoza
              ? "Changes apply to your floating window immediately."
              : "Install the Windows desktop app for an always-on-top window and system tray controls."}
          </p>
          <label className="setting-row">
            Expanded by default
            <input
              type="checkbox"
              checked={p.expanded}
              onChange={(e) => void update({ expanded: e.target.checked })}
            />
          </label>
          <label className="setting-row">
            Always on top
            <input
              type="checkbox"
              checked={p.alwaysOnTop}
              onChange={(e) => void update({ alwaysOnTop: e.target.checked })}
            />
          </label>
          <label className="setting-row">
            Launch with Windows
            <input
              type="checkbox"
              checked={p.startup}
              onChange={(e) => void update({ startup: e.target.checked })}
            />
          </label>
          <label>
            Opacity · {Math.round(p.opacity * 100)}%
            <input
              type="range"
              min={35}
              max={100}
              value={p.opacity * 100}
              onChange={(e) =>
                void update({ opacity: Number(e.target.value) / 100 })
              }
            />
          </label>
          <div className="info-banner">
            <Pin size={20} />
            <p>
              Drag the top bar to reposition. Your position and preferences are
              remembered. Closing the dashboard keeps Mini running in the tray.
            </p>
          </div>
          {window.timoza && (
            <Button
              variant="secondary"
              onClick={() => void window.timoza!.widget("hide")}
            >
              Hide floating widget
            </Button>
          )}
        </section>
      </div>
    </>
  );
}
