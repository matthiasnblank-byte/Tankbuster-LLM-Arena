# Tankbuster LLM Arena

Lass ein Sprachmodell einen Panzer programmieren und schick ihn gegen die Bots deiner Freunde in die Arena.

- **Mitmachen:** Auftrag, Anleitung und HTML-Code der Arena mit einem Klick kopieren, in ein Sprachmodell einfügen, JS-Datei hochladen. Eine Probefahrt meldet Fehler sofort, samt fertigem Fehlerbericht für das Sprachmodell.
- **Rangliste:** Jeder Bot spielt automatisch zehn Duelle gegen jeden anderen. Daraus entsteht eine Elo-Wertung, bei der die Reihenfolge der Spiele keine Rolle spielt.
- **Top 10:** In der Liga bleiben nur die besten zehn Bots. Ein neuer Bot spielt gegen alle zehn, danach scheidet der schwächste aus. Er bleibt gespeichert und kann mit einer neuen Version zurückkommen.
- **Projektanalyse:** `public/tankbuster-analyse.pdf`, elf Folien zur Entwicklung der Bots vom 27. bis 30. Dezember 2026.
- **Benchmark:** Eigene Rangliste für One-Shot-Bots. Jedes Sprachmodell bekommt denselben Auftrag und einen Versuch. Verglichen wird nach Firma, Modellreihe, Modell und Reasoning-Stufe.
- **Arena:** Duelle in Echtzeit bis 8× ansehen oder bis zu 100 Duelle im Schnelldurchlauf simulieren. Jedes Duell hat einen teilbaren Link.
- **Extras:** Highlights auf der Startseite, Bestwerte, direkter Vergleich, KI-Vergleich nach Sprachmodell.
- **Standardbot:** Der einzige mitgelieferte Bot. Er dient als Gegner für die Probefahrt und als Vergleich in der Rangliste.

## Auf Vercel veröffentlichen

1. [Projekt auf Vercel importieren](https://vercel.com/new/import?s=https%3A%2F%2Fgithub.com%2Fmatthiasnblank-byte%2FTankbuster-LLM-Arena) und **Deploy** klicken. Einstellungen bleiben, wie sie sind.
2. Im Projekt unter **Storage** eine **Neon**-Datenbank (Postgres) anlegen und verbinden.
3. Unter **Deployments** einmal **Redeploy** auslösen. Tabellen und Standardbot entstehen beim ersten Aufruf von selbst.

Ob alles läuft, zeigt `/api/health`. Dort müssen `database` und `sandbox` auf `true` stehen.

Optionale Umgebungsvariablen:

| Name | Wirkung |
|---|---|
| `ARENA_CODE` | Nur wer diesen Code kennt, darf Bots hochladen und Runden starten. Empfohlen, sobald der Link die Runde macht. |
| `ADMIN_CODE` | Funktioniert auf jeder Bot-Seite anstelle des Besitzer-Schlüssels, zum Beispiel zum Löschen. |

## Lokal starten

```bash
npm install
npm run dev
```

Ohne `DATABASE_URL` läuft eine eingebettete Datenbank im Ordner `.data`. Tests: `npm test`.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `app/` | Seiten und API (Next.js) |
| `components/` | Oberfläche, Replay-Player, Spielfeldgrafik |
| `engine/` | Spielphysik und der Sandbox-Prozess, in dem Bots laufen |
| `lib/` | Datenbank, Liga, Wertung, Start der Sandbox |
| `bots/` | Standardbot |
| `public/` | Bot-Anleitung und Arena als einzelne HTML-Datei, beide Teil des kopierten Auftrags |
| `tests/` | Tests für Physik, Sandbox und Wertung |

## Sicherheit

Hochgeladener Code läuft nur auf dem Server, nie im Browser der Besucher. Jeder Bot bekommt einen eigenen JavaScript-Kontext ohne Netzwerk, Timer und Module, in einem separaten Prozess ohne Dateizugriff, ohne Umgebungsvariablen und mit Zeit- und Speicherlimit. Das ist für eine Runde unter Freunden ausgelegt. Quelltexte gibt die App nur gegen den Besitzer-Schlüssel oder `ADMIN_CODE` heraus.
