/**
 * The daily reminder. Android plans it with its AlarmManager. Here the next reminders are written down in advance, with their texts:
 * on PC the main process shows them (electron/reminder.ts), in the browser this page and, for an installed app, the service worker.
 */
import { platform, type PlannedReminder } from '@lolaspeak/platform';
import { backend } from './backend.ts';
import { t } from './i18n.ts';
import { DEFAULT_TIME, planReminders } from './reminderPlan.ts';
import { toast } from './ui.tsx';

const PLAN = 'lola-reminder', FILE = '/reminder.json', LATE = 12 * 3_600_000;
export const canRemind = () => !!platform.remind || 'Notification' in window;
const allowed = () => !!platform.remind || ('Notification' in window && Notification.permission === 'granted');
let plan: PlannedReminder[] = [];

interface Sync { register(tag: string, o: { minInterval: number }): Promise<void>; unregister(tag: string): Promise<void> }
async function keep(next: PlannedReminder[]): Promise<void> {
  plan = next;
  if (platform.remind) { await platform.remind(next); return; }
  if (next.length) await (await caches.open(PLAN)).put(FILE, Response.json(next)); else await caches.delete(PLAN);
  const sync = (await navigator.serviceWorker?.getRegistration() as { periodicSync?: Sync } | undefined)?.periodicSync;
  await (next.length ? sync?.register('reminder', { minInterval: 6 * 3_600_000 }) : sync?.unregister('reminder'))?.catch(() => undefined); // only an installed app may
}
/** The app is in use now: the reminders are planned anew from today. */
async function planAgain(): Promise<void> {
  const p = await backend.misc.getPreferences();
  await keep(p.notificationsEnabled && allowed() ? planReminders(p.notificationTime ?? DEFAULT_TIME) : []);
}
async function showDue(): Promise<void> {
  const now = Date.now(), due = plan.filter((x) => x.at <= now).pop();
  if (!due) return;
  await keep(plan.filter((x) => x.at > now));
  if (now - due.at > LATE) return;
  const worker = await navigator.serviceWorker?.getRegistration(), options = { body: due.text, tag: 'reminder', icon: '/icon-192.png' };
  if (worker) await worker.showNotification(due.title, options); else new Notification(due.title, options);
}
export function startReminder(): void {
  const again = () => void planAgain().catch(console.error);
  again();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });
  if (!platform.remind) setInterval(() => void showDue().catch(console.error), 15_000);
}

export async function getReminder(): Promise<{ on: boolean; time: string }> {
  const p = await backend.misc.getPreferences();
  return { on: p.notificationsEnabled === true && allowed(), time: p.notificationTime ?? DEFAULT_TIME };
}
/** Turning it on asks for the permission. False: the learner or the browser said no. */
export async function setReminder(on: boolean, time: string): Promise<boolean> {
  if (on && !allowed()) await Notification.requestPermission();
  const now = on && allowed();
  if (on && !now) toast(t('web.reminder.denied'));
  await backend.misc.updatePreferences({ notificationsEnabled: now, notificationTime: time });
  await planAgain();
  return now;
}
