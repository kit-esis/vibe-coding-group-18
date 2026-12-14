// Aufgabe 4: Ein- und ausklappbare Liste aller Orte.
(function () {
  const { escapeHtml } = App;
  let panel, button;

  const list = (App.list = {
    init() {
      panel = document.getElementById("list-panel");
      button = document.getElementById("btn-list");

      button.addEventListener("click", () => list.toggle());
      document.getElementById("list-close").addEventListener("click", () => list.toggle(false));
      document.getElementById("list-query-clear").addEventListener("click", () => App.search.setQuery(""));

      document.getElementById("poi-list").addEventListener("click", (e) => {
        const item = e.target.closest("[data-poi-id]");
        if (!item) return;
        const poi = App.pois.get(item.dataset.poiId);
        if (!poi) return;
        if (App.pois.clickInterceptors.some((fn) => fn(poi))) return;
        if (window.matchMedia("(max-width: 640px)").matches) list.toggle(false);
        App.pois.openPopup(poi.id, { fly: true });
      });

      ["pois:changed", "filter:changed", "search:changed"].forEach((evt) => App.on(evt, render));
      App.on("panel:opening", (name) => {
        if (name !== "list" && window.matchMedia("(max-width: 640px)").matches) list.toggle(false);
      });
    },

    isOpen() {
      return !panel.hidden;
    },

    toggle(force) {
      const open = force === undefined ? panel.hidden : force;
      if (open) App.emit("panel:opening", "list");
      panel.hidden = !open;
      button.classList.toggle("active", open);
      button.setAttribute("aria-expanded", String(open));
      document.body.classList.toggle("list-open", open);
      if (open) render();
    },
  });

  function render() {
    if (!panel || panel.hidden) return;
    const all = App.state.pois || [];
    const query = App.search.query;
    const matches = query
      ? App.search.matchPois(query)
      : [...all].sort((a, b) => a.title.localeCompare(b.title, "de"));
    const visible = matches.filter((poi) => App.pois.isVisible(poi));
    const hiddenByFilter = matches.length - visible.length;

    document.getElementById("list-query").hidden = !query;
    document.getElementById("list-query-text").textContent = query;

    let summary = `${visible.length} von ${App.plural(all.length, "Ort", "Orten")}`;
    if (hiddenByFilter > 0) summary += ` · ${hiddenByFilter} durch Filter ausgeblendet`;
    document.getElementById("list-summary").textContent = summary;

    document.getElementById("poi-list").innerHTML = visible.length
      ? visible
          .map((poi) => {
            const cat = App.categories.get(poi.category);
            return `<li>
              <button type="button" class="poi-list-item" data-poi-id="${escapeHtml(poi.id)}">
                ${App.categories.iconHtml(poi.category)}
                <span class="poi-list-text">
                  <span class="poi-list-title">${escapeHtml(poi.title)}</span>
                  <span class="poi-list-sub">${escapeHtml(cat.name)}${poi.address ? " · " + escapeHtml(poi.address) : ""}</span>
                </span>
                ${App.icon("chevron-right", "chevron")}
              </button>
            </li>`;
          })
          .join("")
      : `<li class="list-empty">${query ? "Keine Orte passen zur Suche." : "Noch keine Orte – leg mit „Neuer POI“ den ersten an!"}</li>`;
  }
})();
