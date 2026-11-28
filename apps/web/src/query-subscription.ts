import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { Repository } from "@timoza/types";

export function subscribeRepositoryChanges(repository: Pick<Repository, "subscribe">, client: QueryClient, key: QueryKey) {
  let closed = false;
  const off = repository.subscribe?.(() => {
    // Invalidation alone reuses an initial in-flight read when it has no cached
    // data. Cancel that stale result first, then read after the committed change.
    void client.cancelQueries({ queryKey: key, exact: true }).then(() => {
      if (!closed) return client.invalidateQueries({ queryKey: key, exact: true });
    }).catch(() => {}); // Query read errors are reported by the existing query UI.
  });
  return () => { closed = true; off?.(); };
}
