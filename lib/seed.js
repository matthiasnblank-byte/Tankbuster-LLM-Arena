// Legt beim ersten Start den Standardbot und die erste Runde an.
import fs from "node:fs";
import path from "node:path";
import { createHash, randomInt } from "node:crypto";

const STANDARD = "Standardbot";
export const sha = s => createHash("sha256").update(s).digest("hex");
export const newSeed = () => randomInt(1, 2 ** 31 - 1);

export async function seed(q) {
  await q("INSERT INTO rounds (n, seed) VALUES (1, $1) ON CONFLICT DO NOTHING", [newSeed()]);
  // Mitgelieferte Bots aus früheren Fassungen treten nicht mehr an.
  await q("UPDATE versions SET active = false WHERE active AND bot_id IN (SELECT id FROM bots WHERE house AND name <> $1)", [STANDARD]);
  await q("UPDATE bots SET deleted = true WHERE house AND NOT deleted AND name <> $1", [STANDARD]);
  const [known] = await q("SELECT id FROM bots WHERE house AND NOT deleted");
  if (!known) {
    const source = fs.readFileSync(path.join(process.cwd(), "bots", STANDARD + ".js"), "utf8");
    const [bot] = await q("INSERT INTO bots (name, house) VALUES ($1, true) ON CONFLICT DO NOTHING RETURNING id", [STANDARD]);
    if (bot) await q("INSERT INTO versions (bot_id, number, label, source, hash) VALUES ($1, 1, '1.0', $2, $3)", [bot.id, source, sha(source)]);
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
