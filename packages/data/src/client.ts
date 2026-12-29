import type { LocalBackend } from './backend/index.ts';

type Methods<T> = { [K in keyof T as T[K] extends (...a: never[]) => unknown ? K : never]:
  T[K] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never };
type Remote = { [G in keyof LocalBackend]: Methods<LocalBackend[G]> };

export interface BackendClient extends Remote {
  open(databaseUrl: string): Promise<{ created: boolean }>;
  exportDb(): Promise<Uint8Array>;
  importDb(bytes: Uint8Array): Promise<void>;
  /** Puts the shipped database in the place of the learner's: nothing learned yet, and no account. */
  startOver(databaseUrl: string): Promise<void>;
  /** Called after a method that changed something in the database. */
  onChange(listener: () => void): void;
}

/** Starts the DB worker and returns LocalBackend with every method turned into a remote call. */
export function createBackend(): BackendClient {
  const worker = new Worker(new URL('./db.worker.ts', import.meta.url), { type: 'module', name: 'lola-db' });
  const waiting = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();
  let next = 1, changed = () => {};
  worker.onmessage = (e: MessageEvent<{ id: number; value?: unknown; error?: string; changed?: boolean }>) => {
    if (e.data.changed) changed();
    const w = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if (e.data.error !== undefined) w?.reject(new Error(e.data.error)); else w?.resolve(e.data.value as never);
  };
  worker.onerror = (e) => { for (const w of waiting.values()) w.reject(new Error(e.message || 'The database worker stopped')); waiting.clear(); };
  const call = (path: string, args: unknown[]) => new Promise<never>((resolve, reject) => {
    const id = next++;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, path, args });
  });
  const group = (name: string) => new Proxy({}, { get: (_t, method) => (...args: unknown[]) => call(`${name}.${String(method)}`, args) });
  const groups = Object.fromEntries(['speak', 'journey', 'words', 'grammar', 'misc', 'state', 'progress', 'sync'].map((g) => [g, group(g)]));
  return {
    ...(groups as unknown as Remote),
    open: (url) => call('control.open', [url]),
    exportDb: () => call('control.exportDb', []),
    importDb: (bytes) => call('control.importDb', [bytes]),
    startOver: (url) => call('control.startOver', [url]),
    onChange: (listener) => { changed = listener; },
  };
}
