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
  Check,
  Cloud,
  History,
  LayoutDashboard,
  ListTodo,
  Menu,
  Moon,
  Settings2,
  StickyNote,
  Sun,
  Timer,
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
import { History as HistoryPage } from "./HistoryView";
import { Notifications } from "./Notifications";
import { Settings } from "./Settings";
import { localUser, navigation, useUI, type Page } from "./state";
import { Sync } from "./Sync";
import { TaskForm } from "./TaskForm";
import { CountdownPage } from "./Tasks";
import { LegacyPaperNote } from "./PaperNote";
import { useDesktopAccount, useWallClock } from "./desktop";
import { subscribeRepositoryChanges } from "./query-subscription";
import { FloatingWorkspace } from "./NoteWorkspace";
import { useNativeSnapshot } from "./native";
import { PaperDesk } from "./PaperDesk";
import { MyTasks } from "./MyTasks";
import "./redesign.css";
const destinations = {
  desk: ["Notes", StickyNote],
  dashboard: ["Overview", LayoutDashboard],
  tasks: ["My Tasks", ListTodo],
  calendar: ["Calendar", CalendarDays],
  countdown: ["Countdown", Timer],
  history: ["History", History],
  notifications: ["Notifications", Bell],
  sync: ["Sync", Cloud],
  settings: ["Settings", Settings2],
} as const;
const floatingTask = window.timoza?.role === "note"
  ? /^#note=([a-f0-9-]{36})$/i.exec(location.hash)?.[1] : undefined;
const floatingWorkspace = window.timoza?.role === "workspace"
  ? /^#workspace=([a-f0-9-]{36})$/i.exec(location.hash)?.[1] : undefined;
export function App() {
  const [historyNote, setHistoryNote] = useState<string | null>(null);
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
  useEffect(() => window.timoza?.onHistoryOpened(id => { setHistoryNote(id); useUI.getState().setPage("tasks"); }), []);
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
      if (!(e.ctrlKey || e.metaKey) || e.key !== "Enter" || editor) return;
      e.preventDefault();
      if (floatingTask) return;
      setEditor({ workspaceId: floatingWorkspace ?? historyNote ?? undefined });
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [editor, historyNote]);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "open-notifications") {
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
    desk: <PaperDesk />,
    dashboard: <Dashboard />,
    tasks: <MyTasks key={userId} noteId={historyNote} />,
    calendar: <Calendar />,
    countdown: <CountdownPage />,
    history: <HistoryPage />,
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
      setEditor({ task, date, workspaceId, focus }),
    createNote,
    openHistory: (workspaceId?: string) => {
      setHistoryNote(workspaceId ?? null);
      if (window.timoza) void window.timoza.history(userId, workspaceId).catch((e: Error) => ui.notify(e.message));
      else ui.setPage("tasks");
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
  return (
    <AppContext.Provider value={context}>
      {floatingWorkspace ? (
        <FloatingWorkspace workspaceId={floatingWorkspace} />
      ) : floatingTask ? (
        <LegacyPaperNote taskId={floatingTask} />
      ) : (
        <div className="redesign-shell">
          <header className="redesign-header">
            <button className="redesign-brand" onClick={() => ui.setPage("desk")}><span className="brand-mark">T</span>TIMOZA</button>
            <nav aria-label="Main navigation">
              {(["desk", "tasks", "dashboard"] as const).map(p => {
                const [label, Icon] = destinations[p];
                return <button key={p} aria-current={ui.page === p ? "page" : undefined}
                  onClick={() => { if (p === "tasks") setHistoryNote(null); ui.setPage(p); }}><Icon size={17} />{label}</button>;
              })}
            </nav>
            <div className="redesign-controls">
              <Button variant="ghost" size="icon" aria-label="Toggle theme" onClick={() => void execute({
                type: "settings", patch: { theme: document.documentElement.dataset.theme === "dark" ? "light" : "dark" },
              }).catch(() => {})}>
                {document.documentElement.dataset.theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
              </Button>
              <Button variant="ghost" size="icon" aria-label="Settings" onClick={() => ui.setPage("settings")}><Settings2 size={19} /></Button>
              <NativeWindowControls />
            </div>
          </header>
          <main className="redesign-main" id="main-content">{pages[ui.page]}</main>
          <footer className="redesign-footer">
            <span>TIMOZA {PRODUCT_VERSION_LABEL}</span>
            <button onClick={() => ui.setPage("sync")}>{!online ? <WifiOff size={14} /> : <Check size={14} />}{syncLabel}</button>
            <details><summary aria-label="Additional tools"><Menu size={15} /> Tools</summary>
              <nav aria-label="Additional tools">
                {(["calendar", "countdown", "history", "notifications", "sync"] as const).map(p => {
                  const [label, Icon] = destinations[p];
                  return <button key={p} onClick={e => { e.currentTarget.closest("details")?.removeAttribute("open"); ui.setPage(p); }}><Icon size={15} />{label}</button>;
                })}
              </nav>
            </details>
          </footer>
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
          close={() => setEditor(null)}
        />
      )}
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
