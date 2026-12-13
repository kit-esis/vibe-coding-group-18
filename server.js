const path = require("path");
const express = require("express");
const config = require("./config");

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

// JSON sicher in ein <script>-Tag einbetten.
function safeJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

app.get("/", (req, res) => {
  res.render("index", {
    city: config.city,
    clientConfig: safeJson({ city: config.city }),
    version: process.env.BUILD_VERSION || "dev",
  });
});

app.listen(config.port, "0.0.0.0", () => {
  console.log(`StadtApp ${config.city.name} läuft auf Port ${config.port}`);
});
