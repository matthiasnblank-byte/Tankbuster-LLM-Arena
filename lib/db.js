// Postgres auf Vercel (Neon), eingebettetes Postgres (PGlite) auf dem eigenen Rechner.
export class SetupError extends Error {}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS bots (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL, author TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '',
    house BOOLEAN NOT NULL DEFAULT false, key_hash TEXT NOT NULL DEFAULT '',
    deleted BOOLEAN NOT NULL DEFAULT false, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE UNIQUE INDEX IF NOT EXISTS bots_name ON bots (lower(name)) WHERE NOT deleted`,
  `CREATE TABLE IF NOT EXISTS versions (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    bot_id INTEGER NOT NULL REFERENCES bots(id), number INTEGER NOT NULL,
    label TEXT NOT NULL DEFAULT '', source TEXT NOT NULL, hash TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT true, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (bot_id, number))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS versions_active ON versions (bot_id) WHERE active`,
  `CREATE TABLE IF NOT EXISTS rounds (n INTEGER PRIMARY KEY, seed INTEGER NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS matches (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    a INTEGER NOT NULL REFERENCES versions(id), b INTEGER NOT NULL REFERENCES versions(id),
    round INTEGER NOT NULL REFERENCES rounds(n), status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0,
    wins_a INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0, wins_b INTEGER NOT NULL DEFAULT 0,
    stats JSONB, highlight JSONB, duels JSONB, error TEXT,
    claimed_at TIMESTAMPTZ, finished_at TIMESTAMPTZ,
    UNIQUE (a, b, round))`,
  `CREATE INDEX IF NOT EXISTS matches_status ON matches (status, round, id)`,
];

// Spalten, die nach der ersten Fassung dazukamen. Nur bei Bedarf, weil ALTER TABLE die Tabelle sperrt.
// league: 'free' sind die trainierten Bots, 'oneshot' ist der Sprachmodell-Benchmark.
// benched: aus der Liga der trainierten Bots ausgeschieden, aber weiter gespeichert.
const COLUMNS = [["bots", "league", "TEXT", "'free'"], ["bots", "company", "TEXT", "''"], ["bots", "family", "TEXT", "''"], ["bots", "effort", "TEXT", "''"],
  ["rounds", "league", "TEXT", "'free'"], ["bots", "benched", "BOOLEAN", "false"]];

async function migrate(q) {
  for (const s of SCHEMA) await q(s);
  const have = await q("SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema = current_schema() AND table_name IN ('bots', 'rounds')");
  for (const [t, c, type, def] of COLUMNS) {
    if (!have.some(h => h.t === t && h.c === c)) await q(`ALTER TABLE ${t} ADD COLUMN ${c} ${type} NOT NULL DEFAULT ${def}`);
  }
}

async function connect() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  let db;
  if (url) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: url, max: 4, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000 });
    pool.on("error", e => console.error("Datenbank:", e.message));
    db = {
      query: async (text, params) => (await pool.query(text, params)).rows,
      async tx(fn) {
        const c = await pool.connect();
        try {
          await c.query("BEGIN");
          const r = await fn(async (text, params) => (await c.query(text, params)).rows);
          await c.query("COMMIT");
          return r;
        } catch (e) { await c.query("ROLLBACK").catch(() => {}); throw e; } finally { c.release(); }
      },
    };
  } else if (process.env.VERCEL) {
    throw new SetupError("Es ist noch keine Datenbank verbunden.");
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(".data", { recursive: true });
    const lite = await PGlite.create(process.env.PGLITE_DIR || ".data/pglite");
    db = {
      query: async (text, params) => (await lite.query(text, params)).rows,
      tx: fn => lite.transaction(t => fn(async (text, params) => (await t.query(text, params)).rows)),
    };
  }
  // Sperre, damit parallele Kaltstarts das Schema nicht gleichzeitig anlegen.
  await db.tx(async q => {
    await q("SELECT pg_advisory_xact_lock(724001)");
    await migrate(q);
    const { seed } = await import("./seed.js");
    await seed(q);
  });
  return db;
}

export function getDb() {
  return (globalThis.__tankbusterDb ??= connect().catch(e => { globalThis.__tankbusterDb = null; throw e; }));
}
