// Kategorien für Orte: Name, Farbe und Icon (Emoji).
const CATEGORIES = [
  { id: "sehenswuerdigkeit", name: "Sehenswürdigkeit", color: "#7c3aed", icon: "🏛️" },
  { id: "kultur", name: "Kultur & Museum", color: "#db2777", icon: "🎭" },
  { id: "park", name: "Park & Natur", color: "#16a34a", icon: "🌳" },
  { id: "cafe", name: "Café", color: "#92400e", icon: "☕" },
  { id: "restaurant", name: "Restaurant & Bar", color: "#ea580c", icon: "🍽️" },
  { id: "einkaufen", name: "Einkaufen", color: "#0891b2", icon: "🛍️" },
  { id: "bildung", name: "Bildung", color: "#ca8a04", icon: "🎓" },
  { id: "sport", name: "Sport & Freizeit", color: "#2563eb", icon: "⚽" },
  { id: "verkehr", name: "Verkehr", color: "#0f766e", icon: "🚉" },
  { id: "sonstiges", name: "Sonstiges", color: "#64748b", icon: "📍" },
];

const DEFAULT_CATEGORY = "sonstiges";

// Schlagwörter, um bestehenden Orten ohne Kategorie eine passende zuzuordnen.
// Reihenfolge ist wichtig: Der erste Treffer gewinnt.
const KEYWORDS = [
  ["verkehr", /bahnhof|haltestelle|parkhaus|flughafen|busbahnhof/],
  ["bildung", /schule|universit|hochschule|\bkit\b|institut|bibliothek|campus|akademie/],
  ["cafe", /caf[eé]|kaffee|bäckerei|konditorei|eisdiele|eiscafe/],
  ["restaurant", /restaurant|\bbar\b|kneipe|brauerei|biergarten|imbiss|pizzeria|gaststätte|bistro|gasthaus/],
  ["kultur", /museum|galerie|theater|kunst|kino|oper|konzert|\bzkm\b|kultur/],
  ["sport", /stadion|sport|schwimmbad|freibad|fitness|kletter/],
  ["einkaufen", /einkauf|shopping|geschäft|laden|supermarkt|boutique/],
  ["park", /park|garten|wald|\bsee\b|natur|\bzoo\b|berg|wiese|anlage|spielplatz/],
  ["sehenswuerdigkeit", /schloss|kirche|denkmal|\btor\b|turm|platz|pyramide|burg|brunnen|rathaus|\bdom\b|sehenswürdig/],
];

function isCategory(id) {
  return CATEGORIES.some((c) => c.id === id);
}

function guessCategory(poi) {
  const text = `${poi.title || ""} ${poi.description || ""}`.toLowerCase();
  const match = KEYWORDS.find(([, regex]) => regex.test(text));
  return match ? match[0] : DEFAULT_CATEGORY;
}

// Migration: Orte ohne gültige Kategorie bekommen eine passende Standardkategorie.
function migrateCategories(data) {
  for (const poi of data.pois) {
    if (!isCategory(poi.category)) poi.category = guessCategory(poi);
  }
}

module.exports = { CATEGORIES, DEFAULT_CATEGORY, isCategory, guessCategory, migrateCategories };
