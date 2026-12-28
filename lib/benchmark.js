// Angaben zu One-Shot-Bots. Wird von Server und Browser genutzt.
// Grenzen je Rangliste: Prozessorzeit pro Bot und Duell in ms, Dateigröße in KiB, Warnschwelle in ms pro Zug.
export const LIMITS = { free: { budget: 5000, kb: 512, warn: 8 }, oneshot: { budget: 3000, kb: 100, warn: 5 } };
export const msPerMove = l => LIMITS[l].budget / 450; // ein Duell hat bis zu 450 Entscheidungen

export const EFFORTS = [["default", "Standard"], ["none", "Ohne"], ["low", "Niedrig"], ["medium", "Mittel"], ["high", "Hoch"], ["xhigh", "Sehr hoch"], ["max", "Maximal"]];
export const effortLabel = id => EFFORTS.find(e => e[0] === id)?.[1] ?? "";

// Nur Vorschläge: Jedes Feld nimmt auch neue Namen an.
export const COMPANIES = { Anthropic: ["Opus", "Sonnet", "Haiku", "Fable"], OpenAI: ["GPT"], Google: ["Gemini Pro", "Gemini Flash"], xAI: ["Grok"], DeepSeek: ["DeepSeek"], Mistral: ["Mistral"], Meta: ["Llama"], Alibaba: ["Qwen"], "Moonshot AI": ["Kimi"] };

// „opus“ und „Opus“ sollen im Vergleich als dieselbe Gruppe zählen: Die zuerst bekannte Schreibweise gewinnt.
export const canonical = (value, known) => known.find(k => k.toLowerCase() === value.toLowerCase()) ?? value;

// Anzeigename aus Modell und Reasoning. Ein zweiter Versuch derselben Kombination bekommt eine Nummer.
export function botName({ family, model, effort }, taken) {
  const full = /\p{L}/u.test(model) ? model : `${family} ${model}`;
  const base = effort === "default" ? full : `${full} · ${effortLabel(effort)}`;
  const used = new Set(taken.map(t => t.toLowerCase()));
  let name = base;
  for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base} #${i}`;
  return name;
}

// Fasst die Bots einer Rangliste nach einem Feld zusammen, stärkste Gruppe zuerst.
export function groupBots(bots, field) {
  const groups = new Map();
  for (const b of bots) {
    if (b.house || !b.duels) continue;
    // Gleiche Modellnamen verschiedener Firmen bleiben getrennt.
    const value = field === "effort" ? effortLabel(b.effort) : b[field], key = (field === "company" || field === "effort" ? "" : b.company + "|") + value.toLowerCase();
    const g = groups.get(key) ?? { key, label: value, company: b.company, bots: 0, sum: 0, best: null };
    g.bots++; g.sum += b.elo;
    if (!g.best || b.elo > g.best.elo) g.best = b;
    groups.set(key, g);
  }
  return [...groups.values()].map(({ sum, ...g }) => ({ ...g, avg: Math.round(sum / g.bots) })).sort((x, y) => y.avg - x.avg);
}
