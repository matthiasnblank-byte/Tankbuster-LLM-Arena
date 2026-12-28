import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { benchmarkPrompt, fullPrompt } from "../lib/prompt.js";

const read = p => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
const text = fullPrompt("Testname", read("public/bot-anleitung.md"), read("public/offline-arena.html"));

test("Kopierter Auftrag enthält Name, Anleitung und Arena je einmal", () => {
  assert.match(text, /Er heißt „Testname“/);
  assert.equal(text.split("### Statischer Kontext ctx").length, 2);
  assert.equal(text.split("const Engine = (() => {").length, 2);
  assert.match(text, /<\/html>\n~~~~/);
});

test("Mit dem kopierten Arena-Code lässt sich ein Bot wie beschrieben testen", () => {
  const code = text.slice(text.indexOf("const Engine = (() => {"), text.indexOf("const demoSlots="));
  const { Engine, demoBrain } = new Function(code + ";return {Engine,demoBrain};")();
  const example = /```javascript\n([\s\S]*?)```/.exec(text)[1];
  let bot; new Function("TankArena", example)({ register: p => { bot = p; } });
  const results = Engine.schedule(42, 10).map(match => {
    const g = Engine.fresh(match), ctx = i => { const c = Engine.context(g, i); c.random = Engine.rng(c.seed); return c; };
    const acts = [bot.create(ctx(0)), demoBrain(ctx(1), "orbit")];
    let a;
    while (!g.outcome) { if (g.tick % 3 === 0) a = acts.map((f, i) => f(Engine.observe(g, i))); Engine.step(g, a); }
    return g.outcome.winner;
  });
  assert.equal(results.length, 10);
  assert.ok(results.every(w => w === 0 || w === 1 || w === null));
});

test("Benchmark-Auftrag enthält alle Regeln und dieselben Unterlagen", () => {
  const b = benchmarkPrompt(read("public/bot-anleitung.md"), read("public/offline-arena.html"));
  for (const part of ["Kein Internet", "Systemprompt", "Keine anderen Chats", "Unteragenten", "2 Millisekunden je Entscheidung", "3 Sekunden Prozessorzeit", "höchstens 100 KiB", "### Statischer Kontext ctx", "const Engine = (() => {"]) assert.ok(b.includes(part), part);
  assert.ok(!b.includes("DEIN BOTNAME"));
});
