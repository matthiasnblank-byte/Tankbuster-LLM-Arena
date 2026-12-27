// Elo-Wertung, aber ohne Reihenfolge-Effekt: Statt nach jedem Spiel Punkte zu verschieben, wird aus
// ALLEN Duellen die Wertung berechnet, die die Ergebnisse am besten erklärt (Bradley-Terry-Modell auf
// der Elo-Skala). Wer später einsteigt, hat dadurch weder Vor- noch Nachteil.
const K = Math.LN10 / 400;
const PRIOR = 2; // zwei gedachte Remis gegen einen 1500er halten 100-%-Bilanzen endlich

export function rate(ids, games) {
  const idx = new Map(ids.map((id, i) => [id, i]));
  const r = ids.map(() => 0);
  const opp = ids.map(() => []);
  for (const g of games) {
    const a = idx.get(g.a), b = idx.get(g.b), n = g.wins_a + g.draws + g.wins_b;
    if (a === undefined || b === undefined || !n) continue;
    opp[a].push([b, n, g.wins_a + g.draws / 2]);
    opp[b].push([a, n, g.wins_b + g.draws / 2]);
  }
  const p = d => 1 / (1 + Math.exp(-d));
  let info = ids.map(() => PRIOR / 4);
  for (let round = 0; round < 500; round++) {
    let change = 0;
    for (let i = 0; i < r.length; i++) {
      const e0 = p(r[i]);
      let grad = PRIOR * (0.5 - e0), h = PRIOR * e0 * (1 - e0);
      for (const [j, n, s] of opp[i]) { const e = p(r[i] - r[j]); grad += s - n * e; h += n * e * (1 - e); }
      const step = Math.max(-1, Math.min(1, grad / h));
      r[i] += step; info[i] = h; change = Math.max(change, Math.abs(step));
    }
    if (change < 1e-6) break;
  }
  return new Map(ids.map((id, i) => [id, { elo: Math.round(1500 + r[i] / K), pm: Math.round(1 / Math.sqrt(info[i]) / K) }]));
}
