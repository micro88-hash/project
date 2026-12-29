/**
 * The learner's progress in an account: which rows of this device the server does not have yet, and the rows that other devices saved.
 * The server (apps/api, modules/progress) keeps every row as one document in MongoDB. This part never talks to it, see apps/web/src/account.ts.
 */
import type { Db, Row, SqlValue } from '../room.ts';

export interface Account { id: string; name: string; email: string }
/** One row of the learner. `data` is null when the row was deleted. */
export interface Change { kind: string; key: string; data: Row | null }

interface Table {
  key: string[];
  /** Only these rows belong to the learner. */ where?: string;
  /** Not sent: a number that means nothing on another device. */ skip?: string[];
  /** The table belongs to the lessons, and only these columns to the learner. */ cols?: string[];
  /** A row of the lessons that the learner has not touched yet. */ untouched?: (r: Row) => boolean;
  /** Both devices changed the row: what comes out. Without it the row of this device stays. */ merge?: (here: Row, there: Row) => Row;
}
/** The higher number of both, column by column. */
const most = (...names: string[]) => (here: Row, there: Row): Row =>
  ({ ...here, ...Object.fromEntries(names.map((n) => [n, Number(there[n] ?? 0) > Number(here[n] ?? 0) ? there[n]! : here[n]!])) });
const TABLES: Record<string, Table> = {
  user_preferences: { key: ['id'] },
  // the other keys came with the lessons; issue reports stay on the device
  app_state_info: { key: ['key'], where: "`key` NOT IN ('health_check', 'personal_offers', 'promo_list', 'supported_languages', 'second_language', 'web:reports')" },
  achievement_progress_info: { key: ['type'], merge: most('progress', 'notifiedLevel') },
  activity_time_info: { key: ['date'], merge: most('seconds', 'updatedAt') },
  word_progress_info: { key: ['wordId'] },
  words_favorite_info: { key: ['wordId'] },
  words_selected_word_info: { key: ['wordId'] },
  words_offline_response_info: { key: ['cacheKey'] },
  words_user_pack_info_info: { key: ['id'] },
  words_pack_item_map: { key: ['packId', 'wordId'], where: 'packId IN (SELECT id FROM words_user_pack_info_info)', skip: ['id'] },
  grammar_history: { key: ['id'] },
  grammar_phrase_progress: { key: ['id'] },
  grammar_theory_progress: { key: ['theoryId'] },
  grammar_topic_progress: { key: ['exerciseItem'] },
  language_test_result: { key: ['id'] },
  level_check_result: { key: ['id'] },
  pronunciation_progress: { key: ['id'] },
  episode_info_progress_info: { key: ['id'] },
  segment_progress_info: { key: ['id'] },
  chat_phrase_progress: { key: ['id'] },
  free_speaking_item_chat_map: { key: ['chatId'] },
  free_speaking_chat_message: { key: ['id'] },
  free_speaking_item_progress: { key: ['itemId'] },
  journey_unit_item_info: { key: ['itemId', 'type'], cols: ['state', 'started'], untouched: (r) => r.state === 'FUTURE' && !r.started,
    merge: (here, there) => ({ ...most('started')(here, there), state: there.state === 'COMPLETED' ? there.state : here.state! }) },
  journey_unit_info_info: { key: ['id'], cols: ['completed'], untouched: (r) => !r.completed, merge: most('completed') },
  journey_sections_item_info_progress: { key: ['id'], cols: ['total', 'completed', 'isCompleted'], untouched: (r) => !r.completed && !r.isCompleted, merge: most('completed', 'isCompleted') },
  chat_phrase_info: { key: ['id', 'chatDifficulty'], cols: ['progressId'], untouched: (r) => r.progressId === null },
  tip_data_info_info: { key: ['id'], cols: ['completed'], untouched: (r) => !r.completed, merge: most('completed') },
  episode_data_info_info: { key: ['id'], cols: ['lastOscarQuality', 'courseEpisodesOscarFinishedCount'], untouched: (r) => r.lastOscarQuality === null && !r.courseEpisodesOscarFinishedCount,
    merge: most('courseEpisodesOscarFinishedCount') },
};
export const SYNC_TABLES = Object.keys(TABLES);
/** Settings, and what the app writes by itself: nothing that a learner would miss. */
const BESIDES = new Set(['user_preferences', 'app_state_info', 'achievement_progress_info', 'activity_time_info', 'words_selected_word_info', 'words_offline_response_info']);

/** Rows that every device numbers by itself, and where these numbers are used. Two devices can give the same number to different rows. */
const NUMBERED: Record<string, { used: [table: string, column: string][]; /** One row for each of these. */ one?: string[] }> = {
  grammar_history: { used: [] }, grammar_phrase_progress: { used: [] }, language_test_result: { used: [] }, level_check_result: { used: [] },
  free_speaking_chat_message: { used: [] }, pronunciation_progress: { used: [], one: ['phraseId'] }, episode_info_progress_info: { used: [], one: ['episodeId'] },
  segment_progress_info: { used: [], one: ['episodeInfoProgressId', 'segmentId'] }, // the first one is the number of the episode, as on Android
  chat_phrase_progress: { used: [['chat_phrase_info', 'progressId']] },
  free_speaking_item_chat_map: { used: [['free_speaking_chat_message', 'chatId']], one: ['itemId'] },
  words_user_pack_info_info: { used: [['words_pack_item_map', 'packId']] },
};
const TUTOR_STATE = 'tutor_chat:'; // speak.ts

/** cyrb53: tells two versions of a row apart. */
function hash(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const list = (names: string[]) => names.map((n) => `\`${n}\``).join(', ');
const GONE = '';

export class SyncRepository {
  private readonly db: Db;
  private readonly openState: () => Db;
  private stateDb: Db | null = null;
  private readonly columns = new Map<string, string[]>();
  private readonly numeric = new Map<string, Set<string>>();
  /** `state`: a small database beside the learner's, so that a backup holds nothing of the account. */
  constructor(db: Db, openState: () => Db) { this.db = db; this.openState = openState; }

  private get state(): Db {
    if (this.stateDb) return this.stateDb;
    const s = this.openState();
    s.exec('CREATE TABLE IF NOT EXISTS info (name TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS known (kind TEXT NOT NULL, `key` TEXT NOT NULL, hash TEXT NOT NULL, PRIMARY KEY (kind, `key`)) WITHOUT ROWID;');
    return (this.stateDb = s);
  }
  private info(name: string): string | null { return (this.state.all('SELECT value FROM info WHERE name = :name', { name })[0]?.value ?? null) as string | null; }
  private setInfo(name: string, value: string): void { this.state.run('INSERT OR REPLACE INTO info (name, value) VALUES (:name, :value)', { name, value }); }
  /** What the server has of each row, as far as this device knows. */
  private known(kind: string): Map<string, string> { return new Map(this.state.all('SELECT `key` AS k, hash FROM known WHERE kind = :kind', { kind }).map((r) => [r.k as string, r.hash as string])); }
  private setKnown(kind: string, key: string, h: string): void {
    if (h === GONE) this.state.run('DELETE FROM known WHERE kind = :kind AND `key` = :key', { kind, key });
    else this.state.run('INSERT OR REPLACE INTO known (kind, `key`, hash) VALUES (:kind, :key, :h)', { kind, key, h });
  }
  private together(db: Db, job: () => void): void { db.exec('BEGIN IMMEDIATE'); try { job(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } }

  private numbers(kind: string): Set<string> {
    let n = this.numeric.get(kind);
    if (!n) this.numeric.set(kind, n = new Set(this.db.all(`PRAGMA table_info(\`${kind}\`)`).filter((r) => r.type === 'INTEGER').map((r) => r.name as string)));
    return n;
  }
  /** The columns that are sent, always in the same order. */
  private cols(kind: string): string[] {
    let c = this.columns.get(kind);
    if (!c) {
      const t = TABLES[kind]!;
      c = t.cols ? [...t.key, ...t.cols] : this.db.all(`PRAGMA table_info(\`${kind}\`)`).map((r) => r.name as string).filter((n) => !t.skip?.includes(n));
      this.columns.set(kind, c);
    }
    return c;
  }
  private keyOf(kind: string, r: Row): string { return TABLES[kind]!.key.map((k) => String(r[k])).join(':'); }
  private rows(kind: string): Row[] { const t = TABLES[kind]!; return this.db.all(`SELECT ${list(this.cols(kind))} FROM \`${kind}\`${t.where ? ` WHERE ${t.where}` : ''}`); }
  private text(kind: string, r: Row): string { return JSON.stringify(this.cols(kind).map((c) => r[c] ?? null)); }

  // ------------------------------------------------------------------ the account
  /** The account that this device saves to. */
  account(): Account | null { const v = this.info('account'); return v ? JSON.parse(v) as Account : null; }
  /** `replace`: the progress of this device takes the place of the account's. */
  begin(account: Account, replace: boolean): void {
    this.end();
    this.setInfo('account', JSON.stringify(account));
    if (replace) this.setInfo('replace', '1');
  }
  /** Signed out. The progress stays on the device. */
  end(): void { this.state.exec('DELETE FROM info; DELETE FROM known;'); }
  /** The server counts every saving; this device has seen all up to here. */
  revision(): number { return Number(this.info('revision') ?? 0); }
  /** Did somebody learn or make something on this device already? */
  hasProgress(): boolean {
    return this.db.all('SELECT id FROM user_preferences WHERE onboarding_finished_at IS NOT NULL').length > 0
      || SYNC_TABLES.some((kind) => !BESIDES.has(kind) && this.rows(kind).some((r) => !TABLES[kind]!.untouched?.(r)));
  }

  // ------------------------------------------------------------------ from the device to the server
  /** The next rows that the server does not have. */
  changes(rows = 400, letters = 1_500_000): { changes: Change[]; more: boolean } {
    const out: Change[] = [];
    let size = 0;
    const full = () => out.length >= rows || size >= letters;
    for (const kind of SYNC_TABLES) {
      const { untouched } = TABLES[kind]!, known = this.known(kind);
      for (const r of this.rows(kind)) {
        const key = this.keyOf(kind, r), before = known.get(key);
        known.delete(key);
        if (before === undefined && untouched?.(r)) continue;
        const text = this.text(kind, r);
        if (hash(text) === before) continue;
        if (full()) return { changes: out, more: true };
        out.push({ kind, key, data: r }); size += text.length;
      }
      for (const key of known.keys()) { // rows that are not here any more
        if (full()) return { changes: out, more: true };
        out.push({ kind, key, data: null });
      }
    }
    return { changes: out, more: false };
  }
  /** The server has these rows now. */
  saved(changes: Change[], revision: number): void {
    this.together(this.state, () => {
      for (const c of changes) this.setKnown(c.kind, c.key, c.data ? hash(this.text(c.kind, c.data)) : GONE);
      this.setInfo('revision', String(revision));
    });
  }

  // ------------------------------------------------------------------ from the server to the device
  private knownHash(kind: string, key: string): string { return (this.state.all('SELECT hash FROM known WHERE kind = :kind AND `key` = :key', { kind, key })[0]?.hash ?? GONE) as string; }
  private find(kind: string, key: string): { where: string; at: Row; row: Row | undefined } {
    const names = TABLES[kind]!.key, values = key.split(':'), last = values.splice(names.length - 1).join(':'); // only the last part of a key can hold a colon
    const at = Object.fromEntries(names.map((k, i): [string, SqlValue] => { const v = values[i] ?? last; return [`k_${k}`, this.numbers(kind).has(k) ? Number(v) : v]; }));
    const where = names.map((k) => `\`${k}\` = :k_${k}`).join(' AND ');
    return { where, at, row: this.db.all(`SELECT ${list(this.cols(kind))} FROM \`${kind}\` WHERE ${where}`, at)[0] };
  }
  /** Null: deleted. */
  private write(kind: string, { where, at }: { where: string; at: Row }, row: Row | null): void {
    const own = TABLES[kind]!.cols, cols = this.cols(kind);
    if (own) {
      if (row) this.db.run(`UPDATE \`${kind}\` SET ${own.map((c) => `\`${c}\` = :${c}`).join(', ')} WHERE ${where}`, { ...Object.fromEntries(own.map((c): [string, SqlValue] => [c, row[c]!])), ...at });
      return;
    }
    this.db.run(`DELETE FROM \`${kind}\` WHERE ${where}`, at);
    if (row) this.db.run(`INSERT OR REPLACE INTO \`${kind}\` (${list(cols)}) VALUES (${cols.map((c) => `:${c}`).join(', ')})`, row);
  }
  /** New rows of this device whose number another device used too get the next free one. */
  private renumber(changes: Change[]): void {
    for (const [kind, { used }] of Object.entries(NUMBERED)) {
      const incoming = changes.filter((c) => c.kind === kind && c.data), id = TABLES[kind]!.key[0]!;
      let free = 0;
      for (const { key, data } of incoming) {
        const { row } = this.find(kind, key);
        if (!row || this.knownHash(kind, key) !== GONE || this.text(kind, row) === this.text(kind, data!)) continue;
        free ||= Math.max(Number(this.db.all(`SELECT MAX(\`${id}\`) AS n FROM \`${kind}\``)[0]!.n), ...incoming.map((c) => Number(c.key)));
        const change = { free: ++free, old: row[id]! };
        this.db.run(`UPDATE \`${kind}\` SET \`${id}\` = :free WHERE \`${id}\` = :old`, change);
        for (const [table, column] of used) this.db.run(`UPDATE \`${table}\` SET \`${column}\` = :free WHERE \`${column}\` = :old`, change);
        if (kind === 'free_speaking_item_chat_map') this.db.run('UPDATE OR REPLACE app_state_info SET `key` = :free WHERE `key` = :old', { free: `${TUTOR_STATE}${free}`, old: `${TUTOR_STATE}${change.old}` });
      }
    }
  }
  /** The same phrase, episode or topic was practiced here since: the result of this device is the newer one. */
  private practicedHere(kind: string, key: string, row: Row): boolean {
    const one = NUMBERED[kind]?.one, id = TABLES[kind]!.key[0]!;
    return !!one && this.db.all(`SELECT \`${id}\` AS id FROM \`${kind}\` WHERE ${one.map((c) => `\`${c}\` = :${c}`).join(' AND ')}`, Object.fromEntries(one.map((c): [string, SqlValue] => [c, row[c]!])))
      .some((x) => String(x.id) !== key && this.knownHash(kind, String(x.id)) === GONE);
  }
  /**
   * Takes over everything that other devices saved, all of it at once. A row that also changed here stays, or both become one;
   * the result goes to the server next. Returns the number of rows that are new here.
   */
  apply(changes: Change[], revision: number): number {
    const replace = this.info('replace') !== null;
    // the last one of each row; tables that are not known here are from a newer version of the app
    const all = [...new Map(changes.filter((c) => Object.hasOwn(TABLES, c.kind)).map((c) => [`${c.kind} ${c.key}`, c])).values()];
    const seen: [string, string, string][] = [];
    let written = 0;
    this.db.exec('PRAGMA foreign_keys = OFF'); // the rows come in the order in which they were saved
    try {
      this.together(this.db, () => {
        if (!replace) this.renumber(all);
        for (const { kind, key, data } of all) {
          const { untouched, merge } = TABLES[kind]!, place = this.find(kind, key), now = place.row;
          const row = data && Object.fromEntries(this.cols(kind).map((c) => [c, data[c] ?? null]));
          const there = row ? hash(this.text(kind, row)) : GONE, known = this.knownHash(kind, key);
          const here = !now || (known === GONE && untouched?.(now)) ? GONE : hash(this.text(kind, now));
          seen.push([kind, key, there]);
          if (replace || here === there) continue;
          let next = row;
          if (here !== known) {
            next = merge && now && row ? merge(now, row) : null;
            if (!next || this.text(kind, next) === this.text(kind, now!)) continue;
          } else if (row && this.practicedHere(kind, key, row)) continue;
          this.write(kind, place, next);
          written++;
        }
        // of a chat about the same topic that did not stay
        this.db.run('DELETE FROM free_speaking_chat_message WHERE chatId NOT IN (SELECT chatId FROM free_speaking_item_chat_map)');
        this.db.run('DELETE FROM app_state_info WHERE substr(`key`, 1, :n) = :state AND CAST(substr(`key`, :n + 1) AS INTEGER) NOT IN (SELECT chatId FROM free_speaking_item_chat_map)', { state: TUTOR_STATE, n: TUTOR_STATE.length });
      });
    } finally { this.db.exec('PRAGMA foreign_keys = ON'); }
    this.together(this.state, () => {
      for (const [kind, key, h] of seen) this.setKnown(kind, key, h);
      this.setInfo('revision', String(revision));
      this.state.run("DELETE FROM info WHERE name = 'replace'");
    });
    return written;
  }
}
