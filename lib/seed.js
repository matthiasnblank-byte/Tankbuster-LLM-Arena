// Legt beim ersten Start den Standardbot und die erste Runde jeder Rangliste an.
import fs from "node:fs";
import path from "node:path";
import { createHash, randomInt } from "node:crypto";

const STANDARD = "Standardbot";
export const sha = s => createHash("sha256").update(s).digest("hex");
export const newSeed = () => randomInt(1, 2 ** 31 - 1);

export async function seed(q) {
  await q("INSERT INTO rounds (n, seed) VALUES (1, $1) ON CONFLICT DO NOTHING", [newSeed()]);
  await q("INSERT INTO rounds (n, seed, league) SELECT max(n) + 1, $1::int, 'oneshot' FROM rounds HAVING NOT EXISTS (SELECT 1 FROM rounds WHERE league = 'oneshot')", [newSeed()]);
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

// Jede aktive Version spielt in jeder Runde ihrer Rangliste einmal gegen jede andere. Fehlende Paarungen werden ergänzt.
// Der Standardbot tritt in beiden Ranglisten an, sonst treffen sich die beiden Gruppen nie.
// Wer aus der Liga ausgeschieden ist, spielt dort nicht mehr. Im Benchmark gilt das nicht.
export async function schedulePairs(q) {
  await q(`DELETE FROM matches m USING versions v WHERE m.status = 'pending' AND v.id IN (m.a, m.b) AND NOT v.active`);
  await q(`INSERT INTO matches (a, b, round)
    SELECT x.id, y.id, r.n FROM versions x JOIN bots bx ON bx.id = x.bot_id
      JOIN versions y ON x.id < y.id JOIN bots oy ON oy.id = y.bot_id
      JOIN rounds r ON r.league = CASE WHEN bx.house THEN oy.league ELSE bx.league END
    WHERE x.active AND y.active AND (bx.house OR oy.house OR bx.league = oy.league)
      AND (r.league <> 'free' OR NOT (bx.benched OR oy.benched)) ON CONFLICT (a, b, round) DO NOTHING`);
}
