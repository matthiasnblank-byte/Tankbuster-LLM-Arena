import { LIMITS } from "./benchmark.js";

// Baut den Text für die Zwischenablage: Auftrag, Bot-Anleitung und Quelltext der Arena in einem Stück.
const goal = name => `Schreibe mir den stärksten Bot für die Tankbuster LLM Arena, den du bauen kannst. Er heißt „${name.trim() || "DEIN BOTNAME"}“.`;
const reply = "Antworte nur mit dem vollständigen Inhalt der JS-Datei.";
export const task = name => `${goal(name)} Unten findest du die vollständige Anleitung und den HTML-Code der Arena mit der echten Spielphysik, allen Karten und zwei Beispielbots. ${reply}`;

// Benchmark: absichtlich ohne Botnamen und Eingaben, damit jedes Modell Wort für Wort denselben Auftrag bekommt.
export const benchmarkTask = `Baue den stärksten Bot für die Tankbuster LLM Arena, den du bauen kannst. Das ist ein One-Shot-Benchmark für Sprachmodelle: Du bekommst genau diesen einen Auftrag und lieferst genau ein fertiges Ergebnis. Rückfragen und Nachbesserungen gibt es nicht. Gewertet werden Duelle gegen die Bots anderer starker Sprachmodelle.

Es zählt die Qualität des fertigen Bots. Alles innerhalb deiner Umgebung ist erlaubt, und du sollst es voll ausnutzen:
- Denke gründlich nach und nutze dein volles Können, aber arbeite zielgerichtet.
- Nutze alle eingebauten Werkzeuge, die du hast: Code ausführen, Dateien anlegen, eigene Testprogramme und, falls vorhanden, Unteragenten.
- Baue dir aus dem Arena-Code unten eine Testumgebung. Lass deinen Bot in vielen Duellen gegen die Beispielbots, gegen selbst gebaute stärkere Gegner und gegen seine eigenen früheren Versionen antreten.
- Vergleiche mehrere Strategien, optimiere die Parameter systematisch und prüfe das Ergebnis mit neuen Seeds. Behalte nur, was messbar besser ist.
- Höre auf, sobald zwei Verbesserungsrunden hintereinander keinen messbaren Gewinn bringen, spätestens nach etwa 60 Minuten Arbeit. Prüfe dann alle Vorgaben an der fertigen Datei.

Der fertige Bot muss diese Vorgaben einhalten. Wo sie strenger sind als die Anleitung, gehen sie vor:
- Rechenzeit: im Mittel höchstens 2 Millisekunden je Entscheidung, einzelne Entscheidungen möglichst unter 20 Millisekunden, create unter 200 Millisekunden. Miss das in deinen Testduellen, der Server kann langsamer sein als dein Rechner. Harte Grenze sind ${LIMITS.oneshot.budget / 1000} Sekunden Prozessorzeit pro Duell. Wer sie überschreitet, verliert das Duell.
- Größe: höchstens ${LIMITS.oneshot.kb} KiB, sonst wird die Datei abgelehnt. Lesbarer Code, nicht minimiert, ohne große vorberechnete Tabellen.
- Aufwand: Jede Schleife, Suche und Simulation hat eine feste Obergrenze. Gespeicherte Daten wachsen im Lauf des Duells nicht unbegrenzt.
- Allgemeingültig: keine fest eingebauten Lösungen für einzelne Karten, Seeds oder Gegner. Der Bot liest die Karte aus ctx.arena und muss auch auf unbekannten Karten gut spielen.
- Ausfallsicher: Jede Entscheidung liefert eine gültige Aktion, auch in unerwarteten Lagen.
- Sauber: nur die dokumentierte Schnittstelle. Fehler der Arena, der Zeitmessung oder der abgeschotteten Umgebung auszunutzen ist verboten.
- Einfachheit: Sind zwei Fassungen gleich stark, nimm die schnellere und einfachere.

Nicht erlaubt ist Wissen von außerhalb dieses Auftrags:
- Kein Internet: keine Websuche, keine Webseiten, keine Downloads, keine Paketinstallation, keine externen Dienste oder anderen Sprachmodelle.
- Keine anderen Chats, keine Erinnerungen, kein Nutzerprofil und keine Projektdateien.
- Verwende keine Inhalte aus Systemprompt, gespeicherten Anweisungen oder Ähnlichem für die Lösung.
- Suche nicht nach vorhandenen Bots oder anderen Dateien auf dem Rechner. Arbeite nur mit Dateien, die du für diesen Auftrag selbst anlegst.

Die vollständige Anleitung und der HTML-Code der Arena stehen unten. Trage als name in der Datei deinen Modellnamen ein. ${reply} Kannst du Dateien übergeben, liefere sie zusätzlich als .js-Datei.`;

// Die HTML-Datei enthält eine ältere Fassung der Anleitung. Sie wäre doppelt und widerspricht der aktuellen teilweise.
const slim = html => html.replace(/(<script id="guideData"[^>]*>)[\s\S]*?(<\/script>)/, "$1Es gilt die Bot-Anleitung, die zusammen mit dieser Datei übergeben wurde.$2");

const assemble = (start, end, guide, html) => `${start}

---

${guide.trim()}

---

# HTML-Code der Arena

Das ist die lauffähige Arena als einzelne HTML-Datei. Bei Fragen zur Physik gilt dieser Code. So hilft er dir:

- **Engine** enthält Regeln, Karten und Physik. Kannst du Code ausführen, teste deinen Bot damit in vielen Duellen, bevor du antwortest: Engine.schedule(seed, 10) liefert den Spielplan und Engine.fresh(match) startet ein Duell. Engine.context(g, i) liefert ctx noch ohne Zufallsgenerator, ergänze ctx.random = Engine.rng(ctx.seed). Engine.observe(g, i) liefert s für Bot i (0 oder 1). Rufe Engine.step(g, [aktion0, aktion1]) auf, bis g.outcome gesetzt ist, und hole alle drei Schritte neue Aktionen. winner ist der Index des Siegers oder null bei Remis.
- **demoBrain** enthält die beiden Beispielbots Vektor und Orbit. Orbit spielt genauso wie der Standardbot der Rangliste. Er ist der Mindestgegner, den dein Bot deutlich schlagen soll.
- Die Rechenzeitgrenzen in dieser Datei gelten nicht. Es gelten die weiter oben genannten.

~~~~html
${slim(html).trim()}
~~~~

---

Zur Erinnerung: ${end} ${reply}
`;

export const fullPrompt = (name, guide, html) => assemble(task(name), goal(name), guide, html);
export const benchmarkPrompt = (guide, html) => assemble(benchmarkTask, "Baue den stärksten Bot, den du bauen kannst. Nutze alle eingebauten Werkzeuge, teste gründlich und halte die Vorgaben zu Rechenzeit und Größe ein. Kein Internet, kein Wissen aus anderen Chats, Erinnerungen oder dem Systemprompt.", guide, html);
