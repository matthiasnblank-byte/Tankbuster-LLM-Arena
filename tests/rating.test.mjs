import test from "node:test";
import assert from "node:assert/strict";
import { rate } from "../lib/rating.js";
import { standings } from "../lib/arena.js";

test("Reihenfolge der Spiele ist egal, besser bleibt besser", () => {
  const g = [{ a: 1, b: 2, wins_a: 8, draws: 1, wins_b: 1 }, { a: 2, b: 3, wins_a: 7, draws: 0, wins_b: 3 }, { a: 1, b: 3, wins_a: 10, draws: 0, wins_b: 0 }];
  const x = rate([1, 2, 3], g), y = rate([3, 1, 2], [...g].reverse());
  for (const id of [1, 2, 3]) assert.ok(Math.abs(x.get(id).elo - y.get(id).elo) <= 1);
  assert.ok(x.get(1).elo > x.get(2).elo && x.get(2).elo > x.get(3).elo);
});
test("Ohne Spiele 1500, 100-%-Bilanz bleibt endlich", () => {
  assert.equal(rate([1], []).get(1).elo, 1500);
  const r = rate([1, 2], [{ a: 1, b: 2, wins_a: 50, draws: 0, wins_b: 0 }]);
  assert.ok(Number.isFinite(r.get(1).elo) && r.get(1).elo < 2300);
});

test("Anzeige auf die Besten begrenzt, Wertung zählt alle", () => {
  const bots = [1, 2, 3].map(id => ({ id, vid: id, name: "B" + id, model: "M" + id, house: false }));
  const side = { duels: 10, shots: 10, hits: 5, self: 0, bank: 1, hp: 10, wins: 5, winTime: 50, faults: 0, ms: 1 };
  const game = (id, a, b, wins_a) => ({ id, a, b, wins_a, draws: 0, wins_b: 10 - wins_a, stats: { a: side, b: side }, highlight: { score: 1, i: 0 }, seed: 1, finished_at: id });
  const games = [game(1, 1, 2, 7), game(2, 1, 3, 9), game(3, 2, 3, 8)];
  const full = standings(bots, games), top = standings(bots, games, 2);
  assert.deepEqual(top.bots.map(b => b.name), ["B1", "B2"]);
  assert.deepEqual(top.hidden.map(b => [b.name, b.rank]), [["B3", 3]]);
  assert.deepEqual(top.bots, full.bots.slice(0, 2));
  for (const k of ["pairs", "recent", "highlights"]) assert.deepEqual(top[k].map(x => [x.a, x.b]), [[1, 2]], k);
  assert.deepEqual(top.models.map(m => m.model), ["M1", "M2"]);
  assert.deepEqual([full.pairs.length, full.hidden.length], [3, 0]);
});
