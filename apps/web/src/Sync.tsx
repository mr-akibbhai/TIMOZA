import type { Conflict, Document } from "@timoza/types";
import { Button, Modal } from "@timoza/ui";
import { formatDate } from "@timoza/utils";
import { Check, Cloud, GitMerge, RefreshCw, WifiOff } from "lucide-react";
import { useState } from "react";
import { PageHeading } from "./components";
import { useApp } from "./context";
export function Sync() {
  const {
    snapshot,
    settings,
    sync,
    syncing,
    syncError,
    online,
    email,
    emailVerified,
    openAuth,
    execute,
  } = useApp();
  const [selected, setSelected] = useState<Conflict | null>(null);
  const [merged, setMerged] = useState<Record<string, unknown>>({});
  async function resolve(choice: "local" | "remote", merged?: Document) {
    if (!selected) return;
    try {
      await execute({
        type: "resolve",
        id: selected.id,
        choice,
        merged,
        expectedLocalVersion: selected.local.version,
      });
      setSelected(null);
    } catch {
      // execute already displays the error. Reopening obtains the latest draft.
      setSelected(null);
    }
  }
  const state = !online
    ? "Offline"
    : snapshot.conflicts.length
      ? "Conflict detected"
      : syncError
        ? "Sync error"
        : syncing
          ? "Syncing"
          : email && !emailVerified
            ? "Email verification required"
            : !email
              ? "Local workspace"
              : snapshot.operations.length
                ? "Pending changes"
                : "Synced";
  return (
    <>
      <PageHeading
        eyebrow="YOUR WORK, WHEREVER YOU ARE"
        title="Stay connected. Stay in control."
        description="Changes save locally first. Cloud synchronization keeps your own devices together."
      >
        <Button
          disabled={syncing || !online || !email || !emailVerified}
          onClick={() => void sync()}
        >
          <RefreshCw size={16} className={syncing ? "spin" : ""} />
          Sync now
        </Button>
      </PageHeading>
      <section className="panel sync-status">
        <span className="sync-orb">
          {online ? <Cloud size={30} /> : <WifiOff size={30} />}
        </span>
        <div>
          <h2>{state}</h2>
          <p>
            {email
              ? `Signed in as ${email}`
              : "Your data stays on this device until you sign in to a TIMOZA account."}
          </p>
          <small className="muted">
            {snapshot.lastSyncedAt
              ? `Last synchronized ${formatDate(snapshot.lastSyncedAt, settings.timezone)}`
              : "No cloud synchronization yet"}{" "}
            · {snapshot.operations.length} queued operations
          </small>
        </div>
        {!email && (
          <Button variant="secondary" onClick={openAuth}>
            Connect account
          </Button>
        )}
      </section>
      {syncError && (
        <p className="error-box" role="alert">
          {syncError}
        </p>
      )}
      <section className="panel">
        <div className="section-heading">
          <h2>Conflicts to review</h2>
          <span className="count-badge">{snapshot.conflicts.length}</span>
        </div>
        {snapshot.conflicts.length ? (
          snapshot.conflicts.map((c) => (
            <div className="conflict-row" key={c.id}>
              <GitMerge size={20} />
              <div>
                <h3>{"title" in c.local ? String(c.local.title) : c.entity}</h3>
                <p>
                  Local version {c.local.version} · Cloud version{" "}
                  {c.remote.version}
                </p>
              </div>
              <Button
                variant="secondary"
                onClick={() => {
                  setSelected(c);
                  setMerged({ ...c.local });
                }}
              >
                Review changes
              </Button>
            </div>
          ))
        ) : (
          <div className="quiet-empty horizontal">
            <Check size={20} />
            <p>No conflicting changes. Your edits are preserved.</p>
          </div>
        )}
      </section>
      <section className="panel">
        <div className="section-heading">
          <h2>Pending operations</h2>
          <span className="muted">Retryable · idempotent</span>
        </div>
        {snapshot.operations.length ? (
          <div className="operations-list">
            {snapshot.operations.slice(0, 100).map((o) => (
              <div key={o.id}>
                <span className="capitalize">
                  {o.entity.replaceAll("_", " ")}
                </span>
                <code>{o.recordId.slice(0, 8)}</code>
                <span>
                  v{o.baseVersion} → v{o.record.version}
                </span>
                <span className={o.error ? "error" : "muted"}>
                  {o.error ?? "Waiting to synchronize"}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">
            All local changes have been acknowledged by the cloud.
          </p>
        )}
      </section>
      <Modal
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title="Resolve concurrent changes"
        description="Compare both records. Choose a complete version or merge individual fields."
        wide
      >
        {selected && (
          <>
            <div className="conflict-comparison">
              {Object.keys(selected.local)
                .filter(
                  (k) =>
                    ![
                      "id",
                      "userId",
                      "version",
                      "createdAt",
                      "updatedAt",
                    ].includes(k),
                )
                .map((key) => {
                  const local = (
                      selected.local as unknown as Record<string, unknown>
                    )[key],
                    remote = (
                      selected.remote as unknown as Record<string, unknown>
                    )[key];
                  if (JSON.stringify(local) === JSON.stringify(remote))
                    return null;
                  return (
                    <div key={key}>
                      <strong>{key}</strong>
                      <pre>{JSON.stringify(local, null, 2)}</pre>
                      <pre>{JSON.stringify(remote, null, 2)}</pre>
                      <select
                        aria-label={`Resolve ${key}`}
                        onChange={(e) =>
                          setMerged({
                            ...merged,
                            [key]: e.target.value === "local" ? local : remote,
                          })
                        }
                      >
                        <option value="local">Use local field</option>
                        <option value="remote">Use cloud field</option>
                      </select>
                    </div>
                  );
                })}
            </div>
            <p className="muted">
              Left: this device. Right: cloud. The next sync checks the cloud
              version again.
            </p>
            <div className="form-footer">
              <Button variant="ghost" onClick={() => void resolve("remote")}>
                Use cloud version
              </Button>
              <Button variant="secondary" onClick={() => void resolve("local")}>
                Keep local version
              </Button>
              <Button
                onClick={() =>
                  void resolve("local", merged as unknown as Document)
                }
              >
                Save merged version
              </Button>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
