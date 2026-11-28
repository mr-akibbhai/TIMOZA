import type { Snapshot, Reminder, Repository } from "@timoza/types";
import { Capacitor } from '@capacitor/core';
export function dueReminders(s: Snapshot, now = Date.now()): Reminder[] {
  return s.data.reminders.filter((r) => {
    const task = s.data.tasks.find((t) => t.id === r.taskId);
    return (
      task?.status === "open" &&
      !task.deletedAt &&
      !task.archived &&
      !r.deliveredAt &&
      !r.dismissedAt &&
      Date.parse(r.snoozedUntil ?? r.scheduledAt) <= now
    );
  });
}
export async function requestPermission() {
  if (Capacitor.isNativePlatform()) {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    return (await LocalNotifications.requestPermissions()).display === 'granted' ? 'granted' : 'denied';
  }
  if (!("Notification" in window))
    throw Error("This browser does not support notifications");
  return Notification.requestPermission();
}
export async function deliverBrowserReminders(repository: Repository) {
  if (
    window.timoza || Capacitor.isNativePlatform() ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  )
    return;
  const run = async () => {
    const s = await repository.read();
    if (!s.data.user_settings[0].notifications) return;
    for (const r of dueReminders(s)) {
      const task = s.data.tasks.find((t) => t.id === r.taskId)!;
      const options = {
        body: task.title,
        tag: `${r.id}:${r.snoozedUntil ?? r.scheduledAt}`,
        data: { taskId: task.id, reminderId: r.id },
        icon: "./icon-192.png",
        silent: !s.data.user_settings[0].sound,
      };
      const registration = await navigator.serviceWorker?.getRegistration();
      if (registration)
        await registration.showNotification(
          r.kind === "overdue" ? "Deadline passed" : "Coming up in TIMOZA",
          options,
        );
      else new Notification("TIMOZA", options);
      await repository.execute({
        type: "reminder",
        id: r.id,
        action: "deliver",
      });
    }
  };
  if (navigator.locks)
    await navigator.locks.request(
      "timoza-reminders",
      { ifAvailable: true },
      async (lock) => {
        if (lock) await run();
      },
    );
  else await run();
}
export async function subscribePush(
  client: { from: Function },
  userId: string,
  publicKey: string,
) {
  if (!("PushManager" in window))
    throw Error("This browser does not support background push");
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg?.active)
    throw Error("Open the production web app before enabling background push");
  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    const text = publicKey.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: bytes,
    });
  }
  const { error } = await client.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: subscription.endpoint,
      subscription: subscription.toJSON(),
    },
    { onConflict: "endpoint" },
  );
  if (error) throw error;
  return subscription;
}
