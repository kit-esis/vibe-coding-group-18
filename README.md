# StadtApp Karlsruhe

Web-App für das WI1-Assignment 2 („Vibe-Coding DSR-Projekt: Meine StadtApp“).
Bürger:innen entdecken Orte und Touren in Karlsruhe, legen eigene an und lassen
sich dorthin navigieren.

## Funktionen (Baseline, Aufgaben 1–6)

| Aufgabe | Funktion | Wo im Code |
| --- | --- | --- |
| 1 Landkarte | Leaflet-Karte mit OpenStreetMap-Daten, zentriert auf Karlsruhe; drei Kartenstile, Standort-Taste, Zoom, Drehen mit Kompass | `public/js/map.js` |
| 2 Points of Interest | „Neuer POI“ → Stelle auf der Karte wählen → Formular (Titel, Beschreibung, Adresse per Nominatim, Autor:in); Bearbeiten, Löschen mit Sicherheitsabfrage | `public/js/pois.js`, `lib/api.js` |
| 3 Kategorien & Filter | 10 Kategorien mit Farbe und Icon, Filter-Button in der Navigationsleiste | `lib/categories.js`, `public/js/categories.js` |
| 4 Liste & Suche | Seitenleiste mit allen Orten; Suche mit Treffern „Meine Orte“ und „Adressen“ (Nominatim) | `public/js/list.js`, `public/js/search.js` |
| 5 Routenplanung | „Route hierher“ vom eigenen Standort, zu Fuß / Fahrrad / Auto (OSRM) | `public/js/routing.js` |
| 6 Touren | Touren aus mehreren Orten erstellen, bearbeiten, löschen; Route mit Gesamtentfernung und Dauer | `public/js/tours.js`, `lib/api.js` |

Beim allerersten Start legt der Server 16 Orte und 3 Touren in Karlsruhe als
Startdaten an (`lib/seed.js`). Sie lassen sich in der App bearbeiten oder löschen.

## Technik

- **Server:** Node.js, Express, EJS (`server.js`, `lib/`)
- **Browser:** HTML, CSS, JavaScript ohne Build-Schritt (`views/`, `public/`)
- **Karte:** Leaflet (wird lokal aus `node_modules` ausgeliefert). Standardstil „Modern“
  zeigt die OpenStreetMap-Kacheln von `tile.openstreetmap.org` (kein API-Key nötig) mit
  ruhigeren Farben per CSS-Filter. Den Standard legt `mapStyle` in `config.js` fest; in der
  App lässt sich über die Ebenen-Taste auf Google oder Apple umschalten.
- **Drehen:** Plugin [leaflet-rotate](https://github.com/Raruto/leaflet-rotate) (GPL-3.0,
  ebenfalls lokal aus `node_modules`). Auf dem Smartphone mit zwei Fingern – die Karte dreht
  erst ab 12° Fingerdrehung mit, damit sie beim reinen Zoomen gerade bleibt –, am Computer mit
  Ziehen mit gedrückter rechter Maustaste oder mit Strg + linker Maustaste. Bis 7° vor Norden rastet sie beim Loslassen ein. Ist die
  Karte gedreht, erscheint ein Kompass; ein Tipp darauf richtet sie wieder nach Norden aus.
- **Optionale Kartenstile „Satellit“ (Google) und „Apple“:** erscheinen nur, wenn ein Schlüssel gesetzt ist
  (`GOOGLE_MAPS_API_KEY` bzw. `MAPKIT_TOKEN`, siehe Deployment). „Satellit“ zeigt Googles Luftbild mit
  Straßennamen über die offizielle Maps JavaScript API und das Leaflet-Plugin GoogleMutant, Apple über MapKit JS. Marker, Routen
  und Bedienung bleiben in beiden Fällen Leaflet.
- **Street View:** Taste im Infofenster jedes Orts; öffnet Google Street View an der Stelle
  (offizielle Google-Maps-URL, kein API-Key nötig).
- **Adressen:** OpenStreetMap Nominatim · **Routen:** OSRM auf `routing.openstreetmap.de`
- **Daten:** `data/db.json`; liegt im Container im Docker-Volume `/app/data` und übersteht Neustarts

### Gestaltung

Die Oberfläche folgt der Designsprache von iOS 26 („Liquid Glass“) und Apple Karten: Die
Karte füllt den ganzen Bildschirm, Navigation und Bedienelemente schweben darüber als klares
Glas mit Lichtkante (`backdrop-filter`). Glas gibt es nur in dieser Ebene, nicht für Inhalte.

- **Formen:** Kapseln und Kreise, konzentrische Eckradien (Fläche 34 px, Zelle 26 px)
- **Bedienelemente:** iOS-26-Systemfarben, breite Schalter mit länglichem Knopf, Segmented
  Control als Kapsel, runde Glas-Tasten (Schließen, Bestätigen) in den Sheets, Alert mit
  linksbündigem Text und zwei Kapsel-Tasten
- **Smartphone:** schwebende Tab-Leiste unten. Liste, Touren und Filter wachsen als Sheets
  aus der Leiste heraus, die Leiste macht solange Platz. Geschlossen wird mit dem X oder
  indem man das Sheet am Griff bzw. an der Kopfzeile nach unten zieht (`public/js/sheets.js`)
- **Icons:** [Lucide](https://lucide.dev) (ISC-Lizenz) als SVG-Sprite (`lib/icons.js`,
  Dateien in `assets/icons`, aktualisieren mit `npm run icons`)
- **Schrift:** Apples Systemschrift, sonst Inter (lokal ausgeliefert)
- **Barrierefreiheit:** reduzierte Bewegung, reduzierte Transparenz und erhöhter Kontrast
  werden berücksichtigt

### Vollbild auf dem iPhone

- **Als App vom Home-Bildschirm** (Safari: Teilen → „Zum Home-Bildschirm“): Die Karte füllt
  den ganzen Bildschirm, auch hinter Uhrzeit und Akkuanzeige (`black-translucent`,
  `viewport-fit=cover`, Web-App-Manifest). Ein bereits vorhandenes Symbol muss dafür einmal
  gelöscht und neu hinzugefügt werden – iOS merkt sich die Einstellung beim Hinzufügen.
- **Im Safari-Tab** liegt die Karte hinter Safaris unterer Leiste: Die Kacheln ragen als
  gewöhnlicher Seiteninhalt über den sichtbaren Bereich hinaus – nur solchen Inhalt zeichnet
  Safari hinter seine Leisten (`.map-stage` in `app.css`, `viewport.js`). Hinter der Uhrzeit
  zeigt Safari die Seitenfarbe; sie entspricht der Landfarbe des gewählten Kartenstils.
- **Versuch „randlos“:** `?randlos=1` (Variante `?randlos=2`) legt die Karte im Safari-Tab auch
  hinter die Uhrzeit, indem die Seite ein Stück gescrollt gehalten wird. Auf echten Geräten
  noch nicht bestätigt, deshalb nicht voreingestellt. `?randlos=0` schaltet alles ab,
  `?randlos=auto` stellt den Standard wieder her.
- **Diagnose:** `?debug=1` blendet die Messwerte des Geräts ein (Fenstergröße, sichere
  Ränder, Modus).

### REST-API

| Methode | Pfad | Beschreibung |
| --- | --- | --- |
| GET | `/api/categories` | Alle Kategorien |
| GET / POST | `/api/pois` | Orte lesen / anlegen |
| PUT / DELETE | `/api/pois/:id` | Ort ändern / löschen (wird auch aus Touren entfernt) |
| GET / POST | `/api/tours` | Touren lesen / anlegen |
| PUT / DELETE | `/api/tours/:id` | Tour ändern / löschen |

## Lokal starten

```bash
npm install
npm start          # http://localhost:3000
```

Mit `DATA_DIR=/pfad/zum/ordner npm start` lässt sich ein anderer Datenordner
verwenden. Zum Zurücksetzen auf die Startdaten einfach `data/db.json` löschen.

Hinweis: Den eigenen Standort für die Routenplanung geben Browser nur über
`https://` oder `localhost` frei.

## Claude-Skills im Projekt

Unter `.claude/skills/` liegen die Design-Engineering-Skills von Emil Kowalski
(MIT-Lizenz, Quelle: [github.com/emilkowalski/skills](https://github.com/emilkowalski/skills),
Stand `8660ace`):

- `emil-design-eng` – Hauptskill: UI-Feinschliff, Animationen, Easing, Dauer, Barrierefreiheit
- `choreograph` – wird vom Hauptskill referenziert: Zusammenspiel mehrerer Animationen

Claude Code lädt sie automatisch in neuen Sessions in diesem Repository.
Aufruf z. B. mit `/emil-design-eng` oder einfach „Überarbeite die Animationen nach Emil Kowalski“.

## Deployment

Jeder Push auf `main` baut über die GitHub Action (`.github/workflows/deploy.yml`)
ein Docker-Image und installiert es automatisch auf dem KIT-Server.

Optionale Schlüssel als GitHub Secret hinterlegen (Settings → Secrets and variables → Actions);
sie gelten ab dem nächsten Push:

| Secret | Wofür | Woher |
| --- | --- | --- |
| `GOOGLE_MAPS_API_KEY` | Kartenstil „Satellit“ (Google) | Google Cloud Console: „Maps JavaScript API“ aktivieren (Abrechnung nötig), Key auf die Domain der App beschränken |
| `MAPKIT_TOKEN` | Kartenstil „Apple“ | Apple Developer Account → Maps-Token für MapKit JS, auf die Domain der App beschränken |

Beide Schlüssel landen im Browser und sind damit öffentlich – deshalb unbedingt die
Domain-Beschränkung setzen. Lokal: `GOOGLE_MAPS_API_KEY=… MAPKIT_TOKEN=… npm start`.
