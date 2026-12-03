import { PRODUCT_VERSION_LABEL } from "@timoza/utils";
import { exportBackup, validateBackup } from "@timoza/core";
import { requestPermission, subscribePush } from "@timoza/notifications";
import { Button } from "@timoza/ui";
import { csv, download } from "@timoza/utils";
import {
  Bell,
  Database,
  Download,
  LogOut,
  Monitor,
  Moon,
  Plus,
  Sun,
  Upload,
  UserRound,
} from "lucide-react";
import { useRef, useState } from "react";
import { cloud } from "./cloud";
import { PageHeading } from "./components";
import { useApp } from "./context";
import { useUI } from "./state";
import { Updates } from './Updates';
export function Settings() {
  const {
    snapshot,
    settings,
    execute,
    confirm,
    email,
    emailVerified,
    openAuth,
    signOut,
  } = useApp();
  const { notify } = useUI();
  const [category, setCategory] = useState("");
  const [color, setColor] = useState("#a5edcf");
  const [password, setPassword] = useState("");
  const [zone, setZone] = useState(settings.timezone);
  const input = useRef<HTMLInputElement>(null);
  const patch = (p: Parameters<typeof execute>[0] & { type: "settings" }) =>
    void execute(p).catch((e) => notify(String(e)));
  async function restore(file?: File) {
    if (!file) return;
    try {
      if (file.size > 25 * 1024 * 1024) throw Error("Backup exceeds 25 MB");
      const preview = await validateBackup(await file.text(), snapshot.userId);
      confirm(
        "Restore this backup?",
        `${preview.counts.tasks} tasks, ${preview.counts.task_events} events, ${preview.counts.categories} categories. Only records with new IDs will be added. Existing records will be preserved.`,
        async () => {
          await execute({ type: "restore", data: preview.data });
          notify("Backup merged successfully");
        },
      );
    } catch (e) {
      notify(e instanceof Error ? e.message : "Invalid backup");
    } finally {
      if (input.current) input.current.value = "";
    }
  }
  return (
    <>
      <p className="product-version">TIMOZA {PRODUCT_VERSION_LABEL}</p>
      <p className="muted">Tasks become Done when their deadline passes. This does not confirm the work was finished. You can mark a task Active again or change its deadline.</p>
      <Updates />
      <PageHeading
        eyebrow="MAKE YOURSELF AT HOME"
        title="A workspace that feels like you."
        description="A few thoughtful preferences, for the way you work."
      />
      <div className="settings-layout">
        <section className="panel">
          <div className="settings-title">
            <UserRound size={20} />
            <div>
              <h2>Your account</h2>
              <p>{email ?? "Local workspace · available offline"}</p>
            </div>
          </div>
          <p className="muted">
            Local and signed-in workspaces are isolated. Sign in on another
            device to access your cloud workspace.
          </p>
          {email ? (
            <>
              {!emailVerified && (
                <div className="error-box">
                  Verify your email before cloud synchronization.{" "}
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      const { error } = await cloud!.auth.resend({
                        type: "signup",
                        email,
                      });
                      notify(
                        error
                          ? error.message
                          : "Verification email requested. Check your inbox.",
                      );
                    }}
                  >
                    Resend verification email
                  </Button>
                </div>
              )}
              <div className="row">
                <input
                  type="password"
                  minLength={12}
                  placeholder="New password (12+ characters)"
                  aria-label="New account password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <Button
                  variant="secondary"
                  disabled={password.length < 12}
                  onClick={async () => {
                    const { error } = await cloud!.auth.updateUser({
                      password,
                    });
                    if (error) notify(error.message);
                    else {
                      setPassword("");
                      notify("Password updated");
                    }
                  }}
                >
                  Change password
                </Button>
              </div>
              <Button variant="ghost" onClick={() => void signOut()}>
                <LogOut size={16} />
                Sign out
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={openAuth}>
              Sign in or create account
            </Button>
          )}
        </section>
        <section className="panel">
          <div className="settings-title">
            <Monitor size={20} />
            <div>
              <h2>Appearance</h2>
              <p>Choose the light that works for you.</p>
            </div>
          </div>
          <div className="theme-options">
            {(
              [
                { id: "light", icon: Sun, label: "Light" },
                { id: "dark", icon: Moon, label: "Dark" },
                { id: "system", icon: Monitor, label: "System" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                className={settings.theme === t.id ? "selected" : ""}
                onClick={() =>
                  patch({ type: "settings", patch: { theme: t.id } })
                }
              >
                <t.icon size={24} />
                <span>{t.label}</span>
              </button>
            ))}
          </div>
          <label className="setting-row">
            Accent color
            <select
              value={settings.accent}
              onChange={(e) =>
                patch({
                  type: "settings",
                  patch: { accent: e.target.value as typeof settings.accent },
                })
              }
            >
              <option value="mint">Mint</option>
              <option value="violet">Violet</option>
              <option value="blue">Blue</option>
            </select>
          </label>
        </section>
        <section className="panel">
          <div className="settings-title">
            <Sun size={20} />
            <div>
              <h2>Time & dates</h2>
              <p>Clear across timezones.</p>
            </div>
          </div>
          <label className="setting-row">
            Timezone
            <div className="row">
              <input
                aria-label="Preferred timezone"
                value={zone}
                onChange={(e) => setZone(e.target.value)}
              />
              <Button
                variant="secondary"
                onClick={() => {
                  try {
                    new Intl.DateTimeFormat("en", { timeZone: zone });
                    patch({ type: "settings", patch: { timezone: zone } });
                    notify("Timezone saved");
                  } catch {
                    notify("Enter a valid IANA timezone, such as Asia/Dhaka");
                  }
                }}
              >
                Save
              </Button>
            </div>
          </label>
          <label className="setting-row">
            24-hour clock
            <input
              type="checkbox"
              checked={settings.hour24}
              onChange={(e) =>
                patch({ type: "settings", patch: { hour24: e.target.checked } })
              }
            />
          </label>
          <label className="setting-row">
            First day of week
            <select
              value={settings.weekStart}
              onChange={(e) =>
                patch({
                  type: "settings",
                  patch: { weekStart: Number(e.target.value) },
                })
              }
            >
              <option value={1}>Monday</option>
              <option value={0}>Sunday</option>
            </select>
          </label>
          <label className="setting-row">
            Date format
            <select
              value={settings.dateFormat}
              onChange={(e) =>
                patch({
                  type: "settings",
                  patch: { dateFormat: e.target.value as "medium" | "short" },
                })
              }
            >
              <option value="medium">25 Nov 2026</option>
              <option value="short">25/11/2026</option>
            </select>
          </label>
          <p className="muted">
            English · localization resources are ready for Bangla.
          </p>
        </section>
        <section className="panel">
          <div className="settings-title">
            <Bell size={20} />
            <div>
              <h2>Notifications</h2>
              <p>Useful reminders, on your terms.</p>
            </div>
          </div>
          <label className="setting-row">
            Enable reminders
            <input
              type="checkbox"
              checked={settings.notifications}
              onChange={async (e) => {
                const checked = e.target.checked;
                if (checked && !window.timoza) {
                  try {
                    if ((await requestPermission()) !== "granted") {
                      notify(
                        "Allow notifications in your browser site settings.",
                      );
                      return;
                    }
                  } catch (e) {
                    notify(String(e));
                    return;
                  }
                }
                patch({ type: "settings", patch: { notifications: checked } });
              }}
            />
          </label>
          <label className="setting-row">
            Notification sound
            <input
              type="checkbox"
              checked={settings.sound}
              onChange={(e) =>
                patch({ type: "settings", patch: { sound: e.target.checked } })
              }
            />
          </label>
          <label className="setting-row">
            Snooze duration
            <select
              value={settings.snoozeMinutes}
              onChange={(e) =>
                patch({
                  type: "settings",
                  patch: { snoozeMinutes: Number(e.target.value) },
                })
              }
            >
              {[5, 10, 15, 30, 60].map((v) => (
                <option value={v} key={v}>
                  {v} minutes
                </option>
              ))}
            </select>
          </label>
          <p className="muted">
            {window.timoza
              ? "Native notifications continue in the system tray. Windows must be running."
              : "Open-tab reminders are supported. Push delivery while closed requires VAPID configuration and a deployed scheduler."}
          </p>
          {!window.timoza && (
            <Button
              variant="secondary"
              disabled={!email || !import.meta.env.VITE_VAPID_PUBLIC_KEY}
              onClick={async () => {
                try {
                  if ((await requestPermission()) !== "granted")
                    throw Error("Notification permission is required");
                  await subscribePush(
                    cloud!,
                    snapshot.userId,
                    import.meta.env.VITE_VAPID_PUBLIC_KEY,
                  );
                  notify("Push subscription saved");
                } catch (e) {
                  notify(String(e));
                }
              }}
            >
              Enable background push
            </Button>
          )}
        </section>
        <section className="panel">
          <div className="settings-title">
            <Plus size={20} />
            <div>
              <h2>Your categories</h2>
              <p>A place for every part of life.</p>
            </div>
          </div>
          <div className="category-list">
            {snapshot.data.categories.map((c) => (
              <span key={c.id}>
                <i style={{ background: c.color }} />
                {c.name}
              </span>
            ))}
          </div>
          <form
            className="row"
            onSubmit={async (e) => {
              e.preventDefault();
              if (category.trim()) {
                await execute({ type: "category", name: category, color });
                setCategory("");
              }
            }}
          >
            <input
              aria-label="New category name"
              placeholder="New category"
              maxLength={60}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
            <input
              type="color"
              aria-label="Category color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={!category.trim()}
            >
              <Plus size={16} />
              Add
            </Button>
          </form>
        </section>
        <section className="panel">
          <div className="settings-title">
            <Database size={20} />
            <div>
              <h2>Your data belongs to you</h2>
              <p>Portable, validated, and preserved.</p>
            </div>
          </div>
          <div className="row wrap">
            <Button
              variant="secondary"
              onClick={async () =>
                download(
                  `timoza-backup-${new Date().toISOString().slice(0, 10)}.json`,
                  await exportBackup(snapshot),
                )
              }
            >
              <Download size={16} />
              Export backup
            </Button>
            <Button variant="secondary" onClick={() => input.current?.click()}>
              <Upload size={16} />
              Restore backup
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                download(
                  "timoza-tasks.csv",
                  csv([
                    [
                      "ID",
                      "Title",
                      "Status",
                      "Deadline (UTC)",
                      "Timezone",
                      "Priority",
                      "Created",
                      "Completed",
                      "Archived",
                      "Deleted at",
                    ],
                    ...snapshot.data.tasks.map((t) => [
                      t.id,
                      t.title,
                      t.status,
                      t.deadline,
                      t.timezone,
                      t.priority,
                      t.createdAt,
                      t.completedAt,
                      t.archived,
                      t.deletedAt,
                    ]),
                  ]),
                  "text/csv",
                )
              }
            >
              Export tasks CSV
            </Button>
          </div>
          <input
            ref={input}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => void restore(e.target.files?.[0])}
          />
          <p className="muted">
            JSON backups contain all records, schema metadata, timezone, and a
            SHA-256 integrity check. Restore adds missing records and verifies
            workspace ownership. Cloud sync is a live replica, not a
            point-in-time backup.
          </p>
        </section>
      </div>
    </>
  );
}
