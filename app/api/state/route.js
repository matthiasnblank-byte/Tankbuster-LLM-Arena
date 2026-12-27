import { getState } from "@/lib/arena.js";
import { route } from "@/lib/api.js";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const GET = route(async () => [await getState(), { "Cache-Control": "public, max-age=0, s-maxage=2" }]);
