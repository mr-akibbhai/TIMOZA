import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type KeyboardEvent,
} from "react";
import {
  Check,
  Grip,
  GripHorizontal,
  Maximize2,
  Minus,
  Plus,
  StickyNote,
  X,
} from "lucide-react";
import { defaultNoteLayout, taskState } from "@timoza/core";
import type { NoteLayout, Task, TaskCard, Workspace } from "@timoza/types";
import { Button, Countdown, Modal } from "@timoza/ui";
import { formatDate } from "@timoza/utils";
import { useApp } from "./context";
import { PageHeading } from "./components";
import "./sticky-desk.css";
import { DesktopNoteButton } from "./DesktopNoteButton";
import { NoteLibrary } from "./NoteLibrary";

const modes = ["compact", "normal", "expanded"] as const;
const colors = ["mint", "violet", "blue", "rose", "amber"] as const;
const presets = {
  small: [260, 200],
  medium: [320, 280],
  large: [440, 460],
} as const;
const safely = (result: Promise<unknown>) => {
  void result.catch(() => {});
};

// Gestures update only an ephemeral draft; one versioned operation is committed
// on release. Remote changes remain visible and the outbox detects stale edits.
function useGeometry(
  layout: NoteLayout,
  commit: (patch: Partial<NoteLayout>) => void,
) {
  const [draft, setDraft] = useState<NoteLayout | null>(null);
  const gesture = useRef<{
    x: number;
    y: number;
    layout: NoteLayout;
    resize: boolean;
    moved: boolean;
    next: NoteLayout;
  } | null>(null);
  const handlers = (resize: boolean) => ({
    onPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      gesture.current = {
        x: e.clientX,
        y: e.clientY,
        layout,
        resize,
        moved: false,
        next: layout,
      };
    },
    onPointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
      const g = gesture.current;
      if (!g) return;
      const dx = Math.round(e.clientX - g.x),
        dy = Math.round(e.clientY - g.y);
      g.moved ||= Math.abs(dx) + Math.abs(dy) > 3;
      g.next = g.resize
        ? {
            ...g.layout,
            width: Math.min(2400, Math.max(240, g.layout.width + dx)),
            height: Math.min(1800, Math.max(160, g.layout.height + dy)),
          }
        : {
            ...g.layout,
            x: Math.min(20000, Math.max(0, g.layout.x + dx)),
            y: Math.min(20000, Math.max(0, g.layout.y + dy)),
          };
      setDraft(g.next);
    },
    onPointerUp() {
      const g = gesture.current;
      gesture.current = null;
      if (g?.moved)
        commit(
          g.resize
            ? { width: g.next.width, height: g.next.height }
            : { x: g.next.x, y: g.next.y },
        );
      setDraft(null);
    },
    onPointerCancel() {
      gesture.current = null;
      setDraft(null);
    },
    onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
        return;
      e.preventDefault();
      const delta = e.shiftKey ? 40 : 10;
      const dx =
        e.key === "ArrowLeft" ? -delta : e.key === "ArrowRight" ? delta : 0;
      const dy =
        e.key === "ArrowUp" ? -delta : e.key === "ArrowDown" ? delta : 0;
      commit(
        resize
          ? {
              width: Math.min(2400, Math.max(240, layout.width + dx)),
              height: Math.min(1800, Math.max(160, layout.height + dy)),
            }
          : {
              x: Math.min(20000, Math.max(0, layout.x + dx)),
              y: Math.min(20000, Math.max(0, layout.y + dy)),
            },
      );
    },
  });
  return {
    visual: draft ?? layout,
    drag: handlers(false),
    resize: handlers(true),
  };
}

function ModeControl({
  value,
  change,
  label,
}: {
  value: NoteLayout["mode"];
  change: (mode: NoteLayout["mode"]) => void;
  label: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => change(e.target.value as NoteLayout["mode"])}
    >
      {modes.map((mode) => (
        <option key={mode} value={mode}>
          {mode[0].toUpperCase() + mode.slice(1)}
        </option>
      ))}
    </select>
  );
}

export function StickyTask({
  task,
  card,
  floating = false,
}: {
  task: Task;
  card?: TaskCard;
  floating?: boolean;
}) {
  const { snapshot, settings, now, edit, execute } = useApp();
  const [localChecks, setLocalChecks] = useState<Record<string, boolean>>({});
  const [pinned, setPinned] = useState(card?.alwaysOnTop ?? false);
  useEffect(() => setLocalChecks({}), [task.version]);
  useEffect(() => {
    if (!floating || !window.timoza) { setPinned(card?.alwaysOnTop ?? false); return; }
    let mounted = true;
    const refresh = () => void window.timoza!.noteState(snapshot.userId, task.id)
      .then((state) => { if (mounted) setPinned(state.alwaysOnTop); })
      .catch(() => {});
    refresh();
    const unsubscribe = window.timoza!.onChange(refresh);
    return () => { mounted = false; unsubscribe(); };
  }, [floating, snapshot.userId, task.id, card?.alwaysOnTop]);
  const layout = card?.layout ?? defaultNoteLayout;
  const patch = (patch: {
    layout?: Partial<NoteLayout>;
    workspaceId?: string | null;
    alwaysOnTop?: boolean;
  }) => safely(execute({ type: "taskCard", taskId: task.id, ...patch }));
  const geometry = useGeometry(layout, (layout) => patch({ layout }));
  const state = taskState(task, now);
  const workspace = snapshot.data.workspaces.find(
    (w) => w.id === card?.workspaceId,
  );
  const visible = geometry.visual;
  if (task.deletedAt) return null;
  return (
    <article
      className={`sticky-task ${visible.mode} ${floating ? "floating-task" : ""} tone-${workspace?.color ?? "amber"}`}
      data-testid={`sticky-task-${task.id}`}
      aria-label={`Sticky note: ${task.title}`}
      style={
        floating
          ? undefined
          : {
              left: visible.x,
              top: visible.y,
              width: visible.width,
              height: visible.minimized ? 88 : visible.height,
            }
      }
    >
      <header className="sticky-task-header">
        {!floating && (
          <button
            className="note-grip"
            aria-label={`Move note ${task.title}`}
            title="Drag to move; arrow keys for precise movement"
            {...geometry.drag}
          >
            <GripHorizontal size={17} />
          </button>
        )}
        <button
          className="sticky-title"
          onClick={() => edit(task)}
          title="Open full task details"
        >
          {task.title}
        </button>
        {floating && window.timoza && (
          <label className="pin-control" title="Keep this note above other windows">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => {
                const top = e.target.checked;
                setPinned(top);
                void window.timoza!.note("topmost", snapshot.userId, task.id, top)
                  .catch(() => setPinned(!top));
              }}
            />
            On top
          </label>
        )}
        <button
          className="note-icon"
          aria-label={`${visible.minimized ? "Restore" : "Minimize"} note ${task.title}`}
          onClick={() => patch({ layout: { minimized: !visible.minimized } })}
        >
          <Minus size={16} />
        </button>
        <button
          className="note-icon"
          aria-label={`Close note ${task.title}`}
          title="Close note; task is preserved"
          onClick={() => {
            if (floating)
              safely(window.timoza!.note("close", snapshot.userId, task.id));
            else patch({ layout: { closed: true } });
          }}
        >
          <X size={16} />
        </button>
      </header>
      {!visible.minimized && (
        <>
          <p className="sticky-preview" title={task.description}>
            {task.description || "Add a description or syllabus…"}
          </p>
          {floating && (
            <time className="native-note-deadline" dateTime={task.deadline}>
              Deadline · {formatDate(task.deadline, settings.timezone, {
                dateStyle: settings.dateFormat, timeStyle: "short", hour12: !settings.hour24,
              })}
            </time>
          )}
          <div className="sticky-note-controls">
            <ModeControl
              label={`Display mode for ${task.title}`}
              value={visible.mode}
              change={(mode) =>
                patch({
                  layout: {
                    mode,
                    height:
                      mode === "compact"
                        ? 200
                        : mode === "expanded"
                          ? 460
                          : 280,
                  },
                })
              }
            />
            {!floating && (
              <select
                aria-label={`Size for ${task.title}`}
                value=""
                onChange={(e) => {
                  const size = presets[e.target.value as keyof typeof presets];
                  if (size)
                    patch({ layout: { width: size[0], height: size[1] } });
                }}
              >
                <option value="">Resize…</option>
                {Object.keys(presets).map((size) => (
                  <option key={size} value={size}>
                    {size[0].toUpperCase() + size.slice(1)}
                  </option>
                ))}
              </select>
            )}
            {!floating && <DesktopNoteButton task={task} />}
          </div>
          <div
            className="sticky-note-content"
            tabIndex={0}
            aria-label={`Content of ${task.title}`}
          >
            {visible.mode === "expanded" && (
              <p className="sticky-description">
                {task.description || "No description yet."}
              </p>
            )}
            {visible.mode !== "compact" &&
              task.checklist?.map((item) => (
                <label
                  className={`note-check ${item.done ? "checked" : ""}`}
                  key={item.id}
                >
                  <input
                    type="checkbox"
                    checked={localChecks[item.id] ?? item.done}
                    onChange={(e) => {
                      const done = e.currentTarget.checked;
                      setLocalChecks((checks) => ({
                        ...checks,
                        [item.id]: done,
                      }));
                      safely(
                        execute({
                          type: "checkItem",
                          taskId: task.id,
                          itemId: item.id,
                          done,
                        }).catch((error) => {
                          setLocalChecks({});
                          throw error;
                        }),
                      );
                    }}
                  />
                  <span>{item.text}</span>
                </label>
              ))}
            {visible.mode !== "compact" && (
              <select
                aria-label={`Workspace for ${task.title}`}
                value={card?.workspaceId ?? ""}
                onChange={(e) =>
                  patch({
                    workspaceId: e.target.value || null,
                    layout: { x: 0, y: 0, closed: false },
                  })
                }
              >
                <option value="">Inbox</option>
                {snapshot.data.workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <footer className="sticky-task-footer">
            <span className={`note-state state-${state}`}>
              {state === "due soon"
                ? "Due soon"
                : state[0].toUpperCase() + state.slice(1)}
            </span>
            <span className="sticky-countdown">
              {task.status === "open" ? (
                <Countdown deadline={task.deadline} now={now} />
              ) : (
                formatDate(task.completedAt ?? task.deadline, settings.timezone)
              )}
            </span>
            <button
              className="note-icon"
              aria-label={`${task.status === "completed" ? "Reopen" : "Complete"} ${task.title}`}
              onClick={() =>
                safely(
                  execute({
                    type: "taskAction",
                    id: task.id,
                    action: task.status === "completed" ? "reopen" : "complete",
                  }),
                )
              }
            >
              <Check size={17} />
            </button>
          </footer>
          {!floating && (
            <button
              className="note-resize"
              aria-label={`Resize note ${task.title}`}
              title="Drag to resize; arrow keys also work"
              {...geometry.resize}
            >
              <Grip size={17} />
            </button>
          )}
        </>
      )}
    </article>
  );
}

function WorkspacePanel({
  workspace,
  cards,
  tasks,
}: {
  workspace: Workspace;
  cards: TaskCard[];
  tasks: Task[];
}) {
  const { execute, edit } = useApp();
  const [name, setName] = useState(workspace.name);
  useEffect(() => setName(workspace.name), [workspace.name]);
  const patch = (layout: Partial<NoteLayout>) =>
    safely(execute({ type: "workspace", id: workspace.id, layout }));
  const geometry = useGeometry(workspace.layout, patch),
    visual = geometry.visual;
  const height = Math.max(
    240,
    ...cards
      .filter((c) => !c.layout.closed)
      .map(
        (c) => c.layout.y + (c.layout.minimized ? 88 : c.layout.height) + 30,
      ),
  );
  return (
    <section
      className={`desk-workspace tone-${workspace.color} ${visual.mode}`}
      aria-label={`Workspace ${workspace.name}`}
      data-testid={`workspace-${workspace.id}`}
      style={{
        left: visual.x,
        top: visual.y,
        width: visual.width,
        height: visual.minimized ? 66 : visual.height,
      }}
    >
      <header className="workspace-header">
        <button
          className="note-grip"
          aria-label={`Move workspace ${workspace.name}`}
          title="Drag to move; arrow keys also work"
          {...geometry.drag}
        >
          <GripHorizontal size={18} />
        </button>
        <input
          aria-label={`Rename workspace ${workspace.name}`}
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={() => {
            if (name.trim() && name.trim() !== workspace.name)
              safely(execute({ type: "workspace", id: workspace.id, name }));
            else setName(workspace.name);
          }}
        />
        <span className="workspace-task-count">{tasks.length}</span>
        <button
          className="note-icon"
          aria-label={`${visual.minimized ? "Restore" : "Minimize"} workspace ${workspace.name}`}
          onClick={() => patch({ minimized: !visual.minimized })}
        >
          <Minus size={17} />
        </button>
        <button
          className="note-icon"
          aria-label={`Close workspace ${workspace.name}`}
          title="Close panel; preserve all tasks"
          onClick={() => patch({ closed: true })}
        >
          <X size={17} />
        </button>
      </header>
      {!visual.minimized && (
        <>
          <div className="workspace-tools">
            <ModeControl
              label={`Mode for workspace ${workspace.name}`}
              value={visual.mode}
              change={(mode) =>
                patch({
                  mode,
                  height:
                    mode === "compact" ? 340 : mode === "expanded" ? 840 : 580,
                })
              }
            />
            <select
              aria-label={`Color for workspace ${workspace.name}`}
              value={workspace.color}
              onChange={(e) =>
                safely(
                  execute({
                    type: "workspace",
                    id: workspace.id,
                    color: e.target.value as Workspace["color"],
                  }),
                )
              }
            >
              {colors.map((color) => (
                <option key={color} value={color}>
                  {color}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => edit(undefined, undefined, workspace.id)}
            >
              <Plus size={15} />
              Add task
            </Button>
          </div>
          <div
            className="workspace-scroll"
            tabIndex={0}
            aria-label={`Notes in ${workspace.name}`}
          >
            <div
              className="workspace-notes"
              style={{
                minHeight: height,
                minWidth: Math.max(
                  280,
                  ...cards
                    .filter((c) => !c.layout.closed)
                    .map((c) => c.layout.x + c.layout.width + 20),
                ),
              }}
            >
              {tasks
                .filter(
                  (t) => !cards.find((c) => c.taskId === t.id)?.layout.closed,
                )
                .map((task) => (
                  <StickyTask
                    task={task}
                    card={cards.find((c) => c.taskId === task.id)}
                    key={task.id}
                  />
                ))}
              {!tasks.length && (
                <div className="desk-empty-panel">
                  <StickyNote size={28} />
                  <p>A little space for your next idea.</p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => edit(undefined, undefined, workspace.id)}
                  >
                    Add a task
                  </Button>
                </div>
              )}
            </div>
          </div>
          <button
            className="note-resize"
            aria-label={`Resize workspace ${workspace.name}`}
            {...geometry.resize}
          >
            <Grip size={18} />
          </button>
        </>
      )}
    </section>
  );
}

export function StickyDesk() {
  const { snapshot, execute, edit } = useApp();
  const [selected, setSelected] = useState("all");
  const [creating, setCreating] = useState(false),
    [name, setName] = useState("");
  const tasks = snapshot.data.tasks.filter((t) => !t.deletedAt && !t.archived);
  const workspaces = snapshot.data.workspaces;
  const cards = snapshot.data.task_cards;
  const visible = workspaces.filter(
    (w) => !w.layout.closed && (selected === "all" || selected === w.id),
  );
  const inbox = tasks.filter(
    (t) => !cards.find((c) => c.taskId === t.id)?.workspaceId,
  );
  const closedCards = cards.filter(
    (c) => c.layout.closed && tasks.some((t) => t.id === c.taskId),
  );
  const boardHeight = Math.max(
    440,
    ...visible.map(
      (w) => w.layout.y + (w.layout.minimized ? 66 : w.layout.height) + 32,
    ),
  );
  const boardWidth = Math.max(
    300,
    ...visible.map((w) => w.layout.x + w.layout.width + 24),
  );
  return (
    <div className="sticky-desk">
      <PageHeading
        eyebrow="YOUR OWN DIGITAL DESK"
        title="Make room for what matters."
        description="Independent little spaces for your tasks, ideas and next chapters."
      >
        <Button
          onClick={() => {
            setName("");
            setCreating(true);
          }}
        >
          <Plus size={17} />
          New workspace
        </Button>
      </PageHeading>
      <NoteLibrary />
      <div className="desk-toolbar">
        <div className="desk-tabs" role="group" aria-label="Switch workspace">
          <button
            className={selected === "all" ? "active" : ""}
            onClick={() => setSelected("all")}
          >
            All spaces
          </button>
          <button
            className={selected === "inbox" ? "active" : ""}
            onClick={() => setSelected("inbox")}
          >
            Inbox <span>{inbox.length}</span>
          </button>
          {workspaces
            .filter((w) => !w.layout.closed)
            .map((w) => (
              <button
                key={w.id}
                className={selected === w.id ? "active" : ""}
                onClick={() => setSelected(w.id)}
              >
                {w.name}
              </button>
            ))}
        </div>
        <button
          className="desk-arrange"
          onClick={() => {
            for (const [i, w] of visible.entries())
              safely(
                execute({
                  type: "workspace",
                  id: w.id,
                  layout: {
                    x: 0,
                    y: i * 620,
                    width: 720,
                    height: 580,
                    minimized: false,
                  },
                }),
              );
          }}
        >
          <Maximize2 size={15} />
          Arrange panels
        </button>
      </div>
      {selected !== "inbox" && (
        <div className="desk-viewport">
          <div
            className="desk-canvas"
            style={{ minHeight: boardHeight, minWidth: boardWidth }}
          >
            {visible.map((workspace) => (
              <WorkspacePanel
                key={workspace.id}
                workspace={workspace}
                cards={cards.filter((c) => c.workspaceId === workspace.id)}
                tasks={tasks.filter(
                  (t) =>
                    cards.find((c) => c.taskId === t.id)?.workspaceId ===
                    workspace.id,
                )}
              />
            ))}
            {!visible.length && (
              <div className="desk-empty">
                <span className="desk-empty-icon">
                  <StickyNote size={34} />
                </span>
                <h2>Your desk, your way.</h2>
                <p>
                  Create a workspace for university, research or everyday life.
                  Add tasks as notes, and give each one the room it needs.
                </p>
                <Button
                  onClick={() => {
                    setName("");
                    setCreating(true);
                  }}
                >
                  Create your first workspace
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
      {(selected === "all" || selected === "inbox") && (
        <section className="desk-inbox">
          <div className="section-heading">
            <div>
              <h2>Inbox</h2>
              <p className="muted">
                Unassigned tasks stay here. Move a note into any workspace.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => edit()}>
              <Plus size={15} />
              Add inbox task
            </Button>
          </div>
          <div className="inbox-notes">
            {inbox
              .filter(
                (t) => !cards.find((c) => c.taskId === t.id)?.layout.closed,
              )
              .map((task) => (
                <StickyTask
                  key={task.id}
                  task={task}
                  card={cards.find((c) => c.taskId === task.id)}
                />
              ))}
            {!inbox.length && (
              <p className="muted">A clear desk. A little breathing room.</p>
            )}
          </div>
        </section>
      )}
      {(workspaces.some((w) => w.layout.closed) || closedCards.length > 0) && (
        <details className="desk-closed">
          <summary>Closed notes and workspaces</summary>
          <div className="desk-reopen">
            {workspaces
              .filter((w) => w.layout.closed)
              .map((w) => (
                <Button
                  variant="secondary"
                  size="sm"
                  key={w.id}
                  onClick={() => {
                    safely(
                      execute({
                        type: "workspace",
                        id: w.id,
                        layout: { closed: false },
                      }),
                    );
                    setSelected("all");
                  }}
                >
                  Reopen {w.name}
                </Button>
              ))}
            {closedCards.map((c) => (
              <Button
                variant="secondary"
                size="sm"
                key={c.id}
                onClick={() =>
                  safely(
                    execute({
                      type: "taskCard",
                      taskId: c.taskId,
                      layout: { closed: false },
                    }),
                  )
                }
              >
                Reopen {tasks.find((t) => t.id === c.taskId)!.title}
              </Button>
            ))}
          </div>
        </details>
      )}
      {creating && (
        <Modal
          open
          onOpenChange={setCreating}
          title="A space for something good."
          description="Group related tasks into their own independent panel."
        >
          <form
            className="auth-form"
            onSubmit={(e) => {
              e.preventDefault();
              safely(
                execute({ type: "workspace", name }).then(() => {
                  setCreating(false);
                  setSelected("all");
                }),
              );
            }}
          >
            <label>
              Workspace name
              <input
                autoFocus
                required
                maxLength={80}
                value={name}
                placeholder="University Tasks"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <Button type="submit">Create workspace</Button>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function FloatingNote({ taskId }: { taskId: string }) {
  const { snapshot } = useApp();
  const task = snapshot.data.tasks.find((t) => t.id === taskId);
  return (
    <main className="floating-note-route">
      {task ? (
        <StickyTask
          floating
          task={task}
          card={snapshot.data.task_cards.find((c) => c.taskId === taskId)}
        />
      ) : (
        <div className="desk-empty">
          <p>This note is in a different account or is no longer available.</p>
          <Button onClick={() => safely(window.timoza!.widget("dashboard"))}>
            Open TIMOZA
          </Button>
        </div>
      )}
    </main>
  );
}
