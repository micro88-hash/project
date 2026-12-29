/** Opens the content pack and the database, then shows the app. */
import { useEffect, useState } from 'react';
import { contentUrl, dropOldContent, loadContentVersion } from '@lolaspeak/platform';
import { connectTutor } from '@lolaspeak/speech';
import { DATABASE, startAccount } from './account.ts';
import { App } from './App.tsx';
import { backend } from './backend.ts';
import { initLanguage, t } from './i18n.ts';
import { startReminder } from './reminder.ts';
import { settings } from './settings.ts';

async function start(first: () => void): Promise<void> {
  if (!('storage' in navigator) || !navigator.storage.getDirectory || !globalThis.WebAssembly || !navigator.locks) throw new Error('UNSUPPORTED');
  await loadContentVersion();
  const slow = setTimeout(first, 1200);
  try { await backend.open(contentUrl(DATABASE)); } finally { clearTimeout(slow); }
  await startAccount();
  connectTutor(backend.misc);
  void navigator.storage.persist?.();
  void dropOldContent();
  startReminder();
}

export function Boot() {
  const [state, setState] = useState<{ step: 'loading' | 'first' | 'ready' | 'failed'; error?: string }>({ step: 'loading' });
  useEffect(() => {
    let alive = true;
    initLanguage()
      .then(() => start(() => alive && setState({ step: 'first' })))
      .then(() => alive && setState({ step: 'ready' }))
      .catch((e: unknown) => { console.error(e); if (alive) setState({ step: 'failed', error: e instanceof Error ? e.message : String(e) }); });
    return () => { alive = false; };
  }, []);
  if (state.step === 'ready') return <App />;
  if (state.step === 'failed') {
    const known = state.error === 'ALREADY_OPEN' ? t('web.start.other_tab') : state.error === 'UNSUPPORTED' ? t('web.start.unsupported') : null;
    return (
      <div className="splash"><h1>{t('web.start.failed')}</h1><p>{known ?? state.error}</p>
        <button className="btn" onClick={() => location.reload()}>{t('common.try.again')}</button></div>
    );
  }
  return <Splash first={state.step === 'first'} />;
}

/** The jokes of MainInteractor for those who wait. */
const MESSAGES = ['Personalizing content...', 'Preparing interactive videos...', 'Preparing your pronunciation pack...', 'Adding music...', 'Preparing awards...', 'Getting video tips for you...', 'Finishing touches (hopefully)!', 'You are a few seconds early!', 'Still faster than a Windows update...', 'Want a joke while you wait?', 'Here is a joke for you:', 'Why are spiders so smart?', 'They can find everything on the web!'];
function Splash({ first }: { first: boolean }) {
  const [n, setN] = useState(-1);
  useEffect(() => { const timer = setTimeout(() => setN(n + 1), n < 0 ? 500 : 3000); return () => clearTimeout(timer); }, [n]);
  return <div className="splash"><img src="/icon-192.png" alt="" width={96} height={96} /><h1>{settings().introSeen ? 'Welcome back!' : 'Welcome!'}</h1><div className="spinner" /><p key={n} className="appear" lang={first ? undefined : 'en'}>{first ? t('web.start.first') : MESSAGES[n]}</p></div>;
}
