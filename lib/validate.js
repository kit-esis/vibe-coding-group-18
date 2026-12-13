// Prüft und bereinigt Eingaben aus Formularen.
const { isCategory } = require("./categories");

function text(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function checkText(errors, label, value, { required = false, max }) {
  if (required && !value) errors.push(`Bitte ${label} angeben.`);
  if (max && value.length > max) errors.push(`${label} darf höchstens ${max} Zeichen lang sein.`);
}

function coordinate(value, min, max) {
  const n = typeof value === "string" ? Number(value.replace(",", ".")) : Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

// Liefert { errors, value } für einen POI. Bei Änderungen (existing) dürfen
// die Koordinaten fehlen, dann bleiben die alten erhalten.
function parsePoi(body = {}, existing = null) {
  const errors = [];
  const value = {
    title: text(body.title),
    description: text(body.description),
    address: text(body.address),
    author: text(body.author),
  };

  checkText(errors, "einen Titel", value.title, { required: true, max: 120 });
  checkText(errors, "Die Beschreibung", value.description, { max: 4000 });
  checkText(errors, "Die Adresse", value.address, { max: 300 });
  checkText(errors, "Der Name der Autorin/des Autors", value.author, { max: 80 });

  if (existing && body.category === undefined) {
    value.category = existing.category;
  } else if (isCategory(body.category)) {
    value.category = body.category;
  } else {
    errors.push("Bitte eine Kategorie aus der Liste wählen.");
  }

  if (existing && body.lat === undefined && body.lng === undefined) {
    value.lat = existing.lat;
    value.lng = existing.lng;
  } else {
    value.lat = coordinate(body.lat, -90, 90);
    value.lng = coordinate(body.lng, -180, 180);
    if (value.lat === null || value.lng === null) errors.push("Die Position auf der Karte ist ungültig.");
  }

  return { errors, value };
}

const TOUR_MODES = ["foot", "bike", "car"];

// Liefert { errors, value } für eine Tour. poiExists(id) prüft, ob ein Ort existiert.
function parseTour(body = {}, poiExists) {
  const errors = [];
  const value = {
    name: text(body.name),
    mode: TOUR_MODES.includes(body.mode) ? body.mode : null,
    poiIds: Array.isArray(body.poiIds) ? body.poiIds.map(String) : [],
  };

  checkText(errors, "einen Namen für die Tour", value.name, { required: true, max: 100 });
  if (!value.mode) errors.push("Bitte eine Fortbewegungsart wählen (zu Fuß, Fahrrad oder Auto).");
  if (value.poiIds.length < 2) errors.push("Eine Tour braucht mindestens zwei Orte.");
  if (value.poiIds.length > 30) errors.push("Eine Tour darf höchstens 30 Stopps haben.");
  if (value.poiIds.some((id) => !poiExists(id))) errors.push("Die Tour enthält einen Ort, den es nicht (mehr) gibt.");
  if (value.poiIds.some((id, i) => i > 0 && id === value.poiIds[i - 1])) {
    errors.push("Ein Ort kann nicht zweimal direkt hintereinander besucht werden.");
  }

  return { errors, value };
}

// Entfernt gelöschte Orte aus einer Tour und fasst direkt aufeinanderfolgende
// gleiche Stopps zusammen. Liefert true, wenn sich etwas geändert hat.
function cleanTourStops(tour, poiExists) {
  const before = tour.poiIds.join(",");
  tour.poiIds = tour.poiIds.filter(poiExists).filter((id, i, arr) => i === 0 || id !== arr[i - 1]);
  return before !== tour.poiIds.join(",");
}

module.exports = { text, checkText, parsePoi, parseTour, cleanTourStops, TOUR_MODES };
