// SVG-Icons (Lucide, ISC-Lizenz) als Sprite: Jedes Icon wird einmal als <symbol>
// in die Seite eingebettet und im Client mit <svg><use href="#i-name"/></svg> verwendet.
// Die benötigten Dateien liegen in assets/icons (neue Icons: Namen in icons-list.js ergänzen,
// dann "npm run icons" ausführen).
const fs = require("fs");
const path = require("path");

const ICON_DIR = path.join(__dirname, "..", "assets", "icons");

const { ICONS } = require("./icons-list");

function buildSprite() {
  const symbols = ICONS.map((name) => {
    const svg = fs.readFileSync(path.join(ICON_DIR, `${name}.svg`), "utf8");
    const inner = svg
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/^[\s\S]*?<svg[^>]*>/, "")
      .replace(/<\/svg>\s*$/, "")
      .replace(/\s*\n\s*/g, "");
    return `<symbol id="i-${name}" viewBox="0 0 24 24">${inner}</symbol>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" class="icon-sprite" aria-hidden="true" style="display:none">${symbols.join("")}</svg>`;
}

module.exports = { ICONS, sprite: buildSprite() };
