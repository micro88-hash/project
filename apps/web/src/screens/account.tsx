/** The learner's account: sign in, create one, or see what is saved. The old web version had the same accounts. */
import { useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { cancel, keepAccount, keepDevice, OtherAccount, signIn, signOut, signUp, sync, unsaved, useAccount, type AccountState, type Both } from '../account.ts';
import { backend } from '../backend.ts';
import { language, t, type TextKey } from '../i18n.ts';
import { lookForServer, ServerError, useServer } from '../server.ts';
import { Confirm, Icon, Page, Sheet, toast } from '../ui.tsx';
import { saveBackup } from './awards.tsx';

function statusText({ status, savedAt }: AccountState): string {
  if (status === 'saved') return t('web.account.saved', new Date(savedAt!).toLocaleTimeString(language(), { hour: 'numeric', minute: '2-digit' }));
  return t(status === 'saving' ? 'web.account.saving' : status === 'expired' ? 'web.account.expired' : 'web.account.waiting');
}
/** On the profile: "Save Progress", or the account that saves it. A site without a server saves a file. */
export function SaveProgress() {
  const navigate = useNavigate(), server = useServer(), now = useAccount();
  if (!now.account) return <button className="btn block" onClick={() => { if (server === 'none') void saveBackup(); else navigate('/account'); }}>{t('screen.profile.auth.header')}</button>;
  return <div className="list"><Link className="item" to="/account"><Icon name={now.status === 'saved' ? 'ic_green_tick_in_circle_24' : now.status === 'expired' ? 'ic_red_cross_in_circle_24_2' : 'ic_update_24'} /><span className="grow" style={{ minWidth: 0, overflowWrap: 'break-word' }}>{now.account.email}<br /><small className="muted">{statusText(now)}</small></span><Icon name="ic_chevron_right" /></Link></div>;
}
/** The line in the settings: the account, or "Sign in". Null on a site without a server. */
export function useAccountLine(): string | null {
  const server = useServer(), { account } = useAccount();
  return account ? account.email : server === 'none' ? null : t('common.sign.in');
}

export function AccountPage() {
  const now = useAccount();
  return <Page back title={t('web.account.title')}>{now.account && now.status !== 'expired' ? <Mine now={now} /> : <SignIn now={now} />}</Page>;
}

function Field({ label, hint, ...input }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return <label className="col" style={{ gap: 6 }}><b className="small">{label}</b><input className="input" required {...input} />{hint && <span className="muted small">{hint}</span>}</label>;
}
const ERRORS: Record<number, TextKey> = { 0: 'web.account.down', 400: 'web.account.check', 401: 'web.account.wrong', 409: 'web.account.taken' };
function SignIn({ now }: { now: AccountState }) {
  const navigate = useNavigate(), server = useServer(), form = useRef<HTMLFormElement>(null);
  const [create, setCreate] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [both, setBoth] = useState<Both | null>(null), [out, setOut] = useState(false);
  const expired = now.status === 'expired' && now.account;
  const run = async (job: () => Promise<Both | null | void>) => {
    setBusy(true); setError(null);
    try {
      const choice = await job();
      if (choice) { setBoth(choice); return; }
      toast(t('web.account.done'));
      navigate((await backend.misc.getPreferences()).onboardingFinishedAt === null ? '/' : '/profile', { replace: true }); // a new learner goes on with the first questions
    } catch (e) {
      const known = e instanceof OtherAccount ? 'web.account.other' : e instanceof ServerError ? ERRORS[e.status] : undefined;
      if (!known) console.error(e);
      setError(t(known ?? 'web.speech.failed'));
    } finally { setBusy(false); }
  };
  const send = () => {
    const f = Object.fromEntries(new FormData(form.current!)) as Record<string, string>;
    void run(() => (create ? signUp({ name: f.name!, username: f.username!, email: f.email!, phoneNumber: f.phoneNumber!, password: f.password! }) : signIn(f.login!, f.password!)));
  };
  const tab = (on: boolean, text: string, press: () => void) => <button type="button" role="tab" aria-selected={on} className={`btn low grow${on ? '' : ' second'}`} onClick={press}>{text}</button>;
  if (server === 'none' || (server === 'down' && !expired && !busy && !error)) return <NoServer none={server === 'none'} />;
  return (
    <div className="col" style={{ gap: 20 }}>
      <p className="muted">{t(expired ? 'web.account.expired' : 'web.account.text')}</p>
      {!expired && <div className="row" role="tablist">{tab(!create, t('common.sign.in'), () => { setCreate(false); setError(null); })}{tab(create, t('web.account.create'), () => { setCreate(true); setError(null); })}</div>}
      <form ref={form} key={String(create)} className="col" style={{ gap: 16 }} onSubmit={(e) => { e.preventDefault(); if (!busy) send(); }}>
        {create ? <>
          <Field label={t('web.account.name')} name="name" autoComplete="name" maxLength={100} pattern=".*\S.*" autoFocus />
          <Field label={t('web.account.username')} name="username" autoComplete="username" autoCapitalize="none" minLength={3} maxLength={30} pattern="[a-zA-Z0-9._\-]+" hint={t('web.account.username.hint')} title={t('web.account.username.hint')} />
          <Field label={t('web.account.email')} name="email" type="email" autoComplete="email" maxLength={254} />
          <Field label={t('web.account.phone')} name="phoneNumber" type="tel" autoComplete="tel" minLength={7} maxLength={24} pattern="[+\(\)0-9.\s\-]+" placeholder="+1 555 010 2030" title={t('web.account.phone')} />
          <Field label={t('web.account.password')} name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} hint={t('web.account.password.hint')} />
        </> : <>
          <Field label={t('web.account.login')} name="login" autoComplete="username" autoCapitalize="none" maxLength={254} defaultValue={expired ? expired.email : ''} autoFocus={!expired} />
          <Field label={t('web.account.password')} name="password" type="password" autoComplete="current-password" maxLength={128} autoFocus={!!expired} />
        </>}
        {error && <p className="bad" role="alert">{error}</p>}
        <button className="btn block" disabled={busy}>{busy ? t('web.start.loading') : t(create ? 'web.account.create' : 'common.sign.in')}</button>
        {expired && <button type="button" className="btn text block" disabled={busy} onClick={() => setOut(true)}>{t('web.account.out')}</button>}
      </form>
      {out && <SignOut risky onClose={() => setOut(false)} />}
      {both && <Choice onClose={() => { setBoth(null); void cancel(); }} onAccount={() => { setBoth(null); void run(() => keepAccount(both)); }} onDevice={() => { setBoth(null); void run(() => keepDevice(both)); }} />}
    </div>);
}
function Choice({ onAccount, onDevice, onClose }: { onAccount: () => void; onDevice: () => void; onClose: () => void }) {
  return (
    <Sheet title={t('web.account.both.title')} onClose={onClose}><p className="muted">{t('web.account.both.text')}</p>
      <button className="btn block" onClick={onAccount}>{t('web.account.both.account')}</button><button className="btn second block" onClick={onDevice}>{t('web.account.both.device')}</button>
      <button className="btn text block" onClick={onClose}>{t('common.cancel')}</button></Sheet>);
}
const Message = ({ icon, text, children }: { icon: string; text: string; children: ReactNode }) => <div className="col center" style={{ gap: 18, paddingTop: 32 }}><Icon name={icon} size={56} style={{ margin: '0 auto' }} /><p className="muted">{text}</p>{children}</div>;
function NoServer({ none }: { none: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <Message icon="ic_warning_grey_24" text={t(none ? 'web.account.none' : 'web.account.down')}>
      {!none && <button className="btn block" disabled={busy} onClick={() => { setBusy(true); void lookForServer().finally(() => setBusy(false)); }}>{t('common.try.again')}</button>}
      <button className="btn second block" onClick={() => void saveBackup()}>{t('web.backup.save')}</button></Message>);
}

function Mine({ now }: { now: AccountState }) {
  const [out, setOut] = useState<'safe' | 'risky' | null>(null), [busy, setBusy] = useState(false), good = now.status === 'saved';
  return (
    <div className="col" style={{ gap: 20 }}>
      <div className="card row"><Icon name="ic_profile" size={40} style={{ flex: 'none' }} /><div className="grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}><h2>{now.account!.name}</h2><p className="muted">{now.account!.email}</p></div></div>
      <div className="card row" role="status"><Icon name={good ? 'ic_green_tick_in_circle_24' : 'ic_update_24'} style={{ flex: 'none' }} /><p className="grow">{statusText(now)}</p></div>
      <p className="muted small">{t('web.account.about')}</p>
      <button className="btn block" disabled={now.status === 'saving'} onClick={() => void sync()}>{t('web.account.save')}</button>
      <button className="btn second block" disabled={busy} onClick={() => { setBusy(true); void unsaved().then((x) => setOut(x ? 'risky' : 'safe')).finally(() => setBusy(false)); }}>{t('web.account.out')}</button>
      {out && <SignOut risky={out === 'risky'} onClose={() => setOut(null)} />}
    </div>);
}
function SignOut({ risky, onClose }: { risky: boolean; onClose: () => void }) {
  return <Confirm danger={risky} title={t('web.account.out')} text={t(risky ? 'web.account.out.risky' : 'web.account.out.text')} yes={t('web.account.out')} onClose={onClose} onYes={() => void signOut().catch((e: unknown) => { console.error(e); toast(t('web.speech.failed')); })} />;
}
