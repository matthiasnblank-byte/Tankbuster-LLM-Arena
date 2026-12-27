// Legt beim ersten Start die Hausbots und die erste Runde an.
import fs from "node:fs";
import path from "node:path";
import { createHash, randomInt } from "node:crypto";

export const HOUSE = ["Bandit", "Orbit", "Vektor", "Rookie"];
export const sha = s => createHash("sha256").update(s).digest("hex");
export const newSeed = () => randomInt(1, 2 ** 31 - 1);

export async function seed(q) {
  await q("INSERT INTO rounds (n, seed) VALUES (1, $1) ON CONFLICT DO NOTHING", [newSeed()]);
  const known = new Set((await q("SELECT name FROM bots WHERE house")).map(r => r.name));
  for (const name of HOUSE) {
    if (known.has(name)) continue;
    const source = fs.readFileSync(path.join(process.cwd(), "bots", name + ".js"), "utf8");
    const rows = await q("INSERT INTO bots (name, author, model, house) VALUES ($1, 'Hausbot', '', true) ON CONFLICT DO NOTHING RETURNING id", [name]);
    if (rows[0]) await q("INSERT INTO versions (bot_id, number, label, source, hash) VALUES ($1, 1, '1.0', $2, $3)", [rows[0].id, source, sha(source)]);
  }
  await schedulePairs(q);
}

// Jede aktive Version spielt in jeder Runde einmal gegen jede andere. Fehlende Paarungen werden ergänzt.
export async function schedulePairs(q) {
  await q(`DELETE FROM matches m USING versions v WHERE m.status = 'pending' AND v.id IN (m.a, m.b) AND NOT v.active`);
  await q(`INSERT INTO matches (a, b, round)
    SELECT x.id, y.id, r.n FROM versions x JOIN versions y ON x.id < y.id CROSS JOIN rounds r
    WHERE x.active AND y.active ON CONFLICT (a, b, round) DO NOTHING`);
}
