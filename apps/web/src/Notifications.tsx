import { requestPermission } from "@timoza/notifications";
import { Button, Empty } from "@timoza/ui";
import { formatDate } from "@timoza/utils";
import { Bell, Check, Clock3 } from "lucide-react";
import { PageHeading } from "./components";
import { useApp } from "./context";
import { useUI } from "./state";
export function Notifications() {
  const { snapshot, settings, execute, edit } = useApp();
  const { notify } = useUI();
  const reminders = snapshot.data.reminders
    .filter((r) => !r.dismissedAt)
    .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));
  return (
    <>
      <PageHeading
        eyebrow="A TIMELY LITTLE NUDGE"
        title="Keep the important things close."
        description="Upcoming reminders and notification activity, all in one place."
      >
        <Button
          variant="secondary"
          onClick={async () => {
            try {
              if (!window.timoza) {
                const p = await requestPermission();
                if (p !== "granted")
                  throw Error(
                    "Notification permission was not granted. Update this site’s browser permissions.",
                  );
              }
              await execute({
                type: "settings",
                patch: { notifications: true },
              });
              notify("Notifications enabled");
            } catch (e) {
              notify(e instanceof Error ? e.message : String(e));
            }
          }}
        >
          <Bell size={16} />
          Enable notifications
        </Button>
      </PageHeading>
      <div className="info-banner">
        <Bell size={20} />
        <div>
          <strong>
            {settings.notifications
              ? "Reminders are enabled"
              : "Reminders are currently off"}
          </strong>
          <p>
            {window.timoza
              ? "Windows reminders run while TIMOZA is in the tray, including when the dashboard is closed."
              : "Browser reminders work while TIMOZA is open. Closed-browser delivery requires the push worker and a push subscription in Settings."}
          </p>
        </div>
      </div>
      <section className="panel">
        {reminders.length ? (
          reminders.map((r) => {
            const t = snapshot.data.tasks.find((t) => t.id === r.taskId);
            return (
              <div className="notification-row" key={r.id}>
                <span className="notification-icon">
                  <Bell size={18} />
                </span>
                <button
                  className="notification-copy"
                  onClick={() => t && edit(t)}
                >
                  <strong>{t?.title ?? "Task"}</strong>
                  <p>
                    {r.kind === "overdue" ? "Deadline passed" : "Task reminder"}{" "}
                    · {r.deliveredAt ? "Delivered" : "Scheduled"}{" "}
                    {formatDate(
                      r.snoozedUntil ?? r.scheduledAt,
                      settings.timezone,
                    )}
                  </p>
                </button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    void execute({
                      type: "reminder",
                      id: r.id,
                      action: "snooze",
                      minutes: settings.snoozeMinutes,
                    })
                  }
                >
                  <Clock3 size={15} />
                  Snooze {settings.snoozeMinutes}m
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Dismiss reminder for ${t?.title}`}
                  onClick={() =>
                    void execute({
                      type: "reminder",
                      id: r.id,
                      action: "dismiss",
                    })
                  }
                >
                  <Check size={17} />
                </Button>
              </div>
            );
          })
        ) : (
          <Empty
            title="A quiet notification center"
            text="Task reminders will appear here. You choose when to be reminded."
          />
        )}
      </section>
    </>
  );
}
