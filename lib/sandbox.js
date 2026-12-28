// Startet engine/sandbox-child.mjs als abgeschotteten Prozess und sammelt die Ergebnisse ein.
// Schutzschichten: kein Dateizugriff außer engine/, keine Kindprozesse/Worker/Addons (--permission),
// leere Umgebung (keine Datenbank-Zugangsdaten), Speicherlimit, Zeitlimits und harter Abbruch.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { LIMITS } from "./benchmark.js";

const STALL_MS = 9000;

let engineDir;
function dir() {
  return (engineDir ??= fs.realpathSync(path.join(process.cwd(), "engine")));
}

// Höchstens vier Sandbox-Prozesse gleichzeitig je Server-Instanz.
let running = 0;
const waiting = [];
async function runChild(job, onMessage) {
  if (running >= 4) await new Promise(r => waiting.push(r));
  running++;
  try { return await spawnChild(job, onMessage); } finally { running--; waiting.shift()?.(); }
}

function spawnChild(job, onMessage) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [
      "--permission", `--allow-fs-read=${path.join(dir(), "*")}`,
      "--disallow-code-generation-from-strings", "--max-old-space-size=256", "--no-warnings",
      path.join(dir(), "sandbox-child.mjs"),
    ], { env: {}, stdio: ["pipe", "pipe", "pipe"] });
    let rest = "", err = "", actor = 0, timer;
    const arm = () => { clearTimeout(timer); timer = setTimeout(() => child.kill("SIGKILL"), STALL_MS); };
    arm();
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", chunk => {
      arm();
      const lines = (rest + chunk).split("\n");
      rest = lines.pop();
      for (const line of lines) {
        if (line[0] === "@") actor = Number(line[1]);
        else if (line) { try { onMessage(JSON.parse(line)); } catch (e) { child.kill("SIGKILL"); reject(e); } }
      }
    });
    child.stderr.on("data", d => { if (err.length < 2000) err += d; });
    child.stdin.on("error", () => {});
    child.on("error", e => { clearTimeout(timer); reject(e); });
    child.on("close", (code, signal) => { clearTimeout(timer); resolve({ ok: code === 0, signal, actor, stderr: err }); });
    child.stdin.end(JSON.stringify(job));
  });
}

export function cleanSource(raw) {
  // Sprachmodelle liefern gern Markdown-Zäune mit. Die stören nur.
  let s = String(raw ?? "").replace(/^\uFEFF/, "").trim();
  const fence = /^```[a-z]*\s*\n([\s\S]*?)\n```\s*$/i.exec(s);
  if (fence) s = fence[1].trim();
  return s + "\n";
}

export async function inspectBot(source, league = "free") {
  const { kb } = LIMITS[league];
  if (Buffer.byteLength(source) > kb * 1024) throw new Error(`Die Datei ist größer als ${kb} KiB.`);
  if (/\bimport\s*(\(|\/|["'{*]|\w+\s+from\b)/.test(source) || /^\s*export\s/m.test(source)) {
    throw new Error("import und export sind nicht erlaubt. Der Bot muss eine einzelne klassische JS-Datei sein.");
  }
  let out;
  const end = await runChild({ mode: "inspect", sources: [source] }, m => { out = m; });
  if (out?.inspect) return out.inspect;
  if (!out) console.error("Sandbox beendet ohne Ergebnis:", end.stderr);
  throw new Error(out?.error || "Der Bot ist beim Laden abgestürzt (Zeit- oder Speicherlimit).");
}

// Spielt die Duelle [from, to) des Spielplans zum Seed. Stürzt der Prozess ab, verliert der Bot,
// der gerade gerechnet hat, dieses Duell. Danach geht es mit einem frischen Prozess weiter.
// leagues bestimmt je Bot das Rechenzeit-Budget.
export async function playDuels(sources, seed, from, to, { record = false, leagues = ["free", "free"] } = {}) {
  const budgets = leagues.map(l => LIMITS[l].budget);
  const results = [];
  while (from + results.length < to) {
    const at = from + results.length;
    const end = await runChild({ mode: "duels", sources, budgets, seed, from: at, to, record }, m => results.push(m));
    if (end.ok && from + results.length >= to) break;
    // Endet der Prozess ohne Signal, liegt es an der Umgebung und nicht am Bot: nicht als Niederlage werten.
    if (!end.signal) throw new Error("Sandbox-Start fehlgeschlagen: " + end.stderr.slice(0, 300));
    const i = from + results.length;
    const faults = [null, null];
    faults[end.actor] = "Prozess abgebrochen (Speicher- oder Zeitlimit).";
    results.push({ duel: { i, map: "–", leg: i % 2, w: 1 - end.actor, reason: "Bot-Fehler", t: 0, hp: [3, 3], shots: [0, 0], hits: [0, 0], self: [0, 0], bank: [0, 0], ms: [0, 0], faults } });
  }
  return results;
}
