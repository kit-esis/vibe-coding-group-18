const path = require("path");
const express = require("express");
const config = require("./config");
const Store = require("./lib/store");
const createApi = require("./lib/api");
const { createSeed } = require("./lib/seed");
const { migrateCategories } = require("./lib/categories");
const { cleanTourStops } = require("./lib/validate");
const icons = require("./lib/icons");

// Touren-Liste anlegen und Verweise auf nicht mehr existierende Orte entfernen.
function migrateTours(data) {
  if (!Array.isArray(data.tours)) data.tours = [];
  const exists = (id) => data.pois.some((p) => p.id === id);
  data.tours.forEach((tour) => {
    if (!Array.isArray(tour.poiIds)) tour.poiIds = [];
    cleanTourStops(tour, exists);
  });
}

const store = new Store(config.dataDir, {
  seed: createSeed,
  migrations: [migrateCategories, migrateTours],
}).load();

const app = express();
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.disable("x-powered-by");

app.use(express.json({ limit: "200kb" }));
app.use(express.static(path.join(__dirname, "public")));
// Leaflet wird lokal ausgeliefert, damit die App nicht von einem externen CDN abhängt.
app.use(
  "/vendor/leaflet",
  express.static(path.join(__dirname, "node_modules", "leaflet", "dist"))
);
// Plugin zum Drehen der Karte (leaflet-rotate, GPL-3.0), ebenfalls lokal.
app.use(
  "/vendor/leaflet-rotate",
  express.static(path.join(__dirname, "node_modules", "leaflet-rotate", "dist"))
);
app.get("/vendor/leaflet-rotate/LICENSE", (req, res) => {
  res.type("text/plain").sendFile(path.join(__dirname, "node_modules", "leaflet-rotate", "LICENSE"));
});
// Google-Karten in Leaflet (Kartenstil "Google", nur mit API-Key).
app.use(
  "/vendor/googlemutant",
  express.static(path.join(__dirname, "node_modules", "leaflet.gridlayer.googlemutant", "dist"))
);
// Schrift Inter als Ersatz für Geräte ohne Apples Systemschrift (SF Pro).
app.use(
  "/vendor/inter",
  express.static(path.join(__dirname, "node_modules", "@fontsource-variable", "inter", "files"), { maxAge: "30d" })
);

app.use("/api", createApi(store));

// JSON sicher in ein <script>-Tag einbetten.
function safeJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

// Web-App-Manifest: Damit lässt sich die StadtApp zum Home-Bildschirm hinzufügen und
// startet von dort als eigene App im Vollbild, ohne die Leisten des Browsers.
app.get("/manifest.webmanifest", (req, res) => {
  res.type("application/manifest+json").send(
    JSON.stringify({
      name: `StadtApp ${config.city.name}`,
      short_name: "StadtApp",
      description: `Orte, Routen und Touren in ${config.city.name}`,
      lang: "de",
      start_url: "./",
      scope: "./",
      display: "standalone",
      orientation: "any",
      background_color: "#f4f2ee",
      theme_color: "#f4f2ee",
      icons: [
        { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    })
  );
});

app.get("/", (req, res) => {
  res.render("index", {
    city: config.city,
    mapStyle: config.mapStyle,
    clientConfig: safeJson({
      city: config.city,
      mapStyle: config.mapStyle,
      googleMapsKey: config.googleMapsKey,
      mapkitToken: config.mapkitToken,
    }),
    iconSprite: icons.sprite,
    version: process.env.BUILD_VERSION || "dev",
  });
});

// Fehler (z. B. ungültiges JSON) als verständliche Meldung zurückgeben.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  const message = status >= 500 ? "Interner Serverfehler." : "Ungültige Anfrage.";
  if (req.path.startsWith("/api/")) return res.status(status).json({ error: message });
  res.status(status).send(message);
});

app.listen(config.port, "0.0.0.0", () => {
  console.log(`StadtApp ${config.city.name} läuft auf Port ${config.port}`);
});
