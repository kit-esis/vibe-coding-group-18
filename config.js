const path = require("path");

// Zentrale Einstellungen der StadtApp.
module.exports = {
  port: 3000,
  // Hier liegt die JSON-Datei mit allen Daten (im Container: Docker-Volume /app/data).
  dataDir: process.env.DATA_DIR || path.join(__dirname, "data"),
  city: {
    name: "Karlsruhe",
    center: [49.0094, 8.4044],
    zoom: 14,
    // Grobe Stadtgrenzen [[Süd, West], [Nord, Ost]] – z. B. für die Adresssuche.
    bounds: [
      [48.94, 8.27],
      [49.09, 8.55],
    ],
  },
  // Standard-Kartenstil: "modern" (ruhigere Farben), "hell" (Graustufen) oder
  // "osm" (Originalfarben). Alle drei nutzen die OpenStreetMap-Kacheln ohne API-Key;
  // Nutzer:innen können den Stil in der App umschalten.
  mapStyle: "modern",
  // Zusätzliche Kartenstile "Google" und "Apple". Sie erscheinen nur, wenn der jeweilige
  // Schlüssel gesetzt ist (z. B. als GitHub Secret). Beide landen im Browser, sind also
  // öffentlich: In der Google Cloud bzw. bei Apple auf die eigene Domain beschränken.
  googleMapsKey: process.env.GOOGLE_MAPS_API_KEY || "",
  mapkitToken: process.env.MAPKIT_TOKEN || "",
};
