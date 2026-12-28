"use client";
import { useCallback, useEffect, useState } from "react";

export async function api(path, options = {}) {
  let res;
  try {
    res = await fetch(path, options.json ? { ...options, method: options.method || "POST", headers: { "Content-Type": "application/json", ...options.headers }, body: JSON.stringify(options.json) } : options);
  } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new Error("Keine Verbindung zum Server.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Der Server antwortet nicht wie erwartet. Bitte versuch es noch einmal."), { setup: data.setup });
  return data;
}

export const openGames = s => s.queue.pending + s.queue.running;

// Lädt den Arena-Stand und hält ihn aktuell. Solange Spiele offen sind, stößt jeder offene Browser die Warteschlange mit an.
export function useArena() {
  const [state, setState] = useState(null), [error, setError] = useState(null);
  const refresh = useCallback(async () => {
    try { const s = await api("/api/state"); setState(s); setError(null); return s; } catch (e) { setError(e); return null; }
  }, []);
  useEffect(() => {
    let timer, stop = false, lastKick = 0;
    const loop = async () => {
      let wait = 60_000;
      if (!document.hidden) {
        const s = await refresh();
        if (s && openGames(s) + openGames(s.benchmark) > 0) {
          wait = 3000;
          if (Date.now() - lastKick > 15_000) { lastKick = Date.now(); fetch("/api/work", { method: "POST" }).catch(() => {}); }
        }
      }
      if (!stop) timer = setTimeout(loop, wait);
    };
    const wake = () => { if (!document.hidden) { clearTimeout(timer); loop(); } };
    loop();
    document.addEventListener("visibilitychange", wake);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener("visibilitychange", wake); };
  }, [refresh]);
  return { state, error, refresh };
}

// Besitzer-Schlüssel liegen nur in diesem Browser.
const STORE = "tankbuster-keys";
export const keys = {
  all() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } },
  get(id) { return this.all()[id]?.key || ""; },
  byName(name) { return Object.values(this.all()).find(k => k.name.toLowerCase() === name.toLowerCase())?.key || ""; },
  set(id, name, key) { try { localStorage.setItem(STORE, JSON.stringify({ ...this.all(), [id]: { name, key } })); } catch {} },
  remove(id) { const a = this.all(); delete a[id]; try { localStorage.setItem(STORE, JSON.stringify(a)); } catch {} },
};

export const replayUrl = (a, b, seed, duel) => `/arena?a=${a}&b=${b}&seed=${seed}&duel=${duel + 1}`;
export const num = n => n.toLocaleString("de-DE");
export const pct = v => Math.round(v * 100) + " %";
export const count = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;

export function CopyButton({ text, children, className = "btn", disabled }) {
  const [note, setNote] = useState("");
  return (
    <button type="button" className={className} disabled={disabled} aria-live="polite" onClick={async () => {
      // Eine Funktion muss sofort Text liefern: Safari erlaubt das Kopieren nur direkt beim Klick.
      const value = typeof text === "function" ? text() : text;
      let ok = true;
      try { await navigator.clipboard.writeText(value); }
      catch {
        const t = document.createElement("textarea"); t.value = value; document.body.append(t); t.select();
        ok = document.execCommand("copy"); t.remove();
      }
      setNote(ok ? "Kopiert" : "Kopieren nicht möglich"); setTimeout(() => setNote(""), 2000);
    }}>{note || children}</button>
  );
}

export function Problem({ error }) {
  if (!error) return null;
  if (!error.setup) return <p className="notice" role="alert">{error.message}</p>;
  return (
    <section className="panel pad setup" role="alert">
      <h2>Fast fertig: Es fehlt nur noch die Datenbank</h2>
      <ol>
        <li>Öffne dein Projekt auf vercel.com und wähle oben <b>Storage</b>.</li>
        <li>Klicke auf <b>Create Database</b>, wähle <b>Neon</b> (Postgres) und verbinde sie mit diesem Projekt.</li>
        <li>Starte unter <b>Deployments</b> einen <b>Redeploy</b>. Tabellen und Standardbot legt die Arena selbst an.</li>
      </ol>
    </section>
  );
}
