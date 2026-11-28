import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { emptySnapshot } from "@timoza/core";
import type { Snapshot } from "@timoza/types";
import { describe, expect, it, vi } from "vitest";
import { subscribeRepositoryChanges } from "../../apps/web/src/query-subscription";

const uid = "71663ba0-b201-469f-8be1-8addb30bc32e";
describe("repository changes during initial loading", () => {
  it("does not lose an IPC change that arrives while the first snapshot read is pending", async () => {
    const old = emptySnapshot(uid), fresh = { ...old, revision: 2 };
    let first!: (snapshot: Snapshot) => void, change!: () => void;
    const read = vi.fn().mockImplementationOnce(() => new Promise<Snapshot>((resolve) => { first = resolve; }))
      .mockResolvedValue(fresh);
    const repository = { read, subscribe: (fn: () => void) => { change = fn; return () => {}; } };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const key = ["workspace", uid];
    const off = subscribeRepositoryChanges(repository, client, key);
    const observer = new QueryObserver(client, { queryKey: key, queryFn: read });
    const stop = observer.subscribe(() => {});
    await vi.waitFor(() => expect(read).toHaveBeenCalledOnce());
    change();
    await vi.waitFor(() => expect(observer.getCurrentResult().data).toEqual(fresh));
    first(old);
    await Promise.resolve();
    expect(client.getQueryData(key)).toEqual(fresh);
    expect(read).toHaveBeenCalledTimes(2);
    off(); stop(); client.clear();
  });
  it("removes the old account subscription and suppresses a queued refresh after cleanup", async () => {
    let change!: () => void;
    const unsubscribe = vi.fn(), client = new QueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const repository = { subscribe: (fn: () => void) => { change = fn; return unsubscribe; } };
    const off = subscribeRepositoryChanges(repository, client, ["workspace", uid]);
    change(); off();
    await Promise.resolve(); await Promise.resolve();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(invalidate).not.toHaveBeenCalled();
    client.clear();
  });
});
