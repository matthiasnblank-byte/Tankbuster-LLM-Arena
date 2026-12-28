import { versionPair } from "@/lib/arena.js";
import { playDuels } from "@/lib/sandbox.js";
import { int, limit, route } from "@/lib/api.js";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
// Freundschaftsspiele: dieselben Bots und derselbe Seed ergeben immer dasselbe Ergebnis, daher cachebar.
export const GET = route(async req => {
  limit(req, "series", 60);
  const q = new URL(req.url).searchParams, id = k => int(q.get(k), 1, 2 ** 31 - 1, k);
  const pair = await versionPair(id("a"), id("b"));
  const from = int(q.get("from"), 0, 99, "from"), count = int(q.get("count"), 1, 10, "count");
  const rows = await playDuels(pair.map(p => p.source), int(q.get("seed"), 0, 4294967295, "Seed"), from, from + count, { leagues: pair.map(p => p.league) });
  return [{ duels: rows.map(r => r.duel) }, { "Cache-Control": "public, max-age=300, s-maxage=86400" }];
});
