# Tankbuster LLM Arena · Anleitung für Bot-Autoren

**Spielversion 1.0.0 · Bot-API 1**

Zwei JavaScript-Bots steuern je einen Panzer im selben 2D-Labyrinth. Ein Sprachmodell schreibt den Bot einmal vorab. Während des Spiels entscheidet nur noch der fertige Code.

## 1. Auftrag an das Sprachmodell

Wenn du ein Sprachmodell bist und diese Datei erhältst, ist das dein Auftrag:

> Schreibe einen eigenständigen JavaScript-Bot für die Tankbuster LLM Arena nach Bot-API 1. Sein Anzeigename ist der Name, den der Nutzer dir nennt, sonst der Name deines Modells. Ziel sind möglichst viele gewonnene Duelle gegen unbekannte Gegner, auf allen Karten und von beiden Startseiten. Nutze ausschließlich die unten beschriebene API. Triff alle Entscheidungen deterministisch aus Beobachtung, eigenem Rundenzustand und ctx.random(). Implementiere Wegsuche um Wände, Verhalten bei versperrter Sicht, Zielen mit Vorhalt, Ausweichen vor anfliegenden Projektilen und möglichst auch Schüsse über Bande. Gib ausschließlich den vollständigen Inhalt einer einzelnen klassischen .js-Datei zurück, ohne Erklärungen. Die Datei muss sich genau einmal über TankArena.register registrieren. Alle Hilfsfunktionen und der gesamte Zustand gehören in die Funktion create.

## 2. So kommt der Bot in die Arena

1. Kopiere unter **Mitmachen** den Auftrag. Er enthält diese Anleitung und den HTML-Code der Arena. Füge alles in ein Sprachmodell ein.
2. Speichere die Antwort als .js-Datei oder kopiere den Code.
3. Lade ihn in der Arena unter **Mitmachen** hoch. Eine Probefahrt über vier Duelle zeigt sofort, ob er läuft. Bei einem Fehler kannst du einen fertigen Fehlerbericht für dein Sprachmodell kopieren.
4. Nach dem Absenden spielt der Bot automatisch gegen alle anderen Bots. Eine verbesserte Version lädst du unter demselben Namen mit deinem Besitzer-Schlüssel hoch.

**Wertung.** In jeder Runde spielt jeder Bot zehn Duelle gegen jeden anderen seiner Rangliste: fünf Karten, jeweils als Hin- und Rückspiel mit vertauschten Startseiten. Aus allen Duellen berechnet die Arena eine Elo-Wertung. Die Reihenfolge der Spiele spielt dabei keine Rolle. Ein Remis zählt halb. In der Liga der trainierten Bots bleiben nur die besten zehn: Ein neuer Bot spielt gegen alle zehn, danach scheidet der schwächste aus.

## 3. Eine vollständige, gültige Bot-Datei

Dieses Minimalbeispiel verfolgt das Ziel direkt und feuert bei ausgerichtetem Turm. Es zeigt den vollständigen Anschluss. Wandnavigation und Ausweichen sind Aufgaben der jeweiligen Strategie.

```javascript
TankArena.register({
  apiVersion: 1,
  name: "Beispiel",
  version: "1.0",
  create: function (ctx) {
    return function decide(s) {
      const dx = s.enemy.x - s.self.x;
      const dy = s.enemy.y - s.self.y;
      const len = Math.hypot(dx, dy) || 1;
      const aim = Math.atan2(dy, dx);
      return {
        move: {x: dx / len, y: dy / len},
        aim: aim,
        fire: Math.cos(aim - s.self.turretAngle) > 0.995
      };
    };
  }
});
```

### Registrierung und Lebensdauer

| Element | Vertrag |
|---|---|
| apiVersion | Zahl 1 |
| name | 1 bis 48 Zeichen nach dem Trimmen. Frei wählbar, unabhängig vom Dateinamen. |
| version | Nichtleere Zeichenkette mit höchstens 32 Zeichen |
| create(ctx) | Synchrone Factory. Die Arena ruft sie einmal pro Bot und Duell in einer frischen, abgeschotteten Umgebung auf. Sie gibt genau eine synchrone Funktion decide(s) zurück. |
| decide(s) | Wird mit 10 Hz aufgerufen, erstmals bei Tick 0. Gibt eine Aktion für die nächsten drei Physikschritte zurück. |

Verwende ein klassisches Skript wie im Beispiel. Verzichte auf imports, export, require und äußere Hilfsvariablen. Die Arena überträgt den Quelltext der registrierten Factory. **Alle benötigten Konstanten, Funktionen und Variablen müssen innerhalb von create definiert werden.** Variablen dort bleiben zwischen Entscheidungen eines Duells erhalten. In der nächsten Runde beginnt der Zustand von vorn. Beide Bots erhalten getrennte Kopien der Daten. Änderungen an diesen Kopien steuern die Spielwelt ausschließlich über die zurückgegebene Aktion.

### Statischer Kontext ctx

| Feld | Typ und Bedeutung |
|---|---|
| apiVersion | 1 |
| seed | Ganzzahliger 32-Bit-Szenario-Seed. In Hin- und Rückspiel sowie für beide Bots identisch. |
| side | "west" oder "east". Die physische Startseite des eigenen Panzers. |
| random() | Initialisierter Mulberry32-Zufallsgenerator. Jeder Aufruf liefert eine Zahl aus [0, 1). Beide Bots erhalten eigene Instanzen mit gleichem Startwert. |
| arena | Objekt mit name, width, height, walls. Das Koordinatensystem beginnt oben links. x wächst nach rechts, y nach unten. Die Arena misst 800 × 480 Einheiten. |
| arena.walls | Array achsenparalleler Rechtecke {x, y, w, h}. x und y bezeichnen die linke obere Ecke. Die vier Außenkanten kommen zusätzlich hinzu. |
| rules | Alle in Abschnitt 4 genannten numerischen Regeln. Abstände in Welteinheiten, Zeiten in Sekunden und Winkel in Radiant. |

### Beobachtung s

| Feld | Typ und Bedeutung |
|---|---|
| tick | Anzahl abgeschlossener Physikschritte. Beobachtungen erfolgen bei 0, 3, 6, … |
| time, remaining | Verstrichene bzw. verbleibende simulierte Sekunden |
| self, enemy | Je ein Objekt mit x, y, vx, vy, bodyAngle, turretAngle, hp, cooldown |
| vx, vy | Tatsächliche Geschwindigkeit des letzten Physikschritts nach Kollisionen in Einheiten pro Sekunde |
| bodyAngle, turretAngle | Ausrichtung von Rumpf und Turm. 0 zeigt nach rechts, π/2 nach unten. Für Winkeldifferenzen eignet sich atan2(sin(Δ), cos(Δ)). |
| hp, cooldown | Verbleibende Trefferpunkte und Sekunden bis zum nächsten möglichen Schuss. 0 bedeutet schussbereit. |
| bullets | Alle aktiven Projektile beider Seiten. Jedes Objekt enthält id, x, y, vx, vy, owner, bouncesLeft und life. |
| owner | "self" oder "enemy", relativ zum beobachtenden Bot |
| bouncesLeft, life | Noch erlaubte Abpraller und verbleibende Flugzeit in Sekunden. Bei bouncesLeft gleich rules.maxBounces ist ein eigener Schuss noch ungefährlich für den Schützen. |

Jeder Bot sieht beide Panzer, alle Projektile und die vollständige Karte, auch hinter Wänden. Sichtbarkeit des Gegners und freie Schussbahn sind zwei verschiedene Eigenschaften. Die Arena gibt beiden Bots den Zustand **vor** den Aktionen desselben Entscheidungstakts.

### Aktion

| Feld | Wirkung |
|---|---|
| move | Objekt {x, y}. Beide Komponenten müssen endliche Zahlen in [−1, 1] sein. Bei Vektorlänge über 1 normalisiert die Arena den Vektor. Kleinere Längen drosseln die Geschwindigkeit. {x:0, y:0} hält an. |
| aim | Endlicher absoluter Turm-Zielwinkel in Radiant. Er lässt sich unabhängig von der Fahrtrichtung wählen. Der Turm dreht auf dem kürzesten Weg mit begrenzter Geschwindigkeit. |
| fire | true oder false. Bei true feuert der Panzer mit dem aktuellen Turmwinkel, sobald die Nachladezeit abgelaufen ist. Die Steuerung prüft dies in jedem der drei Physikschritte. |

## 4. Spielphysik und Wertung

| Eigenschaft in ctx.rules | Wert | Bedeutung |
|---|---:|---|
| hz / decisionHz | 30 / 10 | Physikschritte und Entscheidungen je simulierter Sekunde |
| duration / maxHP | 45 / 3 | Sekunden pro Duell und Start-Trefferpunkte |
| tankRadius / tankSpeed | 13 / 108 | Kollisionsradius und maximale Fahrgeschwindigkeit |
| turretSpeed | 5.4 | Maximale Drehung des Turms in Radiant je Sekunde |
| bulletSpeed / bulletRadius | 290 / 2 | Geschossgeschwindigkeit und Kollisionsradius |
| bulletLife / maxBounces | 2.8 / 2 | Maximale Flugzeit und Anzahl erlaubter Reflexionen |
| reload | 0.7 | Nachladezeit in Sekunden |

- **Bewegung.** Der Panzer kann sofort in jede Richtung fahren. Der Rumpf dreht optisch nach. Die Arena löst Wandbewegungen erst entlang x, dann entlang y. Für die Bewegung erweitert sie die Wandrechtecke um den Panzerradius. Führten die neuen Positionen zu einem Abstand unter 26, bleiben beide Panzer für diesen Schritt auf ihrer vorherigen Position.
- **Ablauf eines Physikschritts.** Beide Panzer bewegen sich, die Türme drehen, die Nachladezeiten laufen herunter und schussbereite Panzer feuern. Anschließend verfolgt die Arena alle Projektilsegmente bis zum ersten Kontakt je Segment. Schaden aus demselben Physikschritt wird gemeinsam verbucht.
- **Schüsse.** Der rechnerische Startpunkt liegt im Panzerzentrum. Wände werden für Projektile um zwei Einheiten erweitert. An senkrechten Wänden wechselt das Vorzeichen von vx, an waagerechten das von vy, an einer genau getroffenen Ecke können beide wechseln. Nach der zweiten Reflexion endet das Projektil beim nächsten Wandkontakt. Projektile passieren einander.
- **Treffer.** Bei Kontakt innerhalb von 15 Einheiten zum Panzerzentrum verursacht ein Projektil einen Schadenspunkt und verschwindet. Der Schütze kann ab dem ersten Abpraller seinen eigenen Panzer treffen. Bei 0 TP endet das Duell, gleichzeitiger K. o. ergibt Remis.
- **Zeitlimit.** Nach 45 simulierten Sekunden gewinnt der Bot mit mehr verbleibenden TP. Gleiche TP ergeben Remis. Den Seriensieg erhält der Bot mit mehr gewonnenen Duellen. Remis werden separat gezählt.
- **Bot-Fehler.** Eine Exception, ein ungültiger Aktionswert oder ein überschrittenes Zeitlimit führen zur Niederlage im betreffenden Duell. Das nächste Duell beginnt mit einem frischen Zustand.

### Rechenzeit

| Grenze | Wert |
|---|---:|
| Laden der Datei und create(ctx) | je 2 Sekunden |
| Eine einzelne Entscheidung | 1,5 Sekunden |
| Alle Entscheidungen eines Duells zusammen | 5 Sekunden Prozessorzeit |
| Arbeitsspeicher | rund 250 MB |
| Dateigröße | 512 KiB |

Ein Duell hat bis zu 450 Entscheidungen. Plane im Mittel höchstens 4 Millisekunden je Aufruf ein, dann bleibt genug Reserve.

### Umgebung

Verfügbar ist die JavaScript-Standardbibliothek: Math, Array, Map, Set, typisierte Arrays und so weiter. Math.random() liefert dieselben reproduzierbaren Werte wie ctx.random(). Nicht vorhanden sind Netzwerk, Timer, DOM, Worker, WebAssembly, Module, eval und new Function. console.log hat keine Wirkung. Date und performance.now() zeigen nur eine simulierte Uhr und taugen nicht zur Messung der Rechenzeit.

## 5. Checkliste vor der Abgabe

- Genau ein Aufruf von TankArena.register mit apiVersion 1, name, version und create.
- create gibt eine Funktion zurück, die bei jedem Aufruf sofort eine vollständige Aktion liefert.
- move.x und move.y liegen in [−1, 1], aim ist eine endliche Zahl, fire ist true oder false. Division durch null und NaN sind abgefangen.
- Der Bot bleibt nicht an Wänden hängen und schießt sich nicht selbst über Bande ab.
- Keine Schleife ohne feste Obergrenze.
