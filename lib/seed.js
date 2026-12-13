// Startdaten für Karlsruhe. Sie werden nur beim allerersten Start angelegt,
// wenn noch keine data/db.json existiert. Danach lassen sie sich in der App
// bearbeiten oder löschen.

const AUTHOR = "StadtApp-Team";

const POIS = [
  {
    id: "seed-schloss",
    title: "Schloss Karlsruhe",
    category: "sehenswuerdigkeit",
    lat: 49.01396,
    lng: 8.40442,
    address: "Schlossbezirk 10, 76131 Karlsruhe",
    description:
      "Ausgangspunkt der Fächerstadt: Vom Schlossturm laufen die Straßen und Alleen strahlenförmig in alle Richtungen. Heute beherbergt das Schloss das Badische Landesmuseum, vom Turm hat man einen weiten Blick über die Stadt.",
  },
  {
    id: "seed-marktplatz",
    title: "Marktplatz mit Pyramide",
    category: "sehenswuerdigkeit",
    lat: 49.00937,
    lng: 8.40404,
    address: "Marktplatz, 76133 Karlsruhe",
    description:
      "Die Sandsteinpyramide ist das Wahrzeichen der Stadt und Grabmal des Stadtgründers Markgraf Karl Wilhelm. Rund um den Platz stehen das Rathaus und die Evangelische Stadtkirche von Friedrich Weinbrenner.",
  },
  {
    id: "seed-bverfg",
    title: "Bundesverfassungsgericht",
    category: "sehenswuerdigkeit",
    lat: 49.01136,
    lng: 8.40086,
    address: "Schlossbezirk 3, 76131 Karlsruhe",
    description:
      "Das höchste deutsche Gericht hat seinen Sitz direkt am Schlossplatz. Karlsruhe wird deshalb oft „Residenz des Rechts“ genannt.",
  },
  {
    id: "seed-schlossgarten",
    title: "Schlossgarten",
    category: "park",
    lat: 49.0175,
    lng: 8.4045,
    address: "Schlossgarten, 76131 Karlsruhe",
    description:
      "Weitläufiger Landschaftspark hinter dem Schloss mit alten Bäumen, Wiesen und einem See – im Sommer ein beliebter Treffpunkt zum Picknicken und Entspannen.",
  },
  {
    id: "seed-botanischer-garten",
    title: "Botanischer Garten",
    category: "park",
    lat: 49.01277,
    lng: 8.39818,
    address: "Hans-Thoma-Straße 6, 76133 Karlsruhe",
    description:
      "Historische Gewächshäuser mit Pflanzen aus aller Welt, direkt neben dem Schloss. Der Garten selbst ist frei zugänglich.",
  },
  {
    id: "seed-kunsthalle",
    title: "Staatliche Kunsthalle",
    category: "kultur",
    lat: 49.01191,
    lng: 8.39965,
    address: "Hans-Thoma-Straße 2–6, 76133 Karlsruhe",
    description:
      "Eines der bedeutendsten Kunstmuseen Südwestdeutschlands mit Werken vom Spätmittelalter bis zur Gegenwart.",
  },
  {
    id: "seed-naturkunde",
    title: "Staatliches Museum für Naturkunde",
    category: "kultur",
    lat: 49.00773,
    lng: 8.39924,
    address: "Erbprinzenstraße 13, 76133 Karlsruhe",
    description:
      "Dinosaurier, Mineralien und ein großes Vivarium mit lebenden Tieren – ein Highlight für Familien.",
  },
  {
    id: "seed-zkm",
    title: "ZKM | Zentrum für Kunst und Medien",
    category: "kultur",
    lat: 49.00135,
    lng: 8.3832,
    address: "Lorenzstraße 19, 76135 Karlsruhe",
    description:
      "In einer ehemaligen Munitionsfabrik zeigt das ZKM Medienkunst, interaktive Installationen und wechselnde Ausstellungen.",
  },
  {
    id: "seed-staatstheater",
    title: "Badisches Staatstheater",
    category: "kultur",
    lat: 49.00253,
    lng: 8.4076,
    address: "Hermann-Levi-Platz 1, 76137 Karlsruhe",
    description: "Oper, Schauspiel, Ballett und Konzerte – Karlsruhes großes Mehrspartentheater.",
  },
  {
    id: "seed-zoo",
    title: "Zoologischer Stadtgarten",
    category: "park",
    lat: 48.9978,
    lng: 8.4015,
    address: "Ettlinger Straße 6, 76137 Karlsruhe",
    description:
      "Zoo und Parkanlage mitten in der Stadt, direkt gegenüber dem Hauptbahnhof – mit Bootsfahrten auf dem Stadtgartensee.",
  },
  {
    id: "seed-hauptbahnhof",
    title: "Karlsruhe Hauptbahnhof",
    category: "verkehr",
    lat: 48.9935,
    lng: 8.402,
    address: "Bahnhofplatz 1, 76137 Karlsruhe",
    description: "Zentraler Bahnhof für Fern- und Regionalverkehr – hier beginnen viele Besuche in Karlsruhe.",
  },
  {
    id: "seed-kit",
    title: "KIT Campus Süd",
    category: "bildung",
    lat: 49.01143,
    lng: 8.41644,
    address: "Kaiserstraße 12, 76131 Karlsruhe",
    description:
      "Das Karlsruher Institut für Technologie gehört zu den größten Forschungseinrichtungen Deutschlands. Der Campus Süd liegt mitten in der Innenstadt.",
  },
  {
    id: "seed-majolika",
    title: "Majolika Manufaktur",
    category: "kultur",
    lat: 49.01955,
    lng: 8.39947,
    address: "Ahaweg 6, 76131 Karlsruhe",
    description:
      "Traditionsreiche Keramikmanufaktur am Rand des Schlossgartens. Die „Blaue Linie“ aus Keramikfliesen führt vom Schloss bis hierher.",
  },
  {
    id: "seed-guenther-klotz-anlage",
    title: "Günther-Klotz-Anlage",
    category: "park",
    lat: 49.004,
    lng: 8.3735,
    address: "Günther-Klotz-Anlage, 76135 Karlsruhe",
    description: "Großer Park entlang der Alb und jeden Sommer Schauplatz des Open-Air-Festivals „Das Fest“.",
  },
  {
    id: "seed-karlsburg",
    title: "Karlsburg Durlach",
    category: "sehenswuerdigkeit",
    lat: 49.00006,
    lng: 8.47367,
    address: "Pfinztalstraße 9, 76227 Karlsruhe",
    description:
      "Ehemaliges Residenzschloss der Markgrafen in der Durlacher Altstadt – lange bevor Karlsruhe gegründet wurde. Heute u. a. mit dem Pfinzgaumuseum.",
  },
  {
    id: "seed-turmberg",
    title: "Turmberg",
    category: "park",
    lat: 48.99854,
    lng: 8.4867,
    address: "Turmberg, 76227 Karlsruhe-Durlach",
    description:
      "Karlsruhes Hausberg mit Aussichtsturm und Blick über die Rheinebene. Hinauf geht es zu Fuß oder mit der Turmbergbahn, der ältesten noch betriebenen Standseilbahn Deutschlands.",
  },
];

const TOURS = [
  {
    id: "seed-tour-faecherstadt",
    name: "Fächerstadt-Klassiker",
    mode: "foot",
    poiIds: ["seed-marktplatz", "seed-schloss", "seed-schlossgarten", "seed-majolika", "seed-botanischer-garten", "seed-bverfg"],
  },
  {
    id: "seed-tour-kultur",
    name: "Kultur & Museen",
    mode: "bike",
    poiIds: ["seed-kunsthalle", "seed-naturkunde", "seed-zkm", "seed-staatstheater", "seed-zoo"],
  },
  {
    id: "seed-tour-durlach",
    name: "Vom Bahnhof bis auf den Turmberg",
    mode: "bike",
    poiIds: ["seed-hauptbahnhof", "seed-kit", "seed-karlsburg", "seed-turmberg"],
  },
];

function createSeed() {
  const createdAt = new Date().toISOString();
  return {
    pois: POIS.map((poi) => ({ ...poi, author: AUTHOR, createdAt, updatedAt: null })),
    tours: TOURS.map((tour) => ({ ...tour, createdAt, updatedAt: null })),
  };
}

module.exports = { createSeed };
