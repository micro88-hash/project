/** The small part of Room that the generated DAOs need: named binds, row mapping, @Embedded/@Relation, inserts. */
import { shapes } from './generated/entities.ts';

export type SqlValue = string | number | null | Uint8Array;
export type Row = Record<string, SqlValue>;
export type Binds = Record<string, SqlValue>;

/** Synchronous SQLite. The app implements it over sqlite-wasm inside the DB worker, tests over node:sqlite. */
export interface Db {
  all(sql: string, binds?: Binds): Row[];
  /** Runs one statement and returns the number of changed rows. */
  run(sql: string, binds?: Binds): number;
  /** Runs several statements without binds. */
  exec(sql: string): void;
}

/** '' = as stored; bool = 0/1; date = text as DateConverter writes it; csv = comma list; json = Gson text. */
export type Kind = '' | 'bool' | 'date' | 'blob' | 'csv' | 'json';
export interface Shape {
  cols: [property: string, column: string, kind: Kind][];
  embedded?: { p: string; shape: string; prefix: string; nullable: boolean }[];
  relations?: { p: string; shape: string; table: string; parent: string; child: string; many: boolean }[];
  table?: string;
  pk?: string[];
  auto?: boolean;
}

function decode(v: SqlValue | undefined, kind: Kind): unknown {
  if (v === undefined) return null;
  switch (kind) {
    case 'bool': return v === null ? null : v !== 0;
    case 'json': return v === null ? null : JSON.parse(String(v));
    // WordsConverters.toStringList: null reads as an empty list, "" as a list with one empty text
    case 'csv': return v === null ? [] : String(v).split(',');
    default: return v;
  }
}

function encode(v: unknown, kind: Kind): SqlValue {
  if (v === null || v === undefined) return null;
  if (kind === 'csv') return (v as string[]).join(',');
  if (kind === 'json') return JSON.stringify(v);
  if (typeof v === 'boolean') return v ? 1 : 0;
  return v as SqlValue;
}

function mapRow(shape: Shape, row: Row, prefix = ''): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [p, c, k] of shape.cols) out[p] = decode(row[prefix + c], k);
  for (const e of shape.embedded ?? []) {
    const inner = shapes[e.shape]!;
    // Room gives null for a nullable @Embedded when all of its columns are null
    const empty = e.nullable && inner.cols.every(([, c]) => (row[prefix + e.prefix + c] ?? null) === null);
    out[e.p] = empty ? null : mapRow(inner, row, prefix + e.prefix);
  }
  return out;
}

export function mapRows<T>(db: Db, shapeName: string, rows: Row[]): T[] {
  const shape = shapes[shapeName]!;
  const out = rows.map((r) => mapRow(shape, r));
  for (const rel of shape.relations ?? []) {
    const keys = [...new Set(rows.map((r) => r[rel.parent]).filter((k) => k !== null && k !== undefined))] as SqlValue[];
    const children = keys.length ? query(db, `SELECT * FROM \`${rel.table}\` WHERE \`${rel.child}\` IN (:keys)`, { keys }) : [];
    const mapped = mapRows<unknown>(db, rel.shape, children);
    const byKey = new Map<SqlValue, unknown[]>();
    children.forEach((c, i) => {
      const k = c[rel.child]!;
      byKey.set(k, [...(byKey.get(k) ?? []), mapped[i]]);
    });
    rows.forEach((r, i) => {
      const found = byKey.get(r[rel.parent]!) ?? [];
      // for a single relation Room keeps the last matching row
      out[i]![rel.p] = rel.many ? found : (found.at(-1) ?? null);
    });
  }
  return out as T[];
}

/** Expands list arguments (`IN (:ids)`) and converts booleans. */
function bind(sql: string, args: Record<string, unknown>): [string, Binds] {
  const binds: Binds = {};
  for (const [name, value] of Object.entries(args)) {
    if (Array.isArray(value)) {
      sql = sql.replace(new RegExp(`:${name}\\b`, 'g'), value.map((_, i) => `:${name}_${i}`).join(', '));
      value.forEach((v, i) => { binds[`${name}_${i}`] = encode(v, ''); });
    } else {
      binds[name] = encode(value, '');
    }
  }
  return [sql, binds];
}

export function query(db: Db, sql: string, args: Record<string, unknown>): Row[] {
  return db.all(...bind(sql, args));
}

/** shape: a name from the generated shapes, 'boolean', or null for the first column as it is. */
export function list<T>(db: Db, shape: string | null, sql: string, args: Record<string, unknown>): T[] {
  const rows = query(db, sql, args);
  if (shape !== null && shape !== 'boolean') return mapRows<T>(db, shape, rows);
  return rows.map((r) => (shape === 'boolean' ? Object.values(r)[0] !== 0 : Object.values(r)[0]) as T);
}

export function one<T>(db: Db, shape: string | null, sql: string, args: Record<string, unknown>): T | null {
  const rows = query(db, sql, args).slice(0, 1);
  if (!rows.length) return null;
  if (shape !== null && shape !== 'boolean') return mapRows<T>(db, shape, rows)[0]!;
  const v = Object.values(rows[0]!)[0]!;
  return (shape === 'boolean' && v !== null ? v !== 0 : v) as T;
}

/** For non-null Kotlin return types: like Room, a scalar without rows is 0 and an entity without rows is an error. */
export function need<T>(db: Db, shape: string | null, sql: string, args: Record<string, unknown>): T {
  const v = one<T>(db, shape, sql, args);
  if (v !== null) return v;
  if (shape === null) return 0 as T;
  if (shape === 'boolean') return false as T;
  throw new Error(`The query returned no row: ${sql.slice(0, 120)}`);
}

export function write(db: Db, sql: string, args: Record<string, unknown>): number {
  return db.run(...bind(sql, args));
}

export type SaveMode = 'REPLACE' | 'IGNORE' | 'ABORT' | 'UPDATE' | 'DELETE';

/** Returns the row id of the last insert, like a Room @Insert that returns Long. */
export function save(db: Db, shapeName: string, mode: SaveMode, entity: object | object[]): number {
  const shape = shapes[shapeName]!;
  for (const e of (Array.isArray(entity) ? entity : [entity]) as Record<string, unknown>[]) {
    const binds: Binds = {};
    const columns: string[] = [];
    const collect = (s: Shape, from: Record<string, unknown>, prefix: string): void => {
      for (const [p, c, k] of s.cols) {
        const column = prefix + c;
        let v = encode(from[p], k);
        if (s === shape && shape.auto && shape.pk!.includes(c) && v === 0) v = null; // autoGenerate: 0 = not set
        binds[column] = v;
        columns.push(column);
      }
      for (const x of s.embedded ?? []) {
        collect(shapes[x.shape]!, (from[x.p] ?? {}) as Record<string, unknown>, prefix + x.prefix);
      }
    };
    collect(shape, e, '');
    const pk = shape.pk!;
    const where = pk.map((c) => `\`${c}\` = :${c}`).join(' AND ');
    if (mode === 'DELETE') {
      db.run(`DELETE FROM \`${shape.table}\` WHERE ${where}`, Object.fromEntries(pk.map((c) => [c, binds[c]!])));
    } else if (mode === 'UPDATE') {
      const set = columns.filter((c) => !pk.includes(c)).map((c) => `\`${c}\` = :${c}`).join(', ');
      db.run(`UPDATE \`${shape.table}\` SET ${set} WHERE ${where}`, binds);
    } else {
      db.run(`INSERT OR ${mode} INTO \`${shape.table}\` (${columns.map((c) => `\`${c}\``).join(', ')}) ` +
        `VALUES (${columns.map((c) => `:${c}`).join(', ')})`, binds);
    }
  }
  return Number(db.all('SELECT last_insert_rowid() AS id')[0]!.id);
}

let depth = 0;
/** Runs fn in one transaction; nested calls join the outer one. */
export function transaction<T>(db: Db, fn: () => T): T {
  if (depth > 0) return fn();
  db.exec('BEGIN IMMEDIATE');
  depth++;
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    depth--;
  }
}
