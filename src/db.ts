import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Sqlite from 'better-sqlite3';
import { tidy } from './text.ts';

export const STATUSES = ['new', 'shortlisted', 'applied', 'interview', 'offer', 'rejected', 'hidden'] as const;
export const OPS = ['=', '!=', 'in', 'contains', '>=', '<='] as const;

export type Status = (typeof STATUSES)[number];
export type Value = string | number | boolean | string[];
export type Attributes = Record<string, Value>;
export interface Filter { field: string; op: (typeof OPS)[number]; value: string | number | boolean | (string | number)[] }
export interface NewJob {
  title: string; company: string; location?: string | null | undefined; url: string;
  description?: string | null | undefined; attributes?: Record<string, Value | null | undefined> | undefined;
}
export interface Job {
  id: number; title: string; company: string; location: string | null; attributes: Attributes; description: string | null;
  status: Status; is_open: boolean; notes: string | null; first_seen: string; last_seen: string; urls: string[];
}
export interface Page { url: string; label: string | null; last_checked: string | null }
export type Db = Sqlite.Database;

const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/jobs.db');

export function openDb(file = process.env.JOBS_DB ?? FILE): Db {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  // The MCP server and the API share this file, so wait for a lock instead of failing.
  const db = new Sqlite(file, { timeout: 5000 });
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      company TEXT NOT NULL,
      location TEXT,
      dedupe_key TEXT NOT NULL,
      attributes TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(attributes)),
      description TEXT,
      status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('${STATUSES.join("','")}')),
      is_open INTEGER NOT NULL DEFAULT 1,
      notes TEXT,
      first_seen TEXT NOT NULL,
      last_seen TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS jobs_dedupe ON jobs (dedupe_key);
    CREATE TABLE IF NOT EXISTS job_urls (url TEXT PRIMARY KEY, job_id INTEGER NOT NULL REFERENCES jobs(id));
    CREATE TABLE IF NOT EXISTS pages (url TEXT PRIMARY KEY, label TEXT, last_checked TEXT);
    CREATE TABLE IF NOT EXISTS searches (
      id INTEGER PRIMARY KEY, request TEXT NOT NULL, filters TEXT NOT NULL CHECK (json_valid(filters)), created_at TEXT NOT NULL
    );
  `);
  db.function('test_filter', { deterministic: true }, (stored: unknown, op: unknown, wanted: unknown) =>
    testFilter(JSON.parse(String(stored ?? 'null')), op as Filter['op'], JSON.parse(String(wanted))));
  return db;
}

// ---- Cleaning ----

const SAME_WORD: Record<string, string> = {
  internship: 'intern', internships: 'intern', interns: 'intern',
  bangalore: 'bengaluru', bombay: 'mumbai', madras: 'chennai', calcutta: 'kolkata', gurgaon: 'gurugram',
};

/** Lower case, punctuation to spaces, and one spelling per word. Keeps + and # so C, C++ and C# differ. */
export function clean(text: string): string {
  return text.normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}+#]+/gu, ' ').trim()
    .split(' ').map((w) => SAME_WORD[w] ?? w).join(' ');
}

const cleanCompany = (name: string) =>
  clean(name.replaceAll('.', '')).replace(/(?<=\S)(?: (?:pvt|private|ltd|limited|inc|llc|llp|gmbh|corp|kk))+$/, '');

export const dedupeKey = (job: Pick<NewJob, 'title' | 'company' | 'location'>) =>
  [cleanCompany(job.company), clean(job.title), clean(job.location ?? '')].join('|');

/** Removes utm_* tags. Everything else stays, because it may be the job's ID. */
export function cleanUrl(text: string): string {
  const url = new URL(text);
  if (!/^https?:$/.test(url.protocol)) throw new Error(`Only http and https links can be saved: ${text}`);
  const kept = url.search.slice(1).split('&').filter((p) => p && !/^utm_/i.test(p));
  url.search = kept.join('&');
  return url.href;
}

// ---- Filters ----

const NOT_LATIN = /[^\u0000-\u024f\u2000-\u20ff]/;
const squash = (v: unknown) => (typeof v === 'string' ? clean(v).replaceAll(' ', '') || v : String(v));

export function contains(text: string, term: string): boolean {
  // Whole words, so "ML" doesn't find "HTML". Scripts without spaces fall back to plain search.
  if (NOT_LATIN.test(term)) return clean(text).includes(clean(term));
  return clean(term) !== '' && ` ${clean(text)} `.includes(` ${clean(term)} `);
}

/** 1 if the stored value meets the filter, 0 if not, null if the job doesn't state it. */
function testFilter(stored: Value | null, op: Filter['op'], wanted: Filter['value']): 1 | 0 | null {
  if (stored === null || stored === '' || (Array.isArray(stored) && !stored.length)) return null;
  const values = Array.isArray(stored) ? stored : [stored];
  const options = Array.isArray(wanted) ? wanted : [wanted];
  const equal = () => values.some((v) => options.some((o) => squash(v) === squash(o)));
  switch (op) {
    case '!=': return equal() ? 0 : 1;
    case 'contains': return values.some((v) => options.some((o) => contains(String(v), String(o)))) ? 1 : 0;
    case '>=':
    case '<=': {
      const [a, b] = [values[0]!, options[0]!];
      if (typeof a !== typeof b) return null;
      return (op === '>=' ? a >= b : a <= b) ? 1 : 0;
    }
    default: return equal() ? 1 : 0;
  }
}

// Stored values as JSON. Any other field name is looked up in attributes.
const COLUMNS: Record<string, string> = {
  ...Object.fromEntries(['id', 'title', 'company', 'location', 'description', 'status', 'notes', 'first_seen', 'last_seen'].map((c) => [c, `json_quote(${c})`])),
  is_open: "iif(is_open, 'true', 'false')",
};

// ---- Jobs ----

type Row = Omit<Job, 'attributes' | 'is_open' | 'urls'> & { attributes: string; is_open: number };

function toJob(db: Db, row: Row): Job {
  const { id, title, company, location, description, status, notes, first_seen, last_seen } = row;
  const urls = db.prepare('SELECT url FROM job_urls WHERE job_id = ? ORDER BY rowid').pluck().all(id) as string[];
  return { id, title, company, location, attributes: JSON.parse(row.attributes), description, status, is_open: row.is_open === 1, notes, first_seen, last_seen, urls };
}

export const allJobs = (db: Db): Job[] =>
  (db.prepare('SELECT * FROM jobs ORDER BY first_seen DESC, id DESC').all() as Row[]).map((r) => toJob(db, r));

export function getJob(db: Db, id: number): Job {
  const row = db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as Row | undefined;
  if (!row) throw new Error(`There is no job with ID ${id}.`);
  return toJob(db, row);
}

/** New values win. A null removes a value. Kept short, so a post can't slip long text in here. */
function mergeAttributes(old: Attributes, added: NewJob['attributes'] = {}): string {
  const next = Object.fromEntries(Object.entries(added).map(([name, v]) => {
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(name)) throw new Error('Attribute names must be short and in snake_case.');
    return [name, typeof v === 'string' ? tidy(v, 300) : Array.isArray(v) ? v.slice(0, 60).map((x) => tidy(x, 100)) : v];
  }));
  return JSON.stringify(Object.fromEntries(Object.entries({ ...old, ...next }).filter(([, v]) => v !== null && v !== undefined)));
}

/** Saves a list and removes duplicates. My status and notes are never touched. */
export function saveJobs(db: Db, jobs: NewJob[]) {
  type Saved = { id: number; title: string; company: string };
  const result = { new: [] as Saved[], updated: [] as Saved[] };
  db.transaction(() => {
    const now = new Date().toISOString();
    for (const given of jobs) {
      const job = {
        ...given, title: tidy(given.title, 200), company: tidy(given.company, 120),
        location: tidy(given.location ?? '', 300) || null, description: tidy(given.description ?? '', 20_000) || null,
      };
      if (!job.title || !job.company) throw new Error('A job needs a title and a company.');
      const url = cleanUrl(job.url);
      const key = dedupeKey(job);
      const { location } = job;
      const id = db.prepare('SELECT job_id FROM job_urls WHERE url = ?').pluck().get(url)
        ?? db.prepare('SELECT id FROM jobs WHERE dedupe_key = ? ORDER BY id LIMIT 1').pluck().get(key);
      let saved: Job;
      if (id === undefined) {
        const { lastInsertRowid } = db.prepare(`INSERT INTO jobs (title, company, location, dedupe_key, attributes, description, first_seen, last_seen)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(job.title, job.company, location, key, mergeAttributes({}, job.attributes), job.description, now, now);
        saved = getJob(db, Number(lastInsertRowid));
      } else {
        saved = getJob(db, id as number);
        const filled = { ...saved, location: saved.location ?? location };
        db.prepare('UPDATE jobs SET location = ?, dedupe_key = ?, attributes = ?, description = coalesce(?, description), is_open = 1, last_seen = ? WHERE id = ?')
          .run(filled.location, dedupeKey(filled), mergeAttributes(saved.attributes, job.attributes), job.description, now, saved.id);
      }
      db.prepare('INSERT INTO job_urls (url, job_id) VALUES (?, ?) ON CONFLICT DO NOTHING').run(url, saved.id);
      const list = id === undefined ? result.new : result.updated;
      if (![...result.new, ...result.updated].some((j) => j.id === saved.id)) list.push({ id: saved.id, title: saved.title, company: saved.company });
    }
  }).immediate();
  return result;
}

const LIMIT = 100;

/** Jobs that meet every filter. One that doesn't state a filtered field is kept, and lists that field in not_stated. */
export function queryJobs(db: Db, filters: Filter[], request?: string) {
  const params: string[] = [];
  const tests = filters.map((f, i) => {
    const column = Object.hasOwn(COLUMNS, f.field) ? COLUMNS[f.field] : 'attributes -> ?';
    if (column === 'attributes -> ?') params.push(`$."${f.field.replaceAll('"', '')}"`);
    params.push(f.op, JSON.stringify(f.value));
    return `test_filter(${column}, ?, ?) AS m${i}`;
  });
  const where = filters.map((_, i) => `coalesce(m${i}, 1) = 1`);
  // Jobs I hid and closed jobs only show up when asked for.
  if (!filters.some((f) => f.field === 'status')) where.push("status <> 'hidden'");
  if (!filters.some((f) => f.field === 'is_open')) where.push('is_open = 1');
  const rows = db.prepare(`SELECT * FROM (SELECT ${['*', ...tests].join(', ')} FROM jobs) WHERE ${where.join(' AND ') || '1'} ORDER BY first_seen DESC, id DESC`)
    .all(...params) as (Row & Record<`m${number}`, number | null>)[];
  if (request) db.prepare('INSERT INTO searches (request, filters, created_at) VALUES (?, ?, ?)').run(request, JSON.stringify(filters), new Date().toISOString());
  return {
    total: rows.length,
    jobs: rows.slice(0, LIMIT).map((row) => ({ ...toJob(db, row), not_stated: filters.filter((_, i) => row[`m${i}`] === null).map((f) => f.field) })),
  };
}

export interface JobChanges {
  status?: Status | undefined; notes?: string | undefined; is_open?: boolean | undefined; attributes?: NewJob['attributes'];
}

export function updateJob(db: Db, id: number, changes: JobChanges): Job {
  return db.transaction(() => {
    const job = getJob(db, id);
    db.prepare('UPDATE jobs SET status = ?, notes = ?, is_open = ?, attributes = ? WHERE id = ?').run(
      changes.status ?? job.status, changes.notes === undefined ? job.notes : changes.notes.trim() || null,
      Number(changes.is_open ?? job.is_open), mergeAttributes(job.attributes, changes.attributes), id);
    return getJob(db, id);
  }).immediate();
}

// ---- Pages ----

export const listPages = (db: Db) => db.prepare('SELECT * FROM pages ORDER BY rowid').all() as Page[];

export function addPage(db: Db, url: string, label?: string): void {
  db.prepare('INSERT INTO pages (url, label) VALUES (?, ?) ON CONFLICT (url) DO UPDATE SET label = coalesce(excluded.label, label)')
    .run(cleanUrl(url), label?.trim() || null);
}
export const markPageChecked = (db: Db, url: string) =>
  db.prepare('UPDATE pages SET last_checked = ? WHERE url = ?').run(new Date().toISOString(), cleanUrl(url)).changes > 0;
export const removePage = (db: Db, url: string) => db.prepare('DELETE FROM pages WHERE url = ?').run(url).changes > 0;
