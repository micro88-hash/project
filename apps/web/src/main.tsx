import { platform } from '@lolaspeak/platform';
import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Boot } from './boot.tsx';
import './theme.css';

const LandingPage = lazy(async () => ({ default: (await import('./screens/landing.tsx')).LandingPage }));
const STARTED = 'lola.started';
/** The web site shows its front page until the app was started in this browser. A link into the app, the installed web app and the PC version go straight in. */
const firstVisit = () => platform.kind === 'web' && !wasStarted() && location.hash.length < 3 && !matchMedia('(display-mode: standalone)').matches;
/** Browsers that block site data throw here. Then the front page is shown every time, and the app's start says what is wrong. */
function wasStarted(): boolean { try { return localStorage.getItem(STARTED) !== null; } catch { return false; } }
function setStarted() { try { localStorage.setItem(STARTED, '1'); } catch { /* see wasStarted */ } }

function Site() {
  const [landing, setLanding] = useState(firstVisit);
  useEffect(() => { // not before the app is wanted: the worker downloads the whole app
    if (landing || platform.kind !== 'web' || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch((e: unknown) => console.error('No offline start', e));
  }, [landing]);
  if (!landing) return <Boot />;
  const start = (page = '') => { location.hash = page; setStarted(); setLanding(false); scrollTo(0, 0); };
  return <Suspense><LandingPage onStart={() => start()} onSignIn={() => start('#/account')} /></Suspense>;
}

createRoot(document.getElementById('root')!).render(<Site />);
