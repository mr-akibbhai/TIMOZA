import { useEffect, useState } from "react";

// Only the dashboard may activate an account. Other native windows wait for it.
export function useDesktopAccount(userId: string, authReady: boolean, controller: boolean) {
  const [activeUser, setActiveUser] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => {
    const bridge = window.timoza;
    if (!bridge) return;
    let mounted = true;
    let changed = false;
    const unsubscribe = bridge.onAccountChanged((uid) => {
      changed = true;
      if (mounted) setActiveUser(uid);
    });
    void bridge.currentAccount().then((uid) => {
      if (mounted && !changed) setActiveUser(uid);
    }).catch((e: Error) => { if (mounted) setError(e); });
    return () => { mounted = false; unsubscribe(); };
  }, []);
  useEffect(() => {
    const bridge = window.timoza;
    if (!bridge || !controller || !authReady) return;
    let mounted = true;
    setError(null);
    void bridge.initializeAccount(userId).catch((e: Error) => {
      if (mounted) setError(e);
    });
    return () => {
      mounted = false;
      void bridge.initializeAccount(null).catch(() => {});
    };
  }, [userId, authReady, controller]);
  return {
    ready: authReady && (!window.timoza || (controller ? activeUser === userId : activeUser !== null)),
    userId: activeUser,
    error,
  };
}

export function useWallClock() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 1000);
    const unsubscribe = window.timoza?.onClockChanged(tick);
    window.addEventListener("focus", tick);
    window.addEventListener("pageshow", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      unsubscribe?.();
      window.removeEventListener("focus", tick);
      window.removeEventListener("pageshow", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return now;
}
