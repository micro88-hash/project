/// <reference lib="webworker" />
/** Owns the database: SQLite in WebAssembly on the origin private file system. Answers the calls of client.ts. */
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { LocalBackend } from './backend/index.ts';
import { runMigrations, SchemaError } from './migrations.ts';
import type { Binds, Db, Row } from './room.ts';

declare const self: DedicatedWorkerGlobalScope;

const FILE = '/backend.db', ACCOUNT_FILE = '/account.db';
type Sqlite3 = Awaited<ReturnType<typeof sqlite3InitModule>>;
type Pool = Awaited<ReturnType<Sqlite3['installOpfsSAHPoolVfs']>>;
type Database = InstanceType<Pool['OpfsSAHPoolDb']>;

let sqlite3: Sqlite3;
let pool: Pool;
let raw: Database | null = null;
let account: Db | null = null;
let written = 0;
let backend: LocalBackend | null = null;

const bindNames = (b: Binds) => Object.fromEntries(Object.entries(b).map(([k, v]) => [`:${k}`, v]));

function wrap(db: Database): Db {
  return {
    all: (sql, binds = {}) => db.exec({ sql, bind: Object.keys(binds).length ? bindNames(binds) : undefined, rowMode: 'object', returnValue: 'resultRows' }) as unknown as Row[],
    run: (sql, binds = {}) => {
      db.exec({ sql, bind: Object.keys(binds).length ? bindNames(binds) : undefined });
      return Number(db.changes());
    },
    exec: (sql) => { db.exec(sql); },
  };
}

function open(): void {
  raw = new pool.OpfsSAHPoolDb(FILE);
  const db = wrap(raw);
  try {
    db.exec('PRAGMA foreign_keys = ON; PRAGMA cache_size = -16000;');
    runMigrations(db);
  } catch (e) { raw.close(); raw = null; throw e; }
  backend = new LocalBackend(db, () => (account ??= wrap(new pool.OpfsSAHPoolDb(ACCOUNT_FILE))));
}
async function shipped(url: string): Promise<Uint8Array> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`The database could not be loaded (HTTP ${r.status})`);
  return new Uint8Array(await r.arrayBuffer());
}

/** Only one tab can hold the pool's files. After a reload the page before this one can hold them a moment longer. */
async function lock(): Promise<boolean> {
  return new Promise((resolve) => {
    navigator.locks.request('lola-db', { signal: AbortSignal.timeout(4000) }, () => {
      resolve(true);
      return new Promise<never>(() => {}); // held until the page closes
    }).catch(() => resolve(false));
  });
}

const control = {
  /** Opens the database; on the first start it is copied from the content pack. */
  async open(databaseUrl: string): Promise<{ created: boolean }> {
    if (raw) return { created: false };
    if (!(await lock())) throw new Error('ALREADY_OPEN');
    // only the pool below is used; the other two OPFS file systems start a worker of their own, which fails after bundling
    (globalThis as { sqlite3ApiConfig?: object }).sqlite3ApiConfig = { disable: { vfs: { opfs: true, 'opfs-vfs': true, 'opfs-wl': true } } };
    sqlite3 = await sqlite3InitModule();
    pool = await sqlite3.installOpfsSAHPoolVfs({ name: 'lola', initialCapacity: 8 });
    await pool.reserveMinimumCapacity(8); // of an earlier version there are 6: the databases and their journals
    const created = !pool.getFileNames().includes(FILE);
    if (created) await pool.importDb(FILE, await shipped(databaseUrl));
    open();
    if (created) backend!.sync.end(); // an account that is left without its progress would delete it on the server
    return { created };
  },
  /** Forgets the account first: what is gone here stays there. */
  async startOver(databaseUrl: string): Promise<void> {
    const bytes = await shipped(databaseUrl);
    backend!.sync.end();
    raw!.close(); raw = null; backend = null;
    await pool.importDb(FILE, bytes);
    open();
  },
  /** The whole database as one file. Android opens it as backend.db. */
  exportDb(): Uint8Array {
    raw!.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    return pool.exportFile(FILE);
  },
  /** Replaces the database with a backup. The backup is checked first; if it is not usable nothing changes. */
  async importDb(bytes: Uint8Array): Promise<void> {
    const magic = new TextDecoder().decode(bytes.subarray(0, 15));
    if (magic !== 'SQLite format 3') throw new SchemaError('This file is not a LolaSpeak backup.');
    const copy = bytes.slice();
    if (copy[18] === 2 || copy[19] === 2) { copy[18] = 1; copy[19] = 1; } // WAL header -> rollback journal (Android backups)
    const test = '/import.db';
    await pool.importDb(test, copy);
    try {
      const db = new pool.OpfsSAHPoolDb(test);
      try {
        const w = wrap(db);
        runMigrations(w);
        if (Object.values(w.all('PRAGMA quick_check(1)')[0]!)[0] !== 'ok') throw new SchemaError('This backup is damaged.');
        w.all('SELECT COUNT(*) FROM journey_unit_item_info'); w.all('SELECT COUNT(*) FROM word_progress_info');
      } finally { db.close(); }
      const migrated = pool.exportFile(test);
      const before = pool.exportFile(FILE);
      raw!.close(); raw = null; backend = null;
      try { await pool.importDb(FILE, migrated); open(); } catch (e) { await pool.importDb(FILE, before); open(); throw e; }
    } finally { pool.unlink(test); }
  },
};

self.onmessage = async (e: MessageEvent<{ id: number; path: string; args: unknown[] }>) => {
  const { id, path, args } = e.data;
  try {
    const [group, method] = path.split('.') as [string, string];
    const target = (group === 'control' ? control : (backend as unknown as Record<string, unknown> | null)?.[group]) as Record<string, (...a: unknown[]) => unknown> | undefined;
    if (!target) throw new Error('The database is not open');
    if (typeof target[method] !== 'function') throw new Error(`Unknown backend method ${path}`);
    const value = await target[method](...args);
    const now = raw ? Number(raw.changes(true)) : 0, changed = now !== written && group !== 'sync' && path !== 'control.startOver';
    written = now;
    self.postMessage({ id, value, changed }, value instanceof Uint8Array ? [value.buffer as ArrayBuffer] : []);
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
