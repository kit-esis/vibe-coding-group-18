# StadtApp Karlsruhe – WI1-Assignment 2 (Gruppe 18)

Mini-DSR-Projekt (Design Science Research) im Modul Wirtschaftsinformatik I, KIT, WS 2026/27.
Betreuung: Prof. Dr. Philipp Staudt & Fabian Steinert. Vollständige Aufgabenstellung: `docs/aufgabenstellung.txt`.

## Ziel
Bürger:innen sollen sich ihrer Stadt stärker verbunden fühlen: Orte und Touren entdecken, eigene anlegen, teilen.

## Phasen & Stand
| Phase | Inhalt | Stand |
|---|---|---|
| 1 Baseline | Aufgaben 1–6: Karte, POIs, Kategorien/Filter, Liste/Suche, Routen (OSRM), Touren | fertig |
| 1 optional | 7 KI-Reiseführer (KIT KI-Toolbox, Modell kit.glm-5.3, Key nur als GitHub Secret KI_API_KEY), 8 Sprachausgabe (sherpa-onnx-node, Stimme „Thorsten“), 9 Ideen | offen |
| 2 Anforderungen | 3 Personen befragen, wörtliche Zitate, Anforderungen ableiten (N = Nützlichkeit, F = Nutzungsfreundlichkeit) | offen |
| 3 Weiterentwickeln | GENAU 2 Design-Features: eins für Nützlichkeit (Bezug N1), eins für leichte Bedienbarkeit (Bezug F1) | offen |
| 4 Evaluation | Dieselben 3 Personen testen; TAM-Fragebogen (8 Aussagen, Skala 1–7) als Interview | offen |
| Abgabe | 1 Seite nach `docs/Abgabe Template Assignment 2.docx`, ILIAS-Gruppenordner, Mi 13.01.2027 | offen |

Vor der Evaluation müssen mindestens 10 Orte und 3 Touren in der App sein (Startdaten in `lib/seed.js` erfüllen das – nicht löschen).

## Technik (nicht wechseln)
- Server: Node.js, Express, EJS (`server.js`, `lib/`); Browser: HTML/CSS/JS ohne Build-Schritt (`views/`, `public/`)
- Karte: Leaflet + OpenStreetMap; Adressen: Nominatim; Routen: OSRM `routing.openstreetmap.de`
- Daten: JSON-Datei `data/db.json` (im Container Docker-Volume `/app/data`); neue Felder per Migration in `server.js`/`lib/`
- Lokal starten: `npm install && npm start` → http://localhost:3000

## Arbeitsregeln für Agents
1. **Push auf `main` = sofort live** (GitHub Action deployt auf den KIT-Server). Nie direkt auf `main` pushen – immer eigener Branch + Pull Request.
2. Nur das umsetzen, worum gebeten wird. Kein Refactoring, Redesign oder „Aufräumen“ außerhalb des Auftrags (sonst Merge-Konflikte mit den anderen).
3. Neue Features möglichst in eigene Dateien (`public/js/<feature>.js`); bestehende Dateien nur minimal ändern. Hotspots: `public/css/app.css`, `views/index.ejs`, `lib/api.js`, `public/js/core.js`.
4. Bestehende Funktionen müssen weiter funktionieren. Nach jeder Änderung `npm start` und selbst durchklicken (auch Smartphone-Breite).
5. Oberfläche auf Deutsch, iOS-/Apple-Karten-Stil beibehalten (siehe README „Gestaltung“).
6. Jedes Design-Feature muss sich auf eine Anforderung aus den Interviews beziehen (N1/F1) – das wird in der Abgabe begründet.
7. Keine Secrets oder API-Keys in den Code oder in Commits.
8. README aktuell halten (Funktionen-Tabelle ergänzen).
9. Commit-Nachrichten auf Deutsch, kurz und beschreibend.
