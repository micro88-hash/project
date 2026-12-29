import type { Db } from './room.ts';

/** The Room schema version this code was generated for (BackendDatabase.version). */
export const SCHEMA_VERSION = 21;

/**
 * Schema changes after version 21, the first version with a web build. When BackendDatabase gets a new Migration, add
 * the same SQL here under its start version. A content update must migrate the database, never replace it, because
 * the learner's progress lives in the same file.
 */
const MIGRATIONS: Record<number, string> = {};

export class SchemaError extends Error {}

export function runMigrations(db: Db): void {
  let version = Number(Object.values(db.all('PRAGMA user_version')[0] ?? { v: 0 })[0]);
  if (version > SCHEMA_VERSION) throw new SchemaError(`This database comes from a newer app version (schema ${version}).`);
  if (version < SCHEMA_VERSION && !MIGRATIONS[version]) {
    throw new SchemaError(`This database has schema ${version}. Open it once with the current Android app, which upgrades it to ${SCHEMA_VERSION}, and save it again.`);
  }
  while (version < SCHEMA_VERSION) {
    db.exec(`BEGIN IMMEDIATE; ${MIGRATIONS[version]}; PRAGMA user_version = ${version + 1}; COMMIT;`);
    version++;
  }
}
