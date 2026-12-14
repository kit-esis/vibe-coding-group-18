// Kopiert die in lib/icons.js aufgeführten Lucide-Icons nach assets/icons.
// Aufruf: npm run icons (benötigt die Entwicklungsabhängigkeit lucide-static).
const fs = require("fs");
const path = require("path");
const { ICONS } = require("../lib/icons-list");

const source = path.join(__dirname, "..", "node_modules", "lucide-static");
const target = path.join(__dirname, "..", "assets", "icons");

fs.mkdirSync(target, { recursive: true });
for (const file of fs.readdirSync(target)) {
  if (file.endsWith(".svg")) fs.rmSync(path.join(target, file));
}
for (const name of ICONS) {
  fs.copyFileSync(path.join(source, "icons", `${name}.svg`), path.join(target, `${name}.svg`));
}
fs.copyFileSync(path.join(source, "LICENSE"), path.join(target, "LICENSE"));
console.log(`${ICONS.length} Icons nach assets/icons kopiert.`);
