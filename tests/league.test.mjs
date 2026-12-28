import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

const example = /```javascript\n([\s\S]*?)```/.exec(fs.readFileSync(new URL("../public/bot-anleitung.md", import.meta.url), "utf8"))[1];
const variant = n => example.replace('"1.0"', `"1.${n}"`);
const spec = { league: "oneshot", company: "Anthropic", family: "Opus", model: "Opus 5.6", effort: "high" };

test("Alte Datenbank wird erweitert, beide Ranglisten bleiben getrennt", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tankbuster-"));
  // Stand vor dem Benchmark: Tabellen ohne die neuen Spalten, zwei Runden und ein hochgeladener Bot.
  const old = await PGlite.create(dir);
  await old.exec(`CREATE TABLE bots (id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name TEXT NOT NULL, author TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '',
      house BOOLEAN NOT NULL DEFAULT false, key_hash TEXT NOT NULL DEFAULT '', deleted BOOLEAN NOT NULL DEFAULT false, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
    CREATE TABLE rounds (n INTEGER PRIMARY KEY, seed INTEGER NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
    INSERT INTO rounds (n, seed) VALUES (1, 11), (2, 22);
    CREATE TABLE versions (id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, bot_id INTEGER NOT NULL REFERENCES bots(id), number INTEGER NOT NULL, label TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL, hash TEXT NOT NULL, active BOOLEAN NOT NULL DEFAULT true, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (bot_id, number));
    INSERT INTO bots (name) VALUES ('Alt');`);
  await old.query("INSERT INTO versions (bot_id, number, source, hash) VALUES (1, 1, $1, 'x')", [example]);
  await old.close();
  delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL; delete process.env.ARENA_CODE;
  process.env.PGLITE_DIR = dir;
  const { addRound, drain, getBot, getState, saveBot } = await import("../lib/arena.js");

  const first = await saveBot({ ...spec, source: variant(1) });
  assert.equal(first.name, "Opus 5.6 · Hoch");
  const second = await saveBot({ ...spec, company: "anthropic", family: "OPUS", model: "opus 5.6", source: variant(2) });
  assert.equal(second.name, "Opus 5.6 · Hoch #2");
  // Ein Bot mit Laufzeitfehler darf antreten und verliert seine Duelle.
  const broken = await saveBot({ ...spec, company: "OpenAI", family: "GPT", model: "7", effort: "default", source: 'TankArena.register({apiVersion:1,name:"K",version:"1",create:function(){return function(){throw Error("kaputt")}}});' });
  assert.equal(broken.name, "GPT 7");
  await assert.rejects(saveBot({ ...spec, source: variant(1) }), /bereits/);
  await assert.rejects(saveBot({ ...spec, effort: "viel", source: variant(3) }), /Reasoning/);
  await assert.rejects(saveBot({ ...spec, family: " ", source: variant(3) }), /Modellreihe/);
  await assert.rejects(saveBot({ name: first.name, key: first.key, source: variant(4) }), /vergeben/);

  await drain();
  const s = await getState(), names = v => v.bots.map(b => b.name).sort();
  assert.deepEqual(names(s), ["Alt", "Standardbot"]);
  assert.deepEqual(names(s.benchmark), ["GPT 7", "Opus 5.6 · Hoch", "Opus 5.6 · Hoch #2", "Standardbot"]);
  assert.deepEqual([s.rounds, s.benchmark.rounds, s.pairs.length, s.benchmark.pairs.length], [2, 1, 1, 6]);
  assert.equal(s.bots[0].duels, 20);
  assert.ok(s.benchmark.bots.every(b => b.duels === 30));
  assert.equal(s.benchmark.bots.find(b => b.name === "GPT 7").w, 0);
  assert.equal(s.benchmark.bots.find(b => b.id === second.id).company, "Anthropic");
  assert.equal(s.benchmark.bots.find(b => b.id === second.id).model, "Opus 5.6");
  assert.equal((await getBot(first.id)).matches.length, 3);

  assert.deepEqual(await addRound({ league: "oneshot" }), { round: 2 });
  const t = await getState();
  assert.deepEqual([t.queue.pending, t.benchmark.queue.pending, t.rounds, t.benchmark.rounds], [0, 6, 2, 2]);
});
