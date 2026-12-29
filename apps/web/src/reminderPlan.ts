/** When the learner is reminded, and with which text. */
import type { PlannedReminder } from '@lolaspeak/platform';
import { t, type TextKey } from './i18n.ts';

export const DEFAULT_TIME = '19:00';
/** Every day for a week, then ever more seldom while the app is not used (ScheduledNotificationContentHelper.kt). */
const LATER: [day: number, text: number][] = [[8, 0], [20, 1], [40, 2], [60, 3], [80, 4], [120, 5], [200, 3], [300, 4], [400, 5]];
export function planReminders(time: string, now = new Date()): PlannedReminder[] {
  const [hours = 19, minutes = 0] = time.split(':').map(Number);
  const days = [...Array.from({ length: 8 }, (_, day): [number, number] => [day, Math.floor(Math.random() * 6)]), ...LATER];
  return days.map(([day, n]) => ({ at: new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, hours, minutes).getTime(), title: t(`notifications.daily.fallback.title.${n}` as TextKey), text: t(`notifications.daily.fallback.text.${n}` as TextKey) }))
    .filter((x) => x.at > now.getTime());
}
