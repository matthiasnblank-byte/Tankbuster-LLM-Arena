import { health } from "@/lib/arena.js";
import { limit, route } from "@/lib/api.js";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const GET = route(req => { limit(req, "health", 10); return health(); });
