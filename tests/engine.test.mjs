import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as Engine from "../engine/engine.mjs";
import { playDuels, inspectBot, cleanSource } from "../lib/sandbox.js";

const read = p => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
const standard = read("bots/Standardbot.js");
// Das Beispiel aus der Anleitung ist zugleich der einfache Testgegner und muss deshalb immer funktionieren.
const example = /```javascript\n([\s\S]*?)```/.exec(read("public/bot-anleitung.md"))[1];
const wrap = body => `TankArena.register({apiVersion:1,name:"T",version:"1",create:function(ctx){${body}}});`;
const idle = "return {move:{x:0,y:0},aim:0,fire:false};";

test("Physik ist identisch zur Offline-Arena", () => {
  const html = fs.readFileSync(new URL("../public/offline-arena.html", import.meta.url), "utf8");
  const src = html.slice(html.indexOf("const Engine = (() => {"), html.indexOf("function demoBrain("));
  const Original = new Function(src.replace(/"use strict";\s*$/, "") + ";return Engine;")();
  const run = E => E.schedule(4711, 10).map(m => {
    const g = E.fresh(m), r = E.rng(m.seed); let a;
    while (!g.outcome) {
      if (g.tick % 3 === 0) a = [0, 1].map(() => ({ move: { x: r() * 2 - 1, y: r() * 2 - 1 }, aim: r() * 6.28, fire: r() < 0.7 }));
      E.step(g, a);
    }
    return [g.tick, g.outcome, g.tanks.map(({ bankHits, ...t }) => t)];
  });
  assert.deepEqual(run(Engine), run(Original));
});

test("Duelle sind deterministisch und in Teilstücken identisch", async () => {
  const src = [example, standard];
  const strip = rs => rs.map(({ duel: { ms, ...d } }) => d);
  const all = strip(await playDuels(src, 7, 0, 4));
  const parts = strip([...(await playDuels(src, 7, 0, 1)), ...(await playDuels(src, 7, 1, 4))]);
  assert.deepEqual(all, parts);
  const [{ duel, replay }] = await playDuels(src, 7, 2, 3, { record: true });
  assert.equal(duel.t, all[2].t);
  assert.ok(Math.abs((replay.frames.length - 1) / 30 - duel.t) < 0.06);
  assert.deepEqual([replay.frames.at(-1)[4], replay.frames.at(-1)[9]], duel.hp);
});

test("Markdown-Zaun wird entfernt, Metadaten gelesen", async () => {
  assert.deepEqual(await inspectBot(cleanSource("```js\n" + example + "\n```")), { name: "Beispiel", version: "1.0" });
});

test("Fehlerhafte Dateien liefern verständliche Meldungen", async () => {
  await assert.rejects(inspectBot("const a = ;"), /Zeile 1/);
  const [{ duel }] = await playDuels([wrap("return function(s){\n\n return gibtsnicht; }"), example], 1, 0, 1);
  assert.match(duel.faults[0], /gibtsnicht is not defined \(Zeile 3\)/);
  await assert.rejects(inspectBot("1+1"), /register/);
  await assert.rejects(inspectBot("while(true){}"), /Zeitlimit/);
  await assert.rejects(inspectBot("import('node:fs')"), /import/);
});

test("Endlosschleife, falsche Aktion und Speicherbombe verlieren nur das Duell", async () => {
  for (const [body, re] of [
    ["return function(s){ if(s.tick>30) while(true){} " + idle + "}", /Zeitlimit/],
    ["return function(s){ return {move:{x:5,y:0},aim:0,fire:false}; }", /Ungültige Aktion/],
    ["return function(s){ const a=[]; for(;;) a.push(new Array(1e5).fill(s.tick)); }", /Prozess abgebrochen|Zeitlimit/],
    ["return function(s){ (function f(){ Promise.resolve().then(f); })(); " + idle + " }", /Zeitlimit|abgebrochen/],
  ]) {
    const [{ duel }] = await playDuels([example, wrap(body)], 1, 0, 1);
    assert.equal(duel.w, 0, body);
    assert.match(duel.faults[1], re);
    assert.equal(duel.faults[0], null);
  }
});

test("Benchmark-Bots haben ein kleineres Rechenzeit-Budget und Größenlimit", async () => {
  // Der zweite Bot rechnet absichtlich zu lange.
  const probe = async n => (await playDuels([wrap(`return function(s){ let x=0; for(let i=0;i<${n};i++) x+=Math.sqrt(i); return {move:{x:0,y:0},aim:x*0,fire:false}; }`), wrap(idle.replace("return", "return function(){return") + "}")], 1, 0, 1, { leagues: ["oneshot", "free"] }))[0].duel;
  const quick = await probe(1000);
  assert.equal(quick.faults, undefined);
  const slow = await probe(3e7);
  assert.match(slow.faults[0], /Budget von 3 s/);
  const big = example + "// " + "x".repeat(110 * 1024);
  await assert.rejects(inspectBot(big, "oneshot"), /100 KiB/);
  assert.equal((await inspectBot(big)).name, "Beispiel");
});

test("Bots erreichen weder Prozess noch Netzwerk noch Umgebung", async () => {
  const probe = `
    const bad = [];
    for (const k of ["process","require","fetch","setTimeout","XMLHttpRequest","WebAssembly","SharedArrayBuffer","module","Buffer"])
      if (typeof globalThis[k] !== "undefined") bad.push(k);
    try { this.constructor.constructor("return process")(); bad.push("ctor"); } catch (e) {}
    try { TankArena.register.constructor("return process")(); bad.push("ctor2"); } catch (e) {}
    if (bad.length) throw Error("LECK " + bad.join());
    return function(s){ ${idle} }`;
  const [{ duel }] = await playDuels([wrap(probe), example], 1, 0, 1);
  assert.equal(duel.faults, undefined);
});

test("Selbst nach einem Kontext-Ausbruch bleiben Dateien, Prozesse und Umgebung zu", async () => {
  // import() liefert einen Fehler aus dem äußeren Realm. Beim Hochladen ist es verboten, hier wird es absichtlich ausprobiert.
  const probe = `
    globalThis.found = "nichts";
    import("node:fs").catch(e => {
      try {
        const P = e.constructor.constructor("return process")();
        globalThis.found = "process";
        globalThis.found = "env:" + Object.keys(P.env).join();
        P.getBuiltinModule("node:fs").readFileSync("/etc/hosts");
        globalThis.found = "fs";
      } catch (err) { globalThis.found += "|" + err.message; }
    });
    let n = 0;
    return function(s){ if (n++ === 3) throw Error("FUND " + globalThis.found); ${idle} }`;
  const [{ duel }] = await playDuels([wrap(probe), example], 1, 0, 1);
  assert.match(duel.faults[0], /FUND nichts/);
});
