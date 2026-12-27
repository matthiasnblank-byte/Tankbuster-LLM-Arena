import test from "node:test";
import assert from "node:assert/strict";
import { rate } from "../lib/rating.js";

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
