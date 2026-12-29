/**
 * The learner's account, in the web version. The app always works on the database of the device; what changes there goes to the account a moment later, and what other
 * devices saved comes back. Without a connection nothing is lost: it goes on when there is one. Which rows these are: packages/data/src/backend/sync.ts.
 */
import type { Account, Change } from '@lolaspeak/data';
import { contentUrl, deleteRecordings, platform } from '@lolaspeak/platform';
import { useSyncExternalStore } from 'react';
import { backend } from './backend.ts';
import { lookForServer, request, ServerError } from './server.ts';
import { updateSettings } from './settings.ts';

export const DATABASE = 'database/backend_no_tran.db';
export interface AccountState {
  account: Account | null;
  /** `waiting`: there is no connection. `expired`: the learner has to sign in again. */
  status: 'saved' | 'saving' | 'waiting' | 'expired';
  savedAt: number | null;
  /** Goes up when progress of another device came: the page shows it. */ news: number;
}
let state: AccountState = { account: null, status: 'waiting', savedAt: null, news: 0 };
const listeners = new Set<() => void>();
function set(change: Partial<AccountState>): void { state = { ...state, ...change }; listeners.forEach((l) => l()); }
export const useAccount = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state);

const SOON = 4000, RETRY = 60_000, DAY = 86_400_000;
const statusOf = (e: unknown) => (e instanceof ServerError ? e.status : -1);

// ------------------------------------------------------------------ saving and loading
let running: Promise<void> | null = null, again = false, timer = 0, checked = 0;
/** Other devices may have saved something. */ let look = true;
/** News came in the middle of a practice: they wait until it is over. */ let postponed = false;
let shown = false;
/** Pages that show what is in the database and hold nothing of a practice. */
const quiet = () => !shown || /^#?\/?(journey|speak|words|grammar|profile|settings|account|hall-of-fame)?$/.test(location.hash.replace(/\?.*/, ''));

function soon(ms: number): void { if (!timer && state.account) timer = window.setTimeout(() => { timer = 0; void sync(false); }, ms); }
/** Saves what is new here. `other`: also asks what is new in the account. */
export function sync(other = true): Promise<void> {
  if (!state.account || state.status === 'expired') return Promise.resolve();
  clearTimeout(timer); timer = 0;
  look ||= other;
  if (running) { again = true; return running; }
  return (running = work().finally(() => { running = null; if (again) { again = false; void sync(false); } }));
}
async function work(): Promise<void> {
  if (postponed && !quiet()) return;
  set({ status: 'saving' });
  try {
    if (Date.now() - checked > DAY) { // also keeps the learner signed in
      if ((await request<{ user: Account }>('auth/me')).user.id !== state.account!.id) throw new ServerError(401);
      checked = Date.now();
    }
    for (;;) {
      if (look) {
        const news = await load(await backend.sync.revision());
        postponed = news.changes.length > 0 && !quiet();
        if (postponed) { set({ status: 'waiting' }); return; }
        if (news.revision !== await backend.sync.revision() && await backend.sync.apply(news.changes, news.revision) > 0) set({ news: state.news + 1 });
        look = false;
      }
      const { changes, more } = await backend.sync.changes();
      if (!changes.length) break;
      try {
        const { revision } = await request<{ revision: number }>('progress', { base: await backend.sync.revision(), changes });
        await backend.sync.saved(changes, revision);
      } catch (e) {
        if (statusOf(e) !== 409) throw e;
        look = true; continue; // another device was faster
      }
      if (!more) break;
    }
    set({ status: 'saved', savedAt: Date.now() });
  } catch (e) {
    if (statusOf(e) === 401) { set({ status: 'expired' }); return; }
    if (statusOf(e) !== 0) console.error('Not saved', e);
    set({ status: 'waiting' });
    look = true; soon(RETRY);
  }
}
interface Saved { changes: Change[]; revision: number }
async function load(after: number): Promise<Saved> {
  const all: Change[] = [];
  for (let from = after; ;) {
    const part = await request<Saved & { more: boolean }>(`progress?after=${from}`);
    if (part.revision < from) { // the server started anew, or an older copy of its database is back: this device brings what it has
      await backend.sync.begin(state.account!, false);
      return load(0);
    }
    all.push(...part.changes); from = part.revision;
    if (!part.more) return { changes: all, revision: from };
  }
}

/** Before the first page. Waits a moment for the progress of other devices. The PC version is offline: it has no account. */
export async function startAccount(): Promise<void> {
  if (platform.kind === 'desktop') return;
  set({ account: await backend.sync.account() });
  backend.onChange(() => soon(SOON));
  addEventListener('online', () => void sync());
  document.addEventListener('visibilitychange', () => void sync(!document.hidden));
  if (state.account) await Promise.race([sync(), new Promise((r) => { setTimeout(r, navigator.onLine ? 2500 : 0); })]);
  else void lookForServer();
  shown = true;
}
export function pageChanged(): void { if (postponed && quiet()) void sync(); }

// ------------------------------------------------------------------ in and out
interface User { id: string; name: string; email: string }
export interface NewUser { name: string; username: string; email: string; phoneNumber: string; password: string }
/** There is progress in the account and on the device. The learner decides, see `keepAccount` and `keepDevice`. */
export interface Both extends Saved { account: Account }

export const signIn = async (usernameOrEmail: string, password: string) => connect((await request<{ user: User }>('auth/login', { usernameOrEmail, password })).user);
export const signUp = async (user: NewUser) => connect((await request<{ user: User }>('auth/register', user)).user);
export class OtherAccount extends Error {}

async function connect({ id, name, email }: User): Promise<Both | null> {
  const account: Account = { id, name, email };
  if (state.account) { // it was only signed out by the server
    if (state.account.id !== id) { await leave(); throw new OtherAccount(); }
    checked = Date.now(); set({ status: 'waiting' }); await sync();
    return null;
  }
  const saved = await load(0), both: Both = { account, ...saved };
  if (!saved.changes.some((c) => c.data)) { await use(account, false); return null; }
  if (await backend.sync.hasProgress()) return both;
  await keepAccount(both);
  return null;
}
async function use(account: Account, replace: boolean): Promise<void> {
  await backend.sync.begin(account, replace);
  if (!(await backend.misc.getPreferences()).username) await backend.misc.updatePreferences({ username: account.name.slice(0, 40) });
  updateSettings({ introSeen: true });
  checked = Date.now(); look = true;
  set({ account, status: 'waiting' });
  await sync();
}
/** The progress of this device takes the place of the account's. */
export const keepDevice = ({ account }: Both) => use(account, true);
/** The progress of the account takes the place of the one on this device. */
export async function keepAccount({ account, changes, revision }: Both): Promise<void> {
  await backend.startOver(contentUrl(DATABASE));
  await backend.sync.begin(account, false);
  await backend.sync.apply(changes, revision);
  await deleteRecordings(); // they belong to what is gone
  updateSettings({ introSeen: true });
  restart();
}
async function leave(): Promise<void> { try { await request('auth/logout', {}); } catch { /* the session ends by itself */ } }
export const cancel = leave;

/** Is there something that the account does not have yet? */
export async function unsaved(): Promise<boolean> { await running; await sync(false); return (await backend.sync.changes(1)).changes.length > 0; }
/** The progress stays in the account, and the next learner starts from the beginning. */
export async function signOut(): Promise<void> {
  await running;
  await backend.startOver(contentUrl(DATABASE));
  set({ account: null });
  await leave();
  await deleteRecordings();
  updateSettings({ introSeen: false });
  restart();
}
function restart(): void { location.replace('#/'); location.reload(); }
