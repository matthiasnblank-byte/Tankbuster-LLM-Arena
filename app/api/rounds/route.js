import { addRound } from "@/lib/arena.js";
import { body, kick, limit, route } from "@/lib/api.js";
export const maxDuration = 300;
export const POST = route(async req => {
  limit(req, "rounds", 5);
  const out = await addRound((await body(req)).code);
  kick();
  return out;
});
