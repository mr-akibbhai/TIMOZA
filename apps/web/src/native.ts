import { Capacitor, registerPlugin } from '@capacitor/core';
import type { Snapshot } from '@timoza/types';
import { useEffect, useRef } from 'react';
import { setDownloadAdapter } from '@timoza/utils';

export const isAndroid = Capacitor.getPlatform() === 'android';
const widget = registerPlugin<{
  saveText(input: { name: string; text: string; mime: string }): Promise<void>;
  activateAccount(input: { userId: string | null }): Promise<{ changed: boolean }>;
  publish(input: { userId: string; tasks: { id: string; title: string; deadline: number }[] }): Promise<void>;
}>('TimozaWidget');
let queue = Promise.resolve();
const enqueue = (fn: () => Promise<void>) => { queue = queue.catch(() => {}).then(fn); return queue; };
export function nativeTaskSnapshot(snapshot: Snapshot) {
  return snapshot.data.tasks.filter((t) => t.status === 'open' && !t.deletedAt && !t.archived)
    .sort((a, b) => Date.parse(a.deadline) - Date.parse(b.deadline)).slice(0, 2000)
    .map(({ id, title, deadline }) => ({ id, title, deadline: Date.parse(deadline) }));
}
export function notificationId(id: string) {
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 1) || 1;
}
export function useNativeSnapshot(userId: string, ready: boolean, snapshot?: Snapshot) {
  const owner = useRef('');
  useEffect(() => {
    if (!isAndroid) return;
    // Auth is still loading on cold start. Keep the last known account's saved
    // widget selection until Auth identifies the current account, including offline.
    if (!ready) { owner.current = ''; return; }
    owner.current = userId;
    // Clear the prior account promptly even if an earlier reminder refresh is pending.
    const activated = widget.activateAccount({ userId });
    void enqueue(async () => {
      const { changed } = await activated;
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      if (changed) await LocalNotifications.removeAllDeliveredNotifications();
      const { notifications } = await LocalNotifications.getPending();
      if (notifications.length) await LocalNotifications.cancel({ notifications });
    }).catch(() => console.error('Android account projection is unavailable'));
  }, [userId, ready]);
  useEffect(() => {
    if (!isAndroid || !ready || !snapshot || snapshot.userId !== userId) return;
    void enqueue(async () => {
      if (owner.current !== userId) return;
      await widget.publish({ userId, tasks: nativeTaskSnapshot(snapshot) });
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length) await LocalNotifications.cancel(pending);
      if (!snapshot.data.user_settings[0]?.notifications || (await LocalNotifications.checkPermissions()).display !== 'granted') return;
      const tasks = new Map(snapshot.data.tasks.map((t) => [t.id, t]));
      const notifications = snapshot.data.reminders.filter((r) => {
        const task = tasks.get(r.taskId);
        return task?.status === 'open' && !task.deletedAt && !task.archived && !r.deliveredAt && !r.dismissedAt && Date.parse(r.snoozedUntil ?? r.scheduledAt) > Date.now();
      }).sort((a, b) => Date.parse(a.snoozedUntil ?? a.scheduledAt) - Date.parse(b.snoozedUntil ?? b.scheduledAt)).slice(0, 256)
        .map((r) => ({ id: notificationId(r.id), title: r.kind === 'overdue' ? 'Deadline passed' : 'Coming up in TIMOZA', body: tasks.get(r.taskId)!.title, schedule: { at: new Date(r.snoozedUntil ?? r.scheduledAt) }, extra: { taskId: r.taskId } }));
      if (notifications.length && owner.current === userId) await LocalNotifications.schedule({ notifications });
    }).catch(() => console.error('Android widget or reminder refresh failed'));
  }, [userId, ready, snapshot]);
}
export function authRedirect() {
  return isAndroid ? undefined : location.protocol === 'file:' ? undefined : location.origin + location.pathname;
}
export async function installNativeLifecycle() {
  if (!isAndroid) return;
  document.documentElement.classList.add('timoza-android');
  setDownloadAdapter((name, text, mime) => { void widget.saveText({ name, text, mime }).catch(() => window.dispatchEvent(new Event('timoza:export-error'))); });
  const { App } = await import('@capacitor/app');
  await App.addListener('appStateChange', ({ isActive }) => { if (isActive) { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('online')); } });
  await App.addListener('backButton', ({ canGoBack }) => { if (document.querySelector('[role="dialog"]')) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); else if (canGoBack) history.back(); else void App.minimizeApp(); });
}
