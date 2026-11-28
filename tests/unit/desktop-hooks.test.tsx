// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DesktopBridge } from "@timoza/types";
import { countdown } from "@timoza/core";
import { useDesktopAccount, useWallClock } from "../../apps/web/src/desktop";

const uid = "71663ba0-b201-469f-8be1-8addb30bc32e";
let account: (uid: string | null) => void;
let wake: () => void;
const offAccount = vi.fn(), offClock = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  window.timoza = {
    initializeAccount: vi.fn().mockResolvedValue(undefined),
    currentAccount: vi.fn().mockResolvedValue(null),
    onAccountChanged: vi.fn((fn) => { account = fn; return offAccount; }),
    onClockChanged: vi.fn((fn) => { wake = fn; return offClock; }),
  } as unknown as DesktopBridge;
});
afterEach(() => { cleanup(); delete window.timoza; vi.useRealTimers(); });

describe("Auth and local account initialization gate", () => {
  it("waits for Auth readiness and main-process initialization before showing data", async () => {
    const { result, rerender } = renderHook(({ ready }) => useDesktopAccount(uid, ready, true),
      { initialProps: { ready: false } });
    expect(window.timoza!.initializeAccount).not.toHaveBeenCalled();
    expect(result.current.ready).toBe(false);
    rerender({ ready: true });
    expect(window.timoza!.initializeAccount).toHaveBeenCalledWith(uid);
    expect(result.current.ready).toBe(false);
    act(() => account(uid));
    expect(result.current.ready).toBe(true);
    act(() => account(null));
    expect(result.current.ready).toBe(false);
  });
  it("binds auxiliary windows to the dashboard account instead of a renderer's cached identity", async () => {
    const { result } = renderHook(() => useDesktopAccount(uid, true, false));
    act(() => account("9bab1919-28c0-4c81-8fe9-d148922b9abb"));
    expect(result.current.ready).toBe(true);
    expect(result.current.userId).toBe("9bab1919-28c0-4c81-8fe9-d148922b9abb");
    act(() => account(uid));
    expect(result.current.ready).toBe(true);
    expect(window.timoza!.initializeAccount).not.toHaveBeenCalled();
  });
  it("does not let a stale initial response overwrite a newer account event", async () => {
    let resolve!: (uid: string | null) => void;
    vi.mocked(window.timoza!.currentAccount).mockReturnValue(new Promise((r) => { resolve = r; }));
    const { result } = renderHook(() => useDesktopAccount(uid, true, false));
    act(() => account(uid));
    await act(async () => resolve(null));
    expect(result.current.ready).toBe(true);
  });
  it("hides the old workspace on account change and releases the previous selection", async () => {
    const { result, rerender, unmount } = renderHook(({ id }) => useDesktopAccount(id, true, true),
      { initialProps: { id: uid } });
    act(() => account(uid));
    expect(result.current.ready).toBe(true);
    rerender({ id: "9bab1919-28c0-4c81-8fe9-d148922b9abb" });
    expect(result.current.ready).toBe(false);
    expect(window.timoza!.initializeAccount).toHaveBeenCalledWith(null);
    unmount();
    expect(offAccount).toHaveBeenCalledOnce();
  });
  it("reports failed local initialization without displaying a workspace", async () => {
    vi.mocked(window.timoza!.initializeAccount).mockRejectedValue(new Error("Storage unavailable"));
    const { result } = renderHook(() => useDesktopAccount(uid, true, true));
    await waitFor(() => expect(result.current.error?.message).toBe("Storage unavailable"));
    expect(result.current.ready).toBe(false);
  });
  it("keeps the browser independent of the native bridge", () => {
    delete window.timoza;
    const { result } = renderHook(() => useDesktopAccount(uid, true, true));
    expect(result.current.ready).toBe(true);
  });
});

describe("deadline clock recovery (simulated time, no OS clock changes)", () => {
  it("recomputes from the wall clock on wake, forward/backward changes, focus and restart", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-28T00:00:00Z"));
    const deadline = "2026-11-28T01:00:00Z";
    const { result, unmount } = renderHook(useWallClock);
    expect(countdown(deadline, result.current).total).toBe(3600);
    act(() => { vi.setSystemTime(new Date("2026-11-28T02:00:00Z")); wake(); });
    expect(countdown(deadline, result.current).overdue).toBe(true);
    act(() => { vi.setSystemTime(new Date("2026-11-28T00:30:00Z")); vi.advanceTimersByTime(1000); });
    expect(countdown(deadline, result.current).total).toBe(1799);
    act(() => { vi.setSystemTime(new Date("2026-11-28T00:45:00Z")); window.dispatchEvent(new Event("focus")); });
    expect(countdown(deadline, result.current).total).toBe(900);
    act(() => { vi.setSystemTime(new Date("2026-11-28T00:50:00Z")); document.dispatchEvent(new Event("visibilitychange")); });
    expect(countdown(deadline, result.current).total).toBe(600);
    unmount();
    expect(offClock).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    const restarted = renderHook(useWallClock);
    expect(countdown(deadline, restarted.result.current).total).toBe(600);
  });
});
