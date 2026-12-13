const fs = require("fs");
const path = require("path");

// Einfache JSON-Datenbank: Alle Daten liegen im Speicher und werden bei jeder
// Änderung atomar (temporäre Datei + Umbenennen) in data/db.json geschrieben.
class Store {
  constructor(dataDir, { seed, migrations = [] } = {}) {
    this.dir = dataDir;
    this.file = path.join(dataDir, "db.json");
    this.seed = seed;
    this.migrations = migrations;
    this.data = null;
  }

  load() {
    fs.mkdirSync(this.dir, { recursive: true });

    if (fs.existsSync(this.file)) {
      try {
        this.data = JSON.parse(fs.readFileSync(this.file, "utf8"));
      } catch (err) {
        // Kaputte Datei nicht überschreiben, sondern sichern.
        const backup = `${this.file}.defekt-${Date.now()}`;
        fs.copyFileSync(this.file, backup);
        console.error(`db.json konnte nicht gelesen werden, Sicherung unter ${backup}:`, err.message);
        this.data = {};
      }
    } else {
      this.data = this.seed ? this.seed() : {};
      console.log("Neue Datenbank angelegt" + (this.seed ? " (mit Startdaten)." : "."));
    }

    if (!this.data || typeof this.data !== "object") this.data = {};
    if (!Array.isArray(this.data.pois)) this.data.pois = [];
    for (const migrate of this.migrations) migrate(this.data);

    this.save();
    return this;
  }

  save() {
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }
}

module.exports = Store;
