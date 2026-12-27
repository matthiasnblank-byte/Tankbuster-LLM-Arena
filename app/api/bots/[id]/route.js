import { deleteBot, getBot } from "@/lib/arena.js";
import { int, limit, route } from "@/lib/api.js";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const GET = route((req, p) => getBot(int(p.id, 1, 2 ** 31 - 1, "Bot")));
export const DELETE = route(async (req, p) => {
  limit(req, "key", 15);
  await deleteBot(int(p.id, 1, 2 ** 31 - 1, "Bot"), req.headers.get("x-bot-key"));
  return { ok: true };
});
