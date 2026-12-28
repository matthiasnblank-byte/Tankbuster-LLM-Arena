import { UserError, versionPair } from "@/lib/arena.js";
import { playDuels } from "@/lib/sandbox.js";
import { int, limit, route } from "@/lib/api.js";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
// Ein einzelnes Duell Bild für Bild. Quelltexte verlassen den Server dabei nicht.
export const GET = route(async req => {
  limit(req, "replay", 90);
  const q = new URL(req.url).searchParams, id = k => int(q.get(k), 1, 2 ** 31 - 1, k);
  const pair = await versionPair(id("a"), id("b")), i = int(q.get("duel"), 0, 99, "Duell");
  const [r] = await playDuels(pair.map(p => p.source), int(q.get("seed"), 0, 4294967295, "Seed"), i, i + 1, { record: true, leagues: pair.map(p => p.league) });
  if (!r.replay) throw new UserError("Dieses Duell endete durch einen Absturz und hat keine Aufzeichnung.", 422);
  return [{ duel: r.duel, ...r.replay, bots: pair.map(p => ({ id: p.bot, vid: p.id, name: p.name, number: p.number })) },
    { "Cache-Control": "public, max-age=300, s-maxage=86400" }];
});
