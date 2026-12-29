// A Db for tests: a private in-memory copy of the shipped database, opened with node:sqlite.
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const pack = process.env.LOLA_CONTENT_DIR ?? fileURLToPath(new URL('../content-dist', import.meta.url));
const shipped = `${pack}/database/backend_no_tran.db`;

export function openCopy() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = OFF'); // tables are copied in any order
  db.exec(`ATTACH '${`file:${shipped.replaceAll('\\', '/')}?mode=ro`.replaceAll("'", "''")}' AS src`);
  const objects = db.prepare("SELECT type, name, sql FROM src.sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'").all();
  for (const o of objects.filter((x) => x.type === 'table')) {
    db.exec(o.sql);
    db.exec(`INSERT INTO main.\`${o.name}\` SELECT * FROM src.\`${o.name}\``);
  }
  for (const o of objects.filter((x) => x.type !== 'table')) db.exec(o.sql);
  db.exec('DETACH src; PRAGMA foreign_keys = ON');
  const cache = new Map();
  const prepare = (sql) => {
    if (!cache.has(sql)) cache.set(sql, db.prepare(sql));
    return cache.get(sql);
  };
  return {
    all: (sql, b = {}) => prepare(sql).all(b),
    run: (sql, b = {}) => Number(prepare(sql).run(b).changes),
    exec: (sql) => db.exec(sql),
  };
}
