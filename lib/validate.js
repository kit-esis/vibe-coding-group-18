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

module.exports = { text, checkText, parsePoi };
