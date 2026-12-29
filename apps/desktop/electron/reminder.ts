/** The daily reminder. The page plans it (apps/web/src/reminder.ts); this process shows it, also while the window is closed. */
import { app, Notification } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

interface Planned { at: number; title: string; text: string }
/** The PC was off at that time: today's reminder still makes sense, yesterday's does not. */
const LATE = 12 * 3_600_000;
const file = () => path.join(app.getPath('userData'), 'reminder.json');
let plan: Planned[] = [], shown: Notification | null = null;

const isPlanned = (x: unknown): x is Planned => typeof x === 'object' && x !== null && typeof (x as Planned).at === 'number' && typeof (x as Planned).title === 'string' && typeof (x as Planned).text === 'string';
function save(next: Planned[]): void {
  plan = next;
  try { writeFileSync(file(), JSON.stringify(plan)); } catch (e) { console.error(e); }
}
export const reminderOn = () => plan.length > 0;

export function startReminder(open: () => void): void {
  try { plan = (JSON.parse(readFileSync(file(), 'utf8')) as unknown[]).filter(isPlanned); } catch { /* there is none */ }
  setInterval(() => {
    const now = Date.now(), due = plan.filter((x) => x.at <= now).pop();
    if (!due) return;
    save(plan.filter((x) => x.at > now));
    if (now - due.at > LATE || !Notification.isSupported()) return;
    shown = new Notification({ title: due.title, body: due.text });
    shown.on('click', open);
    shown.show();
  }, 15_000);
}
/** An empty plan ends the reminder. With one the program starts with the PC, without a window. */
export function setReminder(next: unknown): void {
  if (!Array.isArray(next) || next.length > 100 || !next.every(isPlanned)) throw new TypeError('reminder:set');
  save(next.map(({ at, title, text }) => ({ at, title: title.slice(0, 200), text: text.slice(0, 500) })));
  if (app.isPackaged && process.platform !== 'linux') app.setLoginItemSettings({ openAtLogin: reminderOn(), args: ['--hidden'] });
}
