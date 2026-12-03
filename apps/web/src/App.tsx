import type { Session } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createRepository } from "@timoza/database";
import { deliverBrowserReminders } from "@timoza/notifications";
import { SupabaseTransport, SyncEngine } from "@timoza/sync";
import type { Command, Task } from "@timoza/types";
import { Button, Modal } from "@timoza/ui";
import {
  Bell,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  Cloud,
  History,
  LayoutDashboard,
  ListTodo,
  Menu,
  Moon,
  Plus,
  Search,
  Settings2,
  StickyNote,
  Sun,
  Timer,
  UserRound,
  WifiOff,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { needsExpiryCompletion } from "@timoza/core";
import { PRODUCT_VERSION_LABEL, UNNAMED_NOTE } from "@timoza/utils";
import { NativeWindowControls } from "./NativeWindowControls";
import { Auth } from "./Auth";
import { readEmailAction, withoutEmailAction } from "./auth-actions";
import { Calendar } from "./Calendar";
import { cloud, nativeAuxiliary } from "./cloud";
import { AppContext } from "./context";
import { Dashboard } from "./Dashboard";
import { Analytics, History as HistoryPage } from "./HistoryAnalytics";
import { Notifications } from "./Notifications";
import { Settings } from "./Settings";
import { localUser, navigation, useUI, type Page } from "./state";
import { Sync } from "./Sync";
import { TaskForm } from "./TaskForm";
import { CountdownPage, Tasks } from "./Tasks";
import { MiniWidget, WidgetPage } from "./Widget";
import { StickyDesk } from "./StickyDesk";
import { LegacyPaperNote } from "./PaperNote";
import { useDesktopAccount, useWallClock } from "./desktop";
import { subscribeRepositoryChanges } from "./query-subscription";
import { FloatingWorkspace } from "./NoteWorkspace";
import { isAndroid, useNativeSnapshot } from "./native";
import { PaperDesk } from "./PaperDesk";
import { PreviousTasks } from "./PreviousTasks";
const icons = [
  StickyNote,
  LayoutDashboard,
  ListTodo,
  CalendarDays,
  Timer,
  StickyNote,
  History,
  ChartNoAxesCombined,
  Bell,
  Cloud,
  Settings2,
];
const labels = [
  "Sticky desk",
  "Overview",
  "My tasks",
  "Calendar",
  "Countdown",
  "Sticky widget",
  "History",
  "Analytics",
  "Notifications",
  "Sync manager",
  "Settings",
];
const widget = window.timoza?.role === "widget";
const floatingTask = window.timoza?.role === "note"
  ? /^#note=([a-f0-9-]{36})$/i.exec(location.hash)?.[1] : undefined;
const floatingWorkspace = window.timoza?.role === "workspace"
  ? /^#workspace=([a-f0-9-]{36})$/i.exec(location.hash)?.[1] : undefined;
export function App() {
  const [advanced, setAdvanced] = useState(() => isAndroid || (navigation.includes(location.hash.slice(1) as Page) && location.hash !== "#desk"));
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyNote, setHistoryNote] = useState<string | null>(null);
  const [historyActivation, setHistoryActivation] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!cloud);
  const [emailAction, setEmailAction] = useState(() =>
    readEmailAction(location.href),
  );
  const [auth, setAuth] = useState(!!emailAction);
  const [recovery, setRecovery] = useState(false);
  const now = useWallClock();
  const [online, setOnline] = useState(navigator.onLine);
  const [editor, setEditor] = useState<{
    task?: Task;
    date?: string;
    workspaceId?: string | null;
    focus?: "deadline" | "description";
    revealNote?: boolean;
  } | null>(null);
  const [confirmation, setConfirmation] = useState<{
    title: string;
    body: string;
    action: () => Promise<void>;
  } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const ui = useUI();
  const queryClient = useQueryClient();
  useEffect(() => window.timoza?.onHistoryOpened((id) => { setHistoryNote(id); setAdvanced(false); setHistoryActivation((n) => n + 1); }), []);
  // Auxiliary windows must not race the dashboard to create a guest identity.
  const requestedUser = nativeAuxiliary ? "" : session?.user.id ?? localUser();
  const desktop = useDesktopAccount(requestedUser, authReady, !nativeAuxiliary);
  const userId = (nativeAuxiliary ? desktop.userId : requestedUser) ?? requestedUser;
  const currentUser = useRef(userId);
  currentUser.current = userId;
  const repository = useMemo(() => createRepository(userId), [userId]);
  const key = useMemo(() => ["workspace", userId], [userId]);
  const { data: snapshot, error } = useQuery({
    queryKey: key,
    queryFn: () => repository.read(),
    enabled: desktop.ready,
  });
  useNativeSnapshot(userId, authReady && desktop.ready, snapshot);
  const engine = useMemo(
    () =>
      cloud && session?.user.email_confirmed_at && !recovery && desktop.ready &&
      !nativeAuxiliary
        ? new SyncEngine(repository, new SupabaseTransport(cloud))
        : null,
    [repository, session?.user.id, session?.user.email_confirmed_at, recovery, desktop.ready],
  );
  useEffect(() => () => engine?.stop(), [engine]);
  useEffect(() => {
    if (emailAction)
      history.replaceState(null, "", withoutEmailAction(location.href));
  }, [emailAction]);
  useEffect(() => {
    if (!cloud) return;
    let active = true;
    cloud.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) ui.notify(error.message);
        setSession(data.session);
        setAuthReady(true);
      })
      .catch(() => {
        if (active) {
          ui.notify(
            "Account connection is unavailable. Your local workspace is ready.",
          );
          setAuthReady(true);
        }
      });
    const { data } = cloud.auth.onAuthStateChange((event, session) => {
      setSession(session);
      setAuthReady(true);
      if (event === "PASSWORD_RECOVERY") {
        setRecovery(true);
        setAuth(true);
      }
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    const hash = location.hash.slice(1) as Page;
    if (navigation.includes(hash)) ui.setPage(hash);
    const connectivity = () => setOnline(navigator.onLine);
    const exportError = () => ui.notify('The file could not be saved. Try again or choose another location.');
    window.addEventListener('timoza:export-error', exportError);
    window.addEventListener("online", connectivity);
    window.addEventListener("offline", connectivity);
    return () => {
      window.removeEventListener("online", connectivity);
      window.removeEventListener("offline", connectivity);
      window.removeEventListener('timoza:export-error', exportError);
    };
  }, []);
  useEffect(() => {
    const unsubscribe = subscribeRepositoryChanges(repository, queryClient, key);
    return () => {
      unsubscribe();
      repository.close?.();
    };
  }, [repository, key]);
  useEffect(() => {
    setEditor(null);
    setHistoryNote(null);
    setHistoryOpen(false);
    setConfirmation(null);
    setSyncError(null);
    setSyncing(false);
  }, [userId]);
  const execute = useCallback(
    async (command: Command) => {
      try {
        const next = await repository.execute(command);
        queryClient.setQueryData(key, next);
      } catch (e) {
        ui.notify(e instanceof Error ? e.message : String(e));
        throw e;
      }
    },
    [repository, key],
  );
  const sync = useCallback(async () => {
    if (!engine || !online) return;
    setSyncing(true);
    try {
      await engine.sync();
      setSyncError(null);
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (e) {
      setSyncError(e instanceof Error ? e.message : String(e));
    } finally {
      setSyncing(false);
    }
  }, [engine, online, key]);
  const createNote = useCallback(async (name = UNNAMED_NOTE) => {
    name = name.trim() || UNNAMED_NOTE;
    const next = await repository.execute({ type: "workspace", name });
    queryClient.setQueryData(key, next);
    const id = next.data.workspaces.at(-1)!.id;
    if (currentUser.current !== userId) throw Error("Account changed. The note was saved only to the original account.");
    setHistoryNote(id);
    await window.timoza?.workspaceWindow("open", userId, id);
    return id;
  }, [repository, key, queryClient, userId]);
  const expiryAttempt = useRef({ signature: "", time: 0 });
  useEffect(() => {
    if (!snapshot || !desktop.ready || nativeAuxiliary) return;
    const due = snapshot.data.tasks.filter((t) => needsExpiryCompletion(t, snapshot.data.task_events, now));
    const signature = `${userId}:` + due.map((t) => `${t.id}:${t.deadline}:${t.version}`).join(";");
    if (!due.length || (signature === expiryAttempt.current.signature && now >= expiryAttempt.current.time && now - expiryAttempt.current.time < 30000)) return;
    expiryAttempt.current = { signature, time: now };
    void execute({ type: "expireTasks", now: new Date(now).toISOString() }).catch(() => {});
  }, [snapshot, desktop.ready, now, userId, execute]);
  useEffect(() => {
    if (!desktop.ready || nativeAuxiliary) return;
    const maintain = async () => {
      try {
        await execute({ type: "maintain" });
        await deliverBrowserReminders(repository);
        if (engine && navigator.onLine) await sync();
      } catch (e) {
        console.error(e);
      }
    };
    void maintain();
    const id = setInterval(maintain, 30000);
    const resume = () => {
      if (document.visibilityState === "visible") void maintain();
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [repository, engine, desktop.ready]);
  useEffect(() => {
    if (online) void sync();
  }, [online, engine]);
  useEffect(() => {
    if (!snapshot?.operations.length || !engine || !online) return;
    const timer = setTimeout(() => void sync(), 750);
    return () => clearTimeout(timer);
  }, [snapshot?.operations.length, engine, online, sync]);
  useEffect(() => {
    if (!snapshot) return;
    const s = snapshot.data.user_settings[0];
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme =
        s.theme === "system" ? (media.matches ? "dark" : "light") : s.theme;
      document.documentElement.dataset.accent = s.accent;
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [
    snapshot?.data.user_settings[0]?.theme,
    snapshot?.data.user_settings[0]?.accent,
  ]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        if (advanced) document.getElementById("global-search")?.focus();
        else if (window.timoza) void window.timoza.history(userId, floatingWorkspace).catch((e: Error) => ui.notify(e.message));
        else { setHistoryNote(historyNote); setHistoryOpen(true); }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        const workspaceId = floatingWorkspace ?? historyNote;
        if (advanced || workspaceId) setEditor({ workspaceId: workspaceId ?? undefined, revealNote: !advanced });
        else {
          ui.notify("Choose a note or select Create New Note first.");
          if (window.timoza) void window.timoza.history(userId).catch((e: Error) => ui.notify(e.message));
          else setHistoryOpen(true);
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [advanced, userId, historyNote, createNote]);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "open-notifications") {
        setHistoryOpen(false);
        setAdvanced(true);
        ui.setPage("notifications");
      }
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () =>
      navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, []);
  if (error || desktop.error)
    return (
      <div className="boot-screen">
        <h1>We couldn’t open your workspace.</h1>
        <p>{String(error || desktop.error)}</p>
        <Button onClick={() => location.reload()}>Try again</Button>
      </div>
    );
  if (!snapshot || !desktop.ready)
    return (
      <div className="boot-screen">
        <span className="brand-mark">T</span>
        <h1>TIMOZA</h1>
        <p>Making a little space for your day…</p>
      </div>
    );
  const settings = snapshot.data.user_settings[0];
  const open = snapshot.data.tasks.filter(
    (t) => t.status === "open" && !t.deletedAt && !t.archived,
  ).length;
  const syncLabel = !online
    ? "Offline"
    : snapshot.conflicts.length
      ? "Conflict detected"
      : syncError
        ? "Sync error"
        : syncing
          ? "Syncing…"
          : session && !session.user.email_confirmed_at
            ? "Email verification required"
            : session
              ? snapshot.operations.length
                ? "Pending changes"
                : "All changes synced"
              : "Saved on this device";
  const pages = {
    desk: <StickyDesk />,
    dashboard: <Dashboard />,
    tasks: <Tasks />,
    calendar: <Calendar />,
    countdown: <CountdownPage />,
    widget: <WidgetPage />,
    history: <HistoryPage />,
    analytics: <Analytics />,
    notifications: <Notifications />,
    sync: <Sync />,
    settings: <Settings />,
  };
  const context = {
    snapshot,
    repository,
    now,
    settings,
    execute,
    edit: (task?: Task, date?: string, workspaceId?: string | null, focus?: "deadline" | "description") =>
      setEditor({ task, date, workspaceId, focus, revealNote: !advanced }),
    createNote,
    openHistory: (workspaceId?: string) => {
      setHistoryNote(workspaceId ?? null);
      if (window.timoza) void window.timoza.history(userId, workspaceId).catch((e: Error) => ui.notify(e.message));
      else setHistoryOpen(true);
    },
    confirm: (title: string, body: string, action: () => Promise<void>) =>
      setConfirmation({ title, body, action }),
    sync,
    syncing,
    syncError,
    online,
    openAuth: () => setAuth(true),
    email: session?.user.email ?? null,
    emailVerified: !!session?.user.email_confirmed_at,
    signOut: async () => {
      const { error } = await cloud!.auth.signOut();
      if (error) ui.notify(error.message);
      else {
        setSession(null);
        setEditor(null);
        ui.notify("Signed out. Your local workspace is open.");
      }
    },
  };
  const previousTasks = <PreviousTasks key={userId} activation={historyActivation} selectedNote={historyNote} selectNote={setHistoryNote}
    openTask={async (id) => {
      if (window.timoza) { setHistoryNote(await window.timoza.showTask(userId, id)); return; }
      await execute({ type: "restoreTask", id });
      const current = await repository.read();
      setHistoryNote(current.data.task_cards.find((c) => c.taskId === id)?.workspaceId ?? null);
      setHistoryOpen(false);
    }}
    advanced={() => { setAdvanced(true); setHistoryOpen(false); }} close={window.timoza ? undefined : () => setHistoryOpen(false)} />;
  return (
    <AppContext.Provider value={context}>
      {floatingWorkspace ? (
        <FloatingWorkspace workspaceId={floatingWorkspace} />
      ) : floatingTask ? (
        <LegacyPaperNote taskId={floatingTask} />
      ) : widget ? (
        <div className="widget-route">
          <MiniWidget />
        </div>
      ) : !advanced ? (
        window.timoza ? previousTasks : <PaperDesk />
      ) : (
        <div className="app-shell">
          {ui.sidebar && (
            <button
              className="sidebar-scrim"
              aria-label="Close navigation"
              onClick={() => ui.setSidebar(false)}
            />
          )}
          <aside className={`sidebar ${ui.sidebar ? "sidebar-open" : ""}`}>
            <button className="brand" onClick={() => ui.setPage("desk")}>
              <span className="brand-mark">T</span>
              <span>
                TIMOZA {PRODUCT_VERSION_LABEL}<small>TIME, BEAUTIFULLY SPENT.</small>
              </span>
            </button>
            <div className="workspace-badge">
              <span className="workspace-icon">
                <UserRound size={17} />
              </span>
              <div>
                <strong>Personal workspace</strong>
                <small>
                  {session ? "Connected account" : "A little room for your day"}
                </small>
              </div>
            </div>
            <div className="nav-caption">WORKSPACE</div>
            <nav aria-label="Main navigation">
              {navigation.map((p, i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={p}
                    className={`${ui.page === p ? "active" : ""} ${i === 7 ? "nav-divider" : ""}`}
                    onClick={() => ui.setPage(p)}
                    aria-current={ui.page === p ? "page" : undefined}
                  >
                    <Icon size={19} />
                    <span>{labels[i]}</span>
                    {p === "tasks" && open > 0 && <small>{open}</small>}
                    {p === "sync" && snapshot.conflicts.length > 0 && (
                      <small className="conflict-count">
                        {snapshot.conflicts.length}
                      </small>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="sidebar-bottom">
              <div className="mini-promo">
                <span className="promo-spark">✦</span>
                <strong>
                  A little window.
                  <br />A lot more focus.
                </strong>
                <p>Keep your deadlines close with TIMOZA Mini.</p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => ui.setPage("widget")}
                >
                  Explore sticky widget
                </Button>
              </div>
              <button
                className="profile"
                onClick={() =>
                  session ? ui.setPage("settings") : setAuth(true)
                }
              >
                <span className="avatar">
                  {session?.user.email?.[0].toUpperCase() ?? (
                    <UserRound size={18} />
                  )}
                </span>
                <div>
                  <strong>
                    {session?.user.email?.split("@")[0] ??
                      "Your personal space"}
                  </strong>
                  <small>
                    {session ? "Account settings" : "Local workspace"}
                  </small>
                </div>
                <Settings2 size={16} />
              </button>
            </div>
          </aside>
          <div className="main-shell">
            <header className="topbar">
              {!isAndroid && <Button className="paper-return" aria-label="Return to sticky notes" variant="ghost" onClick={() => setAdvanced(false)}><StickyNote size={18} /><span className="paper-return-label">Return to sticky notes</span></Button>}
              <div className="row">
                <Button
                  className="mobile-menu"
                  variant="ghost"
                  size="icon"
                  aria-label="Open navigation"
                  onClick={() => ui.setSidebar(true)}
                >
                  <Menu size={21} />
                </Button>
                <span className="breadcrumb">
                  Workspace <span>/</span>{" "}
                  <strong>{labels[navigation.indexOf(ui.page)]}</strong>
                </span>
              </div>
              <div className="topbar-actions">
                <NativeWindowControls />
                <label className="global-search">
                  <Search size={16} />
                  <input
                    id="global-search"
                    aria-label="Search workspace"
                    placeholder="Search anything…"
                    value={ui.search}
                    onChange={(e) => {
                      ui.setSearch(e.target.value);
                      ui.setPage("tasks");
                    }}
                  />
                  <kbd>Ctrl K</kbd>
                </label>
                <Button className="top-add" onClick={() => setEditor({})}>
                  <Plus size={17} />
                  <span>New task</span>
                </Button>
                <span className="topbar-divider" />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Toggle theme"
                  onClick={() =>
                    void execute({
                      type: "settings",
                      patch: {
                        theme:
                          document.documentElement.dataset.theme === "dark"
                            ? "light"
                            : "dark",
                      },
                    })
                  }
                >
                  {document.documentElement.dataset.theme === "dark" ? (
                    <Sun size={19} />
                  ) : (
                    <Moon size={19} />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Open notifications"
                  onClick={() => ui.setPage("notifications")}
                >
                  <Bell size={19} />
                </Button>
              </div>
            </header>
            <main className="main-content" id="main-content">
              {pages[ui.page]}
              <footer className="app-footer">
                <span>
                  TIMOZA {PRODUCT_VERSION_LABEL} <i />
                  Keep your progress moving.
                </span>
                <button onClick={() => ui.setPage("sync")}>
                  {!online ? <WifiOff size={13} /> : <Check size={13} />}
                  {syncLabel}
                </button>
              </footer>
            </main>
            <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
              {(["desk", "tasks", "calendar", "countdown"] as Page[]).map(
                (p) => {
                  const i = navigation.indexOf(p),
                    Icon = icons[i];
                  return (
                    <button
                      key={p}
                      className={ui.page === p ? "active" : ""}
                      onClick={() => ui.setPage(p)}
                    >
                      <Icon size={20} />
                      {labels[i]}
                    </button>
                  );
                },
              )}
              <button onClick={() => ui.setSidebar(true)}>
                <Menu size={20} />
                More
              </button>
            </nav>
          </div>
        </div>
      )}
      {editor && (
        <TaskForm
          key={editor.task?.id ?? `${editor.date ?? "new"}:${editor.workspaceId ?? "unassigned"}`}
          task={editor.task}
          date={editor.date}
          workspaceId={editor.workspaceId}
          initialFocus={editor.focus}
          revealNote={editor.revealNote}
          close={() => { if (editor.revealNote && !editor.task && !window.timoza) setHistoryOpen(false); setEditor(null); }}
        />
      )}
      {!window.timoza && <Modal open={historyOpen} onOpenChange={setHistoryOpen} title="Previous Tasks" wide>
        <div className="paper-history-dialog">{previousTasks}</div>
      </Modal>}
      {auth && (
        <Auth
          close={() => {
            setAuth(false);
            setRecovery(false);
            setEmailAction(null);
          }}
          recovery={recovery}
          emailAction={emailAction}
        />
      )}
      <Modal
        open={!!confirmation}
        onOpenChange={(open) => {
          if (!open) setConfirmation(null);
        }}
        title={confirmation?.title ?? "Confirm action"}
      >
        <p>{confirmation?.body}</p>
        <div className="form-footer">
          <Button variant="ghost" onClick={() => setConfirmation(null)}>
            Cancel
          </Button>
          <Button
            onClick={async () => {
              if (confirmation) {
                await confirmation.action();
                setConfirmation(null);
              }
            }}
          >
            Confirm
          </Button>
        </div>
      </Modal>
      {ui.toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {ui.toast}
          <button
            aria-label="Dismiss notification"
            onClick={() => useUI.setState({ toast: null })}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </AppContext.Provider>
  );
}
