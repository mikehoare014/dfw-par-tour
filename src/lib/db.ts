import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import path from "node:path";

// Open (or create) the SQLite file next to the prisma folder
const DB_PATH = path.join(process.cwd(), "prisma", "dev.db");

let _db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (_db) return _db;
  _db = new DatabaseSync(DB_PATH);
  _db.exec(`
    CREATE TABLE IF NOT EXISTS Event (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      date        TEXT NOT NULL,
      format      TEXT,
      price       TEXT,
      description TEXT,
      sourceUrl   TEXT UNIQUE NOT NULL,
      courseName  TEXT NOT NULL,
      createdAt   TEXT NOT NULL DEFAULT (datetime('now')),
      updatedAt   TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  return _db;
}

export type Event = {
  id: string;
  name: string;
  date: string;
  format: string | null;
  price: string | null;
  description: string | null;
  sourceUrl: string;
  courseName: string;
  createdAt: string;
  updatedAt: string;
};

export function upsertEvent(data: Omit<Event, "id" | "createdAt" | "updatedAt">) {
  const db = getDb();
  db.prepare(`
    INSERT INTO Event (id, name, date, format, price, description, sourceUrl, courseName, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    ON CONFLICT(sourceUrl) DO UPDATE SET
      name        = excluded.name,
      date        = excluded.date,
      format      = excluded.format,
      price       = excluded.price,
      description = excluded.description,
      updatedAt   = datetime('now')
  `).run(
    randomUUID(),
    data.name,
    data.date,
    data.format ?? null,
    data.price ?? null,
    data.description ?? null,
    data.sourceUrl,
    data.courseName
  );
}

export function getUpcomingEvents(): Event[] {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM Event
    WHERE date >= datetime('now')
    ORDER BY date ASC
  `).all() as Event[];
}

export function countEvents(): number {
  const db = getDb();
  const row = db.prepare("SELECT COUNT(*) as n FROM Event").get() as { n: number };
  return row.n;
}
