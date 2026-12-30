import { createHash, timingSafeEqual } from "node:crypto";
import { UserError } from "@/lib/arena.js";
import { getDb } from "@/lib/db.js";
import { int, limit, route } from "@/lib/api.js";
export const dynamic = "force-dynamic";
// Vorübergehend: liest eine einzelne Version für die Projektauswertung. Nur lesend, nur mit dem Schlüssel des Betreibers.
const HASH = Buffer.from("cb9b789cd1bb482c20d896f23ec30dffafb1027414a6a443e30bf9ca84d6091c", "hex");
export const GET = route(async req => {
  limit(req, "export", 120);
  const given = createHash("sha256").update(req.headers.get("x-export-key") ?? "").digest();
  if (!timingSafeEqual(given, HASH)) throw new UserError("Nicht gefunden.", 404);
  const id = int(new URL(req.url).searchParams.get("v"), 1, 2 ** 31 - 1, "Version"), db = await getDb();
  const [v] = await db.query("SELECT v.id, v.number, v.label, v.created_at, v.source, v.hash, b.name FROM versions v JOIN bots b ON b.id = v.bot_id WHERE v.id = $1 AND NOT b.deleted", [id]);
  if (!v) throw new UserError("Nicht gefunden.", 404);
  return v;
});
