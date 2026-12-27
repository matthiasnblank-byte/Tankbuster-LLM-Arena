import { kick, route } from "@/lib/api.js";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
// Stößt die Warteschlange an: durch offene Browser und einmal täglich per Cron als Sicherheitsnetz.
const run = route(() => { kick(); return { ok: true }; });
export const GET = run;
export const POST = run;
