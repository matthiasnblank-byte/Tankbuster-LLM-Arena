import { after } from "next/server";
import { SetupError } from "./db.js";
import { UserError, drain } from "./arena.js";

const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });

const hits = new Map();
export function limit(req, bucket, max, windowMs = 60_000) {
  const ip = (req.headers.get("x-forwarded-for") || "lokal").split(",")[0].trim(), key = bucket + ip, now = Date.now();
  const list = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (list.length >= max) throw new UserError("Zu viele Anfragen. Bitte kurz warten.", 429);
  list.push(now); hits.set(key, list);
  if (hits.size > 5000) hits.clear();
}

// Einheitliche Fehlerbehandlung. Rückgabe des Handlers: Daten oder [Daten, Header].
export const route = fn => async (req, ctx) => {
  try {
    const out = await fn(req, ctx?.params ? await ctx.params : {});
    if (out instanceof Response) return out;
    return Array.isArray(out) ? json(out[0], 200, out[1]) : json(out);
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message }, e.status);
    if (e instanceof SetupError) return json({ error: e.message, setup: true }, 503);
    console.error(e);
    return json({ error: "Da ist auf dem Server etwas schiefgelaufen. Bitte versuch es noch einmal." }, 500);
  }
};

export async function body(req) {
  try { const b = await req.json(); if (b && typeof b === "object") return b; } catch {}
  throw new UserError("Ungültige Anfrage.");
}

export const kick = () => after(() => drain().catch(e => console.error("Warteschlange:", e)));

export function int(v, min, max, what) {
  const n = Number(v);
  if (v === null || v === "" || !Number.isInteger(n) || n < min || n > max) throw new UserError(`Ungültiger Wert: ${what}.`);
  return n;
}
