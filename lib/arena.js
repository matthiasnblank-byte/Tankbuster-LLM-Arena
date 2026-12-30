// Fachlogik: Bots verwalten, Liga-Spiele abarbeiten, Rangliste berechnen.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { getDb, SetupError } from "./db.js";
import { newSeed, schedulePairs, sha } from "./seed.js";
import { cleanSource, inspectBot, playDuels } from "./sandbox.js";
import { rate } from "./rating.js";
import { botName, canonical, COMPANIES, effortLabel } from "./benchmark.js";

export class UserError extends Error { constructor(m, status = 400) { super(m); this.status = status; } }

export const DUELS_PER_MATCH = 10;
export const MAX_ROUNDS = 5;
const MAX_BOTS = 60; // je Rangliste
const PLACES = { free: 10, oneshot: Infinity }; // so viele Bots bleiben in der Rangliste
const PARALLEL = 2;
const STALE = "5 minutes";

const same = (a, b) => { const x = Buffer.from(sha(String(a))), y = Buffer.from(sha(String(b))); return timingSafeEqual(x, y); };
const text = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);

export function checkCode(code) {
  const need = process.env.ARENA_CODE;
  if (need && !same(code ?? "", need)) throw new UserError("Der Arena-Code stimmt nicht. Frag den Betreiber der Arena danach.", 403);
}

// ---------- Prüfen und Hochladen ----------

export async function trial(raw, l = "free") {
  const source = cleanSource(raw);
  if (source.trim().length < 20) throw new UserError("Die Datei ist leer.");
  let meta;
  try { meta = await inspectBot(source, l); } catch (e) { throw new UserError(e.message); }
  const db = await getDb();
  const [ref] = await db.query("SELECT v.source, b.name FROM versions v JOIN bots b ON b.id = v.bot_id WHERE b.house AND v.active LIMIT 1");
  const duels = ref ? (await playDuels([source, ref.source], 42, 0, 4, { leagues: [l, "free"] })).map(r => r.duel) : [];
  const fault = duels.map(d => d.faults?.[0]).find(Boolean) || null;
  return {
    source, meta, opponent: ref?.name, fault,
    wins: duels.filter(d => d.w === 0).length, draws: duels.filter(d => d.w === null).length, losses: duels.filter(d => d.w === 1).length,
    ms: duels.length ? Math.max(...duels.map(d => d.ms[0])) : 0,
  };
}

export const league = v => (v === "oneshot" ? "oneshot" : "free");

// One-Shot-Bot für den Benchmark: Jeder Upload ist ein eigener, unveränderlicher Versuch.
// Fehler im Duell blockieren ihn nicht, sie kosten ihn wie im echten Spiel das Duell.
async function saveOneShot(input) {
  const info = { company: text(input.company, 32), family: text(input.family, 32), model: text(input.model, 40), effort: text(input.effort, 16) };
  if (!info.company || !info.family || !info.model) throw new UserError("Bitte gib Firma, Modellreihe und Modellname an.");
  if (!effortLabel(info.effort)) throw new UserError("Bitte wähle die Reasoning-Stufe.");
  const t = await trial(input.source, "oneshot"), hash = sha(t.source), key = randomBytes(9).toString("base64url");
  const db = await getDb();
  return db.tx(async q => {
    await q("SELECT pg_advisory_xact_lock(724002)");
    const all = await q("SELECT b.name, b.league, b.company, b.family, b.model, v.hash FROM bots b JOIN versions v ON v.bot_id = b.id AND v.active WHERE NOT b.deleted ORDER BY b.id");
    const others = all.filter(b => b.league === "oneshot");
    if (others.length >= MAX_BOTS) throw new UserError(`Der Benchmark ist mit ${MAX_BOTS} Bots voll.`, 409);
    const twin = others.find(b => b.hash === hash);
    if (twin) throw new UserError(`Genau diese Datei tritt bereits als „${twin.name}“ an.`, 409);
    info.company = canonical(info.company, [...others.map(b => b.company), ...Object.keys(COMPANIES)]);
    const peers = others.filter(b => b.company === info.company);
    info.family = canonical(info.family, [...peers.map(b => b.family), ...(COMPANIES[info.company] ?? [])]);
    info.model = canonical(info.model, peers.map(b => b.model));
    const name = botName(info, all.map(b => b.name));
    const [{ id }] = await q("INSERT INTO bots (name, author, model, key_hash, league, company, family, effort) VALUES ($1, $2, $3, $4, 'oneshot', $5, $6, $7) RETURNING id",
      [name, text(input.author, 32), info.model, sha(key), info.company, info.family, info.effort]);
    await q("INSERT INTO versions (bot_id, number, label, source, hash) VALUES ($1, 1, $2, $3, $4)", [id, text(t.meta.version, 32), t.source, hash]);
    await schedulePairs(q);
    return { id, name, number: 1, key };
  });
}

export async function saveBot(input) {
  checkCode(input.code);
  if (league(input.league) === "oneshot") return saveOneShot(input);
  const t = await trial(input.source);
  if (t.fault) throw new UserError("Der Bot macht in der Probefahrt einen Fehler: " + t.fault);
  const name = text(input.name, 32) || text(t.meta.name, 32);
  if (!name) throw new UserError("Der Bot braucht einen Namen.");
  const author = text(input.author, 32), model = text(input.model, 40), hash = sha(t.source), label = text(t.meta.version, 32);
  const db = await getDb();
  return db.tx(async q => {
    await q("SELECT pg_advisory_xact_lock(724002)");
    const [bot] = await q("SELECT * FROM bots WHERE lower(name) = lower($1) AND NOT deleted", [name]);
    let id, number = 1, key = null;
    if (bot) {
      if (bot.house || bot.league !== "free") throw new UserError(`Der Name „${bot.name}“ ist vergeben. Bitte wähle einen anderen.`, 409);
      if (!input.key || !same(sha(input.key), bot.key_hash)) {
        throw new UserError(`Den Namen „${bot.name}“ gibt es schon. Gehört der Bot dir, gib seinen Besitzer-Schlüssel an. Sonst wähle einen anderen Namen.`, 409);
      }
      const [cur] = await q("SELECT number, hash FROM versions WHERE bot_id = $1 ORDER BY number DESC LIMIT 1", [bot.id]);
      if (cur.hash === hash) throw new UserError(bot.benched ? "Genau diese Datei ist aus der Liga ausgeschieden. Lade eine verbesserte Version hoch." : "Genau diese Datei tritt bereits an.", 409);
      id = bot.id; number = cur.number + 1;
      await q("UPDATE versions SET active = false WHERE bot_id = $1", [id]);
      await q("UPDATE bots SET author = $2, model = $3, benched = false WHERE id = $1", [id, author || bot.author, model || bot.model]);
    } else {
      const [{ n }] = await q("SELECT count(*)::int AS n FROM bots WHERE NOT deleted AND league = 'free' AND NOT benched");
      if (n >= MAX_BOTS) throw new UserError(`Die Arena ist mit ${MAX_BOTS} Bots voll.`, 409);
      key = randomBytes(9).toString("base64url");
      [{ id }] = await q("INSERT INTO bots (name, author, model, key_hash) VALUES ($1, $2, $3, $4) RETURNING id", [name, author, model, sha(key)]);
    }
    await q("INSERT INTO versions (bot_id, number, label, source, hash) VALUES ($1, $2, $3, $4, $5)", [id, number, label, t.source, hash]);
    await schedulePairs(q);
    return { id, name: bot?.name ?? name, number, key };
  });
}

async function owned(q, id, key) {
  const [bot] = await q("SELECT * FROM bots WHERE id = $1 AND NOT deleted", [id]);
  if (!bot) throw new UserError("Diesen Bot gibt es nicht.", 404);
  const admin = process.env.ADMIN_CODE && same(key ?? "", process.env.ADMIN_CODE);
  if (!admin && (!key || !bot.key_hash || !same(sha(key), bot.key_hash))) throw new UserError("Der Besitzer-Schlüssel stimmt nicht.", 403);
  return bot;
}

export async function deleteBot(id, key) {
  const db = await getDb();
  await db.tx(async q => {
    await owned(q, id, key);
    await q("UPDATE bots SET deleted = true WHERE id = $1", [id]);
    await q("UPDATE versions SET active = false, source = '' WHERE bot_id = $1", [id]);
    await schedulePairs(q);
  });
}

export async function readSource(id, key) {
  const db = await getDb();
  const bot = await owned(db.query, id, key);
  const [v] = await db.query("SELECT source, number FROM versions WHERE bot_id = $1 AND active", [id]);
  return { name: bot.name, ...v };
}

export async function addRound(input) {
  checkCode(input.code);
  const l = league(input.league);
  const db = await getDb();
  return db.tx(async q => {
    await q("SELECT pg_advisory_xact_lock(724002)");
    const [{ open }] = await q("SELECT count(*)::int AS open FROM matches m JOIN rounds r ON r.n = m.round WHERE r.league = $1 AND m.status IN ('pending', 'running')", [l]);
    if (open) throw new UserError("Es laufen noch Spiele. Danach kann die nächste Runde starten.", 409);
    const [{ n, last }] = await q("SELECT count(*) FILTER (WHERE league = $1)::int AS n, max(n)::int AS last FROM rounds", [l]);
    if (n >= MAX_ROUNDS) throw new UserError(`Nach ${MAX_ROUNDS} Runden ist die Rangliste ausgereizt.`, 409);
    await q("INSERT INTO rounds (n, seed, league) VALUES ($1, $2, $3)", [last + 1, newSeed(), l]);
    await schedulePairs(q);
    return { round: n + 1 };
  });
}

// ---------- Liga-Spiele abarbeiten ----------

function summarize(duels) {
  const sum = (k, i) => duels.reduce((s, d) => s + (d[k]?.[i] ?? 0), 0);
  const side = i => {
    const won = duels.filter(d => d.w === i);
    return {
      duels: duels.length, shots: sum("shots", i), hits: sum("hits", i), self: sum("self", i), bank: sum("bank", i), hp: sum("hp", i),
      wins: won.length, winTime: won.reduce((s, d) => s + d.t, 0), faults: duels.filter(d => d.faults?.[i]).length, ms: sum("ms", i) / duels.length,
    };
  };
  return { a: side(0), b: side(1) };
}

// Das spannendste Duell eines Spiels, als Futter für die Highlights auf der Startseite.
function pickHighlight(duels) {
  let best = null;
  for (const d of duels) {
    if (d.faults || d.t < 5) continue;
    const bank = d.bank[0] + d.bank[1], left = d.hp[0] + d.hp[1], self = d.self[0] + d.self[1];
    let score = bank * 1.5 + Math.min(d.t, 30) / 15, label = "Schlagabtausch";
    if (d.reason === "K. o." && left === 1) { score += 5; label = "Sieg mit dem letzten Trefferpunkt"; }
    if (d.reason === "Doppeltreffer") { score += 6; label = "Doppel-K.o."; }
    if (bank >= 2) label = `${bank} Treffer über Bande`;
    if (self && d.reason === "K. o." && left <= 2) { score += 1; label = "Mit Eigentreffer"; }
    if (!best || score > best.score) best = { i: d.i, score: Number(score.toFixed(2)), label, map: d.map, t: d.t };
  }
  return best;
}

async function playNext(db) {
  const [m] = await db.query(`UPDATE matches SET status = 'running', claimed_at = now(), attempts = attempts + 1
    WHERE id = (SELECT id FROM matches
      WHERE (status = 'pending' OR (status = 'running' AND claimed_at < now() - interval '${STALE}'))
        AND (SELECT count(*) FROM matches WHERE status = 'running' AND claimed_at >= now() - interval '${STALE}') < ${PARALLEL}
      ORDER BY round, id LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING id, a, b, round, attempts`);
  if (!m) return false;
  const [info] = await db.query(`SELECT x.source AS sa, y.source AS sb, bx.league AS la, oy.league AS lb, r.seed
    FROM versions x JOIN bots bx ON bx.id = x.bot_id, versions y JOIN bots oy ON oy.id = y.bot_id, rounds r WHERE x.id = $1 AND y.id = $2 AND r.n = $3`, [m.a, m.b, m.round]);
  try {
    if (!info?.sa || !info?.sb) throw new Error("Bot wurde gelöscht.");
    const duels = (await playDuels([info.sa, info.sb], info.seed, 0, DUELS_PER_MATCH, { leagues: [info.la, info.lb] })).map(r => r.duel);
    const count = w => duels.filter(d => d.w === w).length;
    await db.query(`UPDATE matches SET status = 'done', wins_a = $2, draws = $3, wins_b = $4, stats = $5::jsonb, highlight = $6::jsonb, duels = $7::jsonb, error = NULL, finished_at = now() WHERE id = $1`,
      [m.id, count(0), count(null), count(1), JSON.stringify(summarize(duels)), JSON.stringify(pickHighlight(duels)), JSON.stringify(duels)]);
  } catch (e) {
    console.error("Spiel", m.id, e);
    await db.query("UPDATE matches SET status = $2, error = $3 WHERE id = $1", [m.id, m.attempts >= 3 ? "failed" : "pending", String(e.message).slice(0, 300)]);
  }
  return true;
}

// Arbeitet die Warteschlange ab, bis sie leer oder das Zeitfenster vorbei ist. Das letzte Spiel kann danach noch
// gut drei Minuten dauern und muss in die 300 Sekunden der Serverfunktion passen.
export async function drain(ms = 90_000) {
  const db = await getDb(), end = Date.now() + ms;
  while (Date.now() < end && (await playNext(db)));
  await settle(db);
}

// Sind alle Liga-Spiele fertig, bleiben nur die Besten. Ein neuer Bot spielt also erst gegen alle in der Liga,
// danach scheidet der schwächste aus. Er bleibt gespeichert und kann mit einer neuen Version zurückkommen.
async function settle(db) {
  await db.tx(async q => {
    await q("SELECT pg_advisory_xact_lock(724002)");
    const [{ open }] = await q("SELECT count(*)::int AS open FROM matches m JOIN rounds r ON r.n = m.round WHERE r.league = 'free' AND m.status IN ('pending', 'running')");
    const bots = open ? [] : await q(LEAGUE_BOTS);
    if (bots.length <= PLACES.free) return;
    const { hidden } = standings(bots, await q(LEAGUE_GAMES), PLACES.free);
    await q("UPDATE bots SET benched = true WHERE id = ANY($1::int[])", [hidden.map(b => b.id)]);
  });
}

const LEAGUE_BOTS = "SELECT b.id, v.id AS vid, b.name, b.model, b.house FROM bots b JOIN versions v ON v.bot_id = b.id AND v.active WHERE NOT b.deleted AND NOT b.benched AND (b.house OR b.league = 'free')";
const LEAGUE_GAMES = "SELECT m.id, m.a, m.b, m.wins_a, m.draws, m.wins_b, m.stats, r.seed FROM matches m JOIN rounds r ON r.n = m.round WHERE m.status = 'done' AND r.league = 'free'";

// ---------- Lesen ----------

export async function versionPair(a, b) {
  const db = await getDb();
  const rows = await db.query("SELECT v.id, v.number, v.source, b.id AS bot, b.name, b.league, b.deleted FROM versions v JOIN bots b ON b.id = v.bot_id WHERE v.id = ANY($1::int[])", [[a, b]]);
  return [a, b].map(id => {
    const v = rows.find(r => r.id === id);
    if (!v) throw new UserError("Diesen Bot gibt es nicht.", 404);
    if (!v.source) throw new UserError(`„${v.name}“ wurde gelöscht, das Duell lässt sich nicht mehr abspielen.`, 410);
    return v;
  });
}

const AWARDS = [
  ["Beste Trefferquote", s => s.shots && s.hits / s.shots, v => Math.round(v * 100) + " %"],
  ["Meiste Treffer über Bande", s => s.bank / s.duels, v => v.toFixed(1).replace(".", ",") + " je Duell"],
  ["Schnellste Siege", s => s.wins >= 3 && -s.winTime / s.wins, v => "Ø " + Math.round(-v) + " s"],
  ["Meiste Trefferpunkte übrig", s => s.hp / s.duels, v => "Ø " + v.toFixed(1).replace(".", ",") + " TP"],
  ["Kürzeste Rechenzeit je Zug", s => -s.ms, v => (-v).toFixed(2).replace(".", ",") + " ms"],
];

export async function getState() {
  const db = await getDb();
  const [bots, games, open, rounds] = await Promise.all([
    db.query(`SELECT b.id, v.id AS vid, b.name, b.author, b.model, b.house, b.league, b.benched, b.company, b.family, b.effort, v.number, v.created_at
      FROM bots b JOIN versions v ON v.bot_id = b.id AND v.active WHERE NOT b.deleted`),
    db.query(`SELECT m.id, m.a, m.b, m.wins_a, m.draws, m.wins_b, m.stats, m.highlight, m.finished_at, r.seed, r.league FROM matches m JOIN rounds r ON r.n = m.round
      JOIN versions x ON x.id = m.a AND x.active JOIN versions y ON y.id = m.b AND y.active WHERE m.status = 'done' ORDER BY m.round, m.id`),
    db.query("SELECT r.league, m.status, count(*)::int AS n FROM matches m JOIN rounds r ON r.n = m.round WHERE m.status <> 'done' GROUP BY 1, 2"),
    db.query("SELECT league, count(*)::int AS n FROM rounds GROUP BY 1"),
  ]);
  const view = l => ({
    queue: Object.fromEntries(["pending", "running", "failed"].map(s => [s, open.find(o => o.league === l && o.status === s)?.n ?? 0])),
    rounds: rounds.find(r => r.league === l)?.n ?? 0, maxRounds: MAX_ROUNDS, duelsPerMatch: DUELS_PER_MATCH,
    ...standings(bots.filter(b => (b.house || b.league === l) && !(l === "free" && b.benched)), games.filter(g => g.league === l), PLACES[l]),
  });
  return {
    needsCode: Boolean(process.env.ARENA_CODE), ...view("free"), benchmark: view("oneshot"),
    benched: bots.filter(b => b.benched).map(({ id, vid, name, house }) => ({ id, vid, name, house })),
  };
}

// Rangliste, Paarungen und Extras aus den fertigen Spielen einer Rangliste.
// Es zählen nur Spiele zwischen den übergebenen Bots. Wer jenseits von limit liegt, steht in hidden statt in der Anzeige.
export function standings(bots, games, limit = Infinity) {
  const member = new Set(bots.map(b => b.vid));
  games = games.filter(g => member.has(g.a) && member.has(g.b));
  const ratings = rate(bots.map(b => b.vid), games);
  const agg = new Map(bots.map(b => [b.vid, { w: 0, d: 0, l: 0, s: {} }]));
  const pairs = new Map();
  for (const g of games) {
    for (const [id, w, l, side] of [[g.a, g.wins_a, g.wins_b, g.stats?.a], [g.b, g.wins_b, g.wins_a, g.stats?.b]]) {
      const t = agg.get(id);
      t.w += w; t.d += g.draws; t.l += l;
      for (const k in side) t.s[k] = (t.s[k] ?? 0) + (k === "ms" ? side[k] * side.duels : side[k]);
    }
    const p = pairs.get(g.a + "-" + g.b) ?? { a: g.a, b: g.b, w: 0, d: 0, l: 0, seed: g.seed };
    p.w += g.wins_a; p.d += g.draws; p.l += g.wins_b;
    pairs.set(g.a + "-" + g.b, p);
  }
  const all = bots.map(b => {
    const { w, d, l, s } = agg.get(b.vid), duels = w + d + l;
    if (s.duels) s.ms /= s.duels;
    return { ...b, ...ratings.get(b.vid), w, d, l, duels, rate: duels ? (w + d / 2) / duels : 0, stats: s };
  }).sort((x, y) => (y.duels > 0) - (x.duels > 0) || y.elo - x.elo || x.id - y.id);
  all.forEach((b, i) => { b.rank = i + 1; });
  const list = all.slice(0, limit), hidden = all.slice(limit), visible = new Set(list.map(b => b.vid));
  games = games.filter(g => visible.has(g.a) && visible.has(g.b));

  const players = list.filter(b => !b.house && b.duels >= DUELS_PER_MATCH);
  const awards = players.length < 2 ? [] : AWARDS.flatMap(([title, score, show]) => {
    let top = null;
    for (const b of players) { const v = score(b.stats); if (typeof v === "number" && v !== 0 && (!top || v > top.v)) top = { v, b }; }
    return top ? [{ title, bot: top.b.id, name: top.b.name, value: show(top.v) }] : [];
  });

  const models = new Map();
  for (const b of list) {
    if (b.house || !b.model || !b.duels) continue;
    const k = b.model.toLowerCase(), m = models.get(k) ?? { model: b.model, bots: 0, best: -Infinity, sum: 0, bestBot: null };
    m.bots++; m.sum += b.elo;
    if (b.elo > m.best) { m.best = b.elo; m.bestBot = b.name; }
    models.set(k, m);
  }

  // Je Paarung höchstens ein Highlight, Spieler-Bots zuerst.
  const isHouse = new Map(list.map(b => [b.vid, b.house])), seen = new Set();
  const highlights = games.filter(g => g.highlight)
    .map(g => ({ a: g.a, b: g.b, seed: g.seed, ...g.highlight, score: g.highlight.score + (isHouse.get(g.a) ? 0 : 3) + (isHouse.get(g.b) ? 0 : 3) }))
    .sort((x, y) => y.score - x.score).filter(h => !seen.has(h.a + "-" + h.b) && seen.add(h.a + "-" + h.b)).slice(0, 6);

  const recent = [...games].sort((x, y) => new Date(y.finished_at) - new Date(x.finished_at) || y.id - x.id).slice(0, 8)
    .map(({ a, b, wins_a, draws, wins_b, seed }) => ({ a, b, wins_a, draws, wins_b, seed }));

  return {
    bots: list, hidden, pairs: [...pairs.values()].filter(p => visible.has(p.a) && visible.has(p.b)), awards, highlights, recent,
    models: [...models.values()].map(m => ({ model: m.model, bots: m.bots, best: m.best, avg: Math.round(m.sum / m.bots), bestBot: m.bestBot })).sort((x, y) => y.best - x.best),
  };
}

// Spiele des Bots $1, die auf seiner Seite stehen: Gegner, die aus der Liga ausgeschieden sind, zählen nicht mehr.
const COUNTED = `SELECT c.id FROM matches c JOIN rounds cr ON cr.n = c.round JOIN versions s ON s.id IN (c.a, c.b) AND s.bot_id = $1 JOIN bots sb ON sb.id = s.bot_id
  JOIN versions t ON t.id IN (c.a, c.b) AND t.id <> s.id JOIN bots tb ON tb.id = t.bot_id
  WHERE cr.league <> 'free' OR NOT (tb.benched OR (sb.house AND sb.benched))`;

export async function getBot(id) {
  const db = await getDb();
  const [bot] = await db.query("SELECT id, name, author, model, house, league, benched, company, family, effort, created_at FROM bots WHERE id = $1 AND NOT deleted", [id]);
  if (!bot) throw new UserError("Diesen Bot gibt es nicht.", 404);
  const versions = await db.query(`SELECT v.id, v.number, v.label, v.active, v.created_at, length(v.source) AS size,
      coalesce(sum(CASE WHEN m.a = v.id THEN m.wins_a ELSE m.wins_b END), 0)::int AS w, coalesce(sum(m.draws), 0)::int AS d,
      coalesce(sum(CASE WHEN m.a = v.id THEN m.wins_b ELSE m.wins_a END), 0)::int AS l
    FROM versions v LEFT JOIN matches m ON m.status = 'done' AND v.id IN (m.a, m.b) AND m.id IN (${COUNTED}) WHERE v.bot_id = $1 GROUP BY v.id ORDER BY v.number DESC`, [id]);
  const matches = await db.query(`SELECT m.id, m.a, m.b, m.round, m.wins_a, m.draws, m.wins_b, m.duels, r.seed, o.name AS opponent, o.id AS opponent_id, (v.id = m.a) AS is_a
    FROM versions v JOIN matches m ON m.status = 'done' AND v.id IN (m.a, m.b) JOIN rounds r ON r.n = m.round
    JOIN versions ov ON ov.id = CASE WHEN m.a = v.id THEN m.b ELSE m.a END AND ov.active JOIN bots o ON o.id = ov.bot_id
    WHERE v.bot_id = $1 AND v.active AND m.id IN (${COUNTED}) ORDER BY o.name, m.round`, [id]);
  return { bot, versions, matches };
}

export async function health() {
  const out = { database: false, sandbox: false };
  try { const db = await getDb(); await db.query("SELECT 1"); out.database = true; } catch (e) { out.databaseError = e instanceof SetupError ? e.message : "Verbindung fehlgeschlagen."; }
  try {
    const src = "TankArena.register({apiVersion:1,name:'Test',version:'1',create:function(){return function(){return {move:{x:0,y:0},aim:0,fire:true}}}});";
    const [r] = await playDuels([src, src], 1, 0, 1);
    out.sandbox = !r.duel.faults;
  } catch (e) { out.sandboxError = String(e.message).slice(0, 300); }
  return out;
}
