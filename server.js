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

app.get("/", (req, res) => {
  res.render("index", {
    city: config.city,
    clientConfig: safeJson({ city: config.city, mapStyle: config.mapStyle }),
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
