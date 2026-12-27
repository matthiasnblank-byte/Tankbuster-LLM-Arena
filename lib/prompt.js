// Baut den Text für die Zwischenablage: Auftrag, Bot-Anleitung und Quelltext der Arena in einem Stück.
const goal = name => `Schreibe mir den stärksten Bot für die Tankbuster LLM Arena, den du bauen kannst. Er heißt „${name.trim() || "DEIN BOTNAME"}“.`;
const reply = "Antworte nur mit dem vollständigen Inhalt der JS-Datei.";
export const task = name => `${goal(name)} Unten findest du die vollständige Anleitung und den HTML-Code der Arena mit der echten Spielphysik, allen Karten und zwei Beispielbots. ${reply}`;

// Die HTML-Datei enthält eine ältere Fassung der Anleitung. Sie wäre doppelt und widerspricht der aktuellen teilweise.
const slim = html => html.replace(/(<script id="guideData"[^>]*>)[\s\S]*?(<\/script>)/, "$1Es gilt die Bot-Anleitung, die zusammen mit dieser Datei übergeben wurde.$2");

export const fullPrompt = (name, guide, html) => `${task(name)}

---

${guide.trim()}

---

# HTML-Code der Arena

Das ist die lauffähige Arena als einzelne HTML-Datei. Bei Fragen zur Physik gilt dieser Code. So hilft er dir:

- **Engine** enthält Regeln, Karten und Physik. Kannst du Code ausführen, teste deinen Bot damit in vielen Duellen, bevor du antwortest: Engine.schedule(seed, 10) liefert den Spielplan und Engine.fresh(match) startet ein Duell. Engine.context(g, i) liefert ctx noch ohne Zufallsgenerator, ergänze ctx.random = Engine.rng(ctx.seed). Engine.observe(g, i) liefert s für Bot i (0 oder 1). Rufe Engine.step(g, [aktion0, aktion1]) auf, bis g.outcome gesetzt ist, und hole alle drei Schritte neue Aktionen. winner ist der Index des Siegers oder null bei Remis.
- **demoBrain** enthält die beiden Beispielbots Vektor und Orbit. Orbit spielt genauso wie der Standardbot der Rangliste. Er ist der Mindestgegner, den dein Bot deutlich schlagen soll.
- Die Rechenzeitgrenzen der Anleitung sind strenger als die in dieser Datei. Es gelten die der Anleitung.

~~~~html
${slim(html).trim()}
~~~~

---

Zur Erinnerung: ${goal(name)} ${reply}
`;
