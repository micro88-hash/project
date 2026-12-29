/**
 * The server with the accounts and the saved progress (apps/api): only for the web version. The PC version is offline and never asks for one; a site
 * without a server works too. Then everything stays on the device.
 */
import { platform } from '@lolaspeak/platform';
import { useSyncExternalStore } from 'react';

/** `none`: this site has no server. `down`: it does not answer now. */
export type Server = 'unknown' | 'ok' | 'down' | 'none';
export class ServerError extends Error {
  /** The HTTP status, 0 without an answer. */ readonly status: number;
  constructor(status: number) { super(status ? `The server answered with ${status}` : 'The server cannot be reached'); this.status = status; }
}

let server: Server = platform.kind === 'desktop' ? 'none' : 'unknown';
const listeners = new Set<() => void>();
function found(now: Server): void { if (now !== server) { server = now; listeners.forEach((l) => l()); } }
export const useServer = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => server);

/** Always the address of the page itself: the web server passes it on. */
export async function request<T>(path: string, body?: object): Promise<T> {
  let r: Response, answer: unknown;
  try {
    r = await fetch(`/api/v1/${path}`, {
      method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(20_000),
      ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    answer = r.headers.get('Content-Type')?.includes('json') ? await r.json() : undefined;
  } catch { found('down'); throw new ServerError(0); }
  if (answer === undefined) { found(r.status >= 500 ? 'down' : 'none'); throw new ServerError(0); } // the page of a web server, not our server
  found('ok');
  if (!r.ok) throw new ServerError(r.status);
  return answer as T;
}
export async function lookForServer(): Promise<void> {
  if (platform.kind === 'desktop') return;
  try { if ((await request<{ mongodb: string }>('health')).mongodb !== 'connected') found('down'); } catch { /* `server` tells it */ }
}
