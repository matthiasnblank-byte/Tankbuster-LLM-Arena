import { readSource } from "@/lib/arena.js";
import { int, limit, route } from "@/lib/api.js";
export const dynamic = "force-dynamic";
// Quelltexte sind nur für Besitzer lesbar, damit niemand beim Gegner abschreibt.
export const GET = route(async (req, p) => {
  limit(req, "key", 15);
  return readSource(int(p.id, 1, 2 ** 31 - 1, "Bot"), req.headers.get("x-bot-key"));
});
