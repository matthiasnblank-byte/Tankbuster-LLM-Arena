import { saveBot } from "@/lib/arena.js";
import { body, kick, limit, route } from "@/lib/api.js";
export const maxDuration = 300;
export const POST = route(async req => {
  limit(req, "upload", 10, 600_000);
  const saved = await saveBot(await body(req));
  kick();
  return saved;
});
