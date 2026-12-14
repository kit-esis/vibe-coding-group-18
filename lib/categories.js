// Kategorien für Orte: Name, Farbe und Icon.
// symbol = Name des SVG-Icons (siehe lib/icons.js), icon = Emoji als Ersatz.
const CATEGORIES = [
  { id: "sehenswuerdigkeit", name: "Sehenswürdigkeit", color: "#8E5CE6", icon: "🏛️", symbol: "landmark" },
  { id: "kultur", name: "Kultur & Museum", color: "#FF2D55", icon: "🎭", symbol: "palette" },
  { id: "park", name: "Park & Natur", color: "#30B94D", icon: "🌳", symbol: "tree-deciduous" },
  { id: "cafe", name: "Café", color: "#A2845E", icon: "☕", symbol: "coffee" },
  { id: "restaurant", name: "Restaurant & Bar", color: "#FF9500", icon: "🍽️", symbol: "utensils" },
  { id: "einkaufen", name: "Einkaufen", color: "#F2B200", icon: "🛍️", symbol: "shopping-bag" },
  { id: "bildung", name: "Bildung", color: "#5856D6", icon: "🎓", symbol: "graduation-cap" },
  { id: "sport", name: "Sport & Freizeit", color: "#007AFF", icon: "⚽", symbol: "volleyball" },
  { id: "verkehr", name: "Verkehr", color: "#00A3BF", icon: "🚉", symbol: "tram-front" },
  { id: "sonstiges", name: "Sonstiges", color: "#8E8E93", icon: "📍", symbol: "map-pin" },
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
