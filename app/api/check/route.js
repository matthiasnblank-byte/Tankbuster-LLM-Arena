import { trial } from "@/lib/arena.js";
import { body, limit, route } from "@/lib/api.js";
export const maxDuration = 120;
// Probefahrt ohne Speichern
export const POST = route(async req => {
  limit(req, "check", 20);
  const { source, ...result } = await trial((await body(req)).source);
  return result;
});
