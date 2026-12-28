// Läuft in einem eigenen Node-Prozess mit --permission und leerer Umgebung (siehe lib/sandbox.js).
// Jeder Bot bekommt pro Duell einen frischen V8-Kontext ohne process, fetch, Timer oder Module.
// Protokoll: Auftrag als JSON über stdin, Antworten zeilenweise über stdout.
//   "@0" / "@1"  gleich rechnet Bot A bzw. B (damit ein Absturz zugeordnet werden kann)
//   {...}        Ergebnis
import vm from "node:vm";
import fs from "node:fs";
import * as Engine from "./engine.mjs";

const LIMITS = { load: 2000, decision: 1500 };
// Gezählt wird Prozessorzeit: Ist der Server ausgelastet, soll das keinen Bot Duelle kosten.
// Nur falls ein Duell doppelt so lange dauert wie das Budget, bricht es zum Schutz des Servers ab.
const cpu = process.threadCpuUsage ? () => { const u = process.threadCpuUsage(); return (u.user + u.system) / 1000; } : () => performance.now();


function write(line) {
  const buf = Buffer.from(line + "\n");
  let off = 0;
  while (off < buf.length) {
    try { off += fs.writeSync(1, buf, off); } catch (e) { if (e.code !== "EAGAIN") throw e; }
  }
}

// Dieser Code läuft IM Bot-Kontext. Nach außen gehen nur Zeichenketten.
const PRELUDE = `"use strict";
const {__inspect, __init, __act} = (() => {
  const parse = JSON.parse, str = JSON.stringify, finite = Number.isFinite, RealDate = Date;
  let reg = null, decide = null, clock = 0;
  const guard = fn => arg => {
    try { return str({ok: true, value: fn(arg)}); }
    catch (e) { let m = "Unbekannter Fehler"; try { m = String((e && e.message) || e).slice(0, 200); const l = /bot\\.js:(\\d+)/.exec(String(e && e.stack)); if (l) m += " (Zeile " + l[1] + ")"; } catch {} return str({ok: false, message: m}); }
  };
  // Simulierte Uhr: deterministisch, läuft pro Abfrage minimal weiter.
  const now = () => (clock += 0.05);
  globalThis.Date = class Date extends RealDate { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return Math.floor(now()); } };
  globalThis.performance = Object.freeze({now});
  const noop = () => {};
  globalThis.console = Object.freeze({log: noop, info: noop, warn: noop, error: noop, debug: noop});
  globalThis.self = globalThis;
  delete globalThis.SharedArrayBuffer; delete globalThis.Atomics; delete globalThis.WebAssembly;
  globalThis.TankArena = Object.freeze({register(p) {
    if (reg) throw Error("Nur ein Bot darf sich pro Datei registrieren.");
    if (!p || p.apiVersion !== 1) throw Error("apiVersion muss 1 sein.");
    if (typeof p.name !== "string" || !p.name.trim() || p.name.trim().length > 48) throw Error("Der Bot-Name muss 1 bis 48 Zeichen haben.");
    if (typeof p.version !== "string" || !p.version.trim() || p.version.length > 32) throw Error("version muss eine Zeichenkette mit 1 bis 32 Zeichen sein.");
    if (typeof p.create !== "function") throw Error("Die Funktion create(ctx) fehlt.");
    reg = {name: p.name.trim(), version: p.version.trim(), create: p.create};
  }});
  const need = () => { if (!reg) throw Error("TankArena.register(...) fehlt."); return reg; };
  const rng = ${Engine.rng.toString()};
  return {
    __inspect: guard(() => { const r = need(); return {name: r.name, version: r.version}; }),
    __init: guard(json => {
      const ctx = parse(json); ctx.random = rng(ctx.seed); Math.random = ctx.random;
      decide = need().create(ctx);
      if (typeof decide !== "function") throw Error("create(ctx) muss eine Entscheidungsfunktion zurückgeben.");
      return true;
    }),
    __act: guard(json => {
      const s = parse(json); clock = s.time * 1000;
      const a = decide(s), lim = 1 + 1e-6;
      if (!a || !a.move || !finite(a.move.x) || !finite(a.move.y) || Math.abs(a.move.x) > lim || Math.abs(a.move.y) > lim || !finite(a.aim) || typeof a.fire !== "boolean")
        throw Error("Ungültige Aktion. Erwartet werden move.x und move.y in [-1, 1], ein endlicher Winkel aim und ein boolesches fire.");
      return {move: {x: a.move.x, y: a.move.y}, aim: a.aim, fire: a.fire};
    })
  };
})();`;

class Bot {
  constructor(index, source, budget) {
    this.index = index;
    this.budget = budget;
    this.spent = this.wall = 0;
    this.calls = 0;
    this.ctx = vm.createContext(vm.constants.DONT_CONTEXTIFY, {
      microtaskMode: "afterEvaluate", codeGeneration: { strings: false, wasm: false },
    });
    vm.runInContext(PRELUDE, this.ctx, { filename: "arena.js" });
    write("@" + index);
    this.run(source, LIMITS.load, "Laden", "bot.js");
  }
  run(code, timeout, what, filename = "arena.js") {
    const t = cpu(), w = performance.now();
    try {
      return vm.runInContext(code, this.ctx, { timeout: Math.max(1, Math.ceil(timeout)), filename });
    } catch (e) {
      if (e?.code === "ERR_SCRIPT_EXECUTION_TIMEOUT") throw Error(`Zeitlimit überschritten (${what}).`);
      const line = /bot\.js:(\d+)/.exec(String(e?.stack || ""))?.[1];
      throw Error((String(e?.message ?? e) + (line ? ` (Zeile ${line})` : "")).slice(0, 230));
    } finally {
      this.spent += cpu() - t; this.wall += performance.now() - w;
    }
  }
  call(fn, data, timeout, what) {
    write("@" + this.index);
    const out = this.run(`${fn}(${JSON.stringify(JSON.stringify(data ?? null))})`, timeout, what);
    if (typeof out !== "string") throw Error("Ungültige Antwort des Bots.");
    const r = JSON.parse(out);
    if (!r.ok) throw Error(String(r.message));
    return r.value;
  }
  init(ctx) { this.call("__init", ctx, LIMITS.load, "create"); this.spent = this.wall = 0; }
  act(view) {
    const left = Math.min(this.budget - this.spent, 2 * this.budget - this.wall);
    if (left <= 0) throw Error(`Rechenzeit-Budget von ${this.budget / 1000} s pro Duell verbraucht.`);
    this.calls++;
    const a = this.call("__act", view, LIMITS.decision, "Entscheidung");
    // Zweite Prüfung außerhalb des Bot-Kontexts.
    const c = v => Math.max(-1, Math.min(1, Number(v)));
    const action = { move: { x: c(a?.move?.x), y: c(a?.move?.y) }, aim: Number(a?.aim), fire: a?.fire === true };
    if (![action.move.x, action.move.y, action.aim].every(Number.isFinite)) throw Error("Ungültige Aktion.");
    return action;
  }
}

function playDuel(match, index, { sources, budgets, record }) {
  const g = Engine.fresh(match);
  const faults = [null, null], bots = [null, null];
  const each = fn => [0, 1].map(i => { try { return fn(i); } catch (e) { faults[i] = e.message; return null; } });
  const frames = record ? [Engine.encodeFrame(g)] : null, events = record ? [] : null;

  each(i => { bots[i] = new Bot(i, sources[i], budgets[i]); bots[i].init(Engine.context(g, i)); });
  let actions = null;
  const stride = Engine.rules.hz / Engine.rules.decisionHz;
  while (!g.outcome && !faults[0] && !faults[1]) {
    if (g.tick % stride === 0) {
      actions = each(i => bots[i].act(Engine.observe(g, i)));
      if (faults[0] || faults[1]) break;
    }
    const tick = g.tick;
    Engine.step(g, actions);
    if (record) {
      frames.push(Engine.encodeFrame(g));
      for (const e of g.effects) if (e.tick === tick) events.push([tick, e.kind === "hit" ? 1 : 0, Math.round(e.x * 10), Math.round(e.y * 10), e.owner]);
      g.tanks.forEach((t, i) => { if (t.lastShot === tick) events.push([tick, 2, Math.round(t.x * 10), Math.round(t.y * 10), i]); });
    }
  }
  const failed = faults[0] || faults[1];
  const outcome = failed
    ? { winner: faults[0] && faults[1] ? null : faults[0] ? 1 : 0, reason: "Bot-Fehler" }
    : g.outcome;
  const pick = k => g.tanks.map(t => t[k]);
  const duel = {
    i: index, map: match.arena.name, leg: match.leg, w: outcome.winner, reason: outcome.reason,
    t: Number((g.tick / Engine.rules.hz).toFixed(1)), hp: pick("hp"), shots: pick("shots"), hits: pick("hits"),
    self: pick("selfHits"), bank: pick("bankHits"), faults: failed ? faults : undefined,
    ms: bots.map(b => (b?.calls ? Number((b.spent / b.calls).toFixed(2)) : 0)),
  };
  return record ? { duel, replay: { walls: match.arena.walls, starts: match.starts, seed: match.seed, map: match.arena.name, frames, events } } : { duel };
}

const job = JSON.parse(fs.readFileSync(0, "utf8"));
if (job.mode === "inspect") {
  try { write(JSON.stringify({ inspect: new Bot(0, job.sources[0]).call("__inspect", null, LIMITS.load, "Laden") })); }
  catch (e) { write(JSON.stringify({ error: e.message })); }
} else {
  const plan = Engine.schedule(job.seed, job.to);
  for (let i = job.from; i < job.to; i++) write(JSON.stringify(playDuel(plan[i], i, job)));
}
process.exit(0);
