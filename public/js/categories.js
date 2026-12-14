// Aufgabe 3: Kategorien (Farbe + Icon der Marker) und Filter in der Navigationsleiste.
(function () {
  const { escapeHtml } = App;
  const STORAGE_KEY = "stadtapp.hiddenCategories";
  const FALLBACK = { id: "sonstiges", name: "Sonstiges", color: "#8E8E93", icon: "📍", symbol: "map-pin" };
  let hidden = new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"));

  const categories = (App.categories = {
    init() {
      // Marker-Aussehen und Infofenster der POIs um die Kategorie erweitern.
      App.pois.style = (poi) => {
        const cat = poi.category ? categories.get(poi.category) : null;
        // Ohne Kategorie (z. B. beim Anlegen): blauer Marker mit Plus.
        return cat ? { color: cat.color, symbol: cat.symbol } : { color: "#0088FF", symbol: "plus" };
      };
      App.pois.popupBadge = (poi) => categories.badge(poi.category);
      App.pois.filters.push((poi) => !hidden.has(poi.category));
      App.pois.fillFormExtras = (form, poi) => {
        form.querySelectorAll('input[name="category"]').forEach((r) => (r.checked = Boolean(poi) && r.value === poi.category));
      };
      App.pois.readFormExtras = (form) => {
        const checked = form.querySelector('input[name="category"]:checked');
        return { category: checked ? checked.value : "" };
      };
      App.pois.validateFormExtras = (body) => (body.category ? null : "Bitte wähle eine Kategorie aus.");

      App.on("categories:loaded", () => {
        // Nicht mehr existierende Kategorien aus dem Filter entfernen.
        hidden = new Set([...hidden].filter((id) => App.state.categories.some((c) => c.id === id)));
        renderSelect();
        renderFilter();
      });
      App.on("pois:changed", renderFilter);

      bindFilter();
    },

    all() {
      return App.state.categories || [];
    },

    get(id) {
      return categories.all().find((c) => c.id === id) || categories.all().find((c) => c.id === "sonstiges") || FALLBACK;
    },

    badge(id) {
      const cat = categories.get(id);
      return `<span class="cat-badge" style="--cat-color:${escapeHtml(cat.color)}">${App.icon(cat.symbol)}${escapeHtml(cat.name)}</span>`;
    },

    // Farbiger Kreis mit weißem Symbol (wie App-Icons in den iOS-Einstellungen).
    iconHtml(id, size = "") {
      const cat = categories.get(id);
      return `<span class="cat-icon ${size}" style="--cat-color:${escapeHtml(cat.color)}" title="${escapeHtml(cat.name)}" aria-hidden="true">${App.icon(cat.symbol)}</span>`;
    },

    isHidden(id) {
      return hidden.has(id);
    },

    // Blendet eine Kategorie wieder ein (z. B. wenn ein Suchergebnis angesprungen wird).
    show(id) {
      if (!hidden.has(id)) return false;
      hidden.delete(id);
      applyFilter();
      return true;
    },
  });

  // Kategorie-Auswahl im Formular als Raster aus Chips (Radio-Buttons).
  function renderSelect() {
    document.getElementById("poi-category").innerHTML = categories
      .all()
      .map(
        (c) => `<label class="category-chip" style="--cat-color:${escapeHtml(c.color)}">
          <input type="radio" name="category" value="${escapeHtml(c.id)}">
          ${categories.iconHtml(c.id, "small")}
          <span class="category-chip-name">${escapeHtml(c.name)}</span>
        </label>`
      )
      .join("");
  }

  function renderFilter() {
    const counts = {};
    for (const poi of App.state.pois || []) counts[poi.category] = (counts[poi.category] || 0) + 1;

    document.getElementById("filter-list").innerHTML = categories
      .all()
      .map(
        (c) => `
        <li>
          <label class="filter-item">
            ${categories.iconHtml(c.id, "small")}
            <span class="filter-name">${escapeHtml(c.name)}</span>
            <span class="filter-count">${counts[c.id] || 0}</span>
            <input type="checkbox" class="switch" role="switch" value="${escapeHtml(c.id)}" ${hidden.has(c.id) ? "" : "checked"}
                   aria-label="${escapeHtml(c.name)} anzeigen">
          </label>
        </li>`
      )
      .join("");

    const active = hidden.size > 0;
    document.getElementById("filter-dot").hidden = !active;
    document.getElementById("btn-filter").classList.toggle("active", active);
  }

  function applyFilter() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...hidden]));
    renderFilter();
    App.pois.renderMarkers();
    App.emit("filter:changed");
  }

  function bindFilter() {
    const button = document.getElementById("btn-filter");
    const panel = document.getElementById("filter-panel");

    const isMobile = () => window.matchMedia("(max-width: 640px)").matches;
    const setOpen = (open) => {
      if (open === !panel.hidden) return;
      if (open) App.emit("panel:opening", "filter");
      panel.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
    };

    button.addEventListener("click", (e) => {
      e.stopPropagation();
      setOpen(panel.hidden);
    });
    document.getElementById("filter-close").addEventListener("click", () => setOpen(false));
    // Auf dem Smartphone ist immer nur ein Sheet offen.
    App.on("panel:opening", (name) => {
      if (name !== "filter" && isMobile()) setOpen(false);
    });
    document.addEventListener("click", (e) => {
      if (!panel.hidden && !e.target.closest("#filter-dropdown")) setOpen(false);
    });
    // Auf dem Smartphone ist der Filter ein Sheet: Dort entscheidet sheets.js über Escape.
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !panel.hidden && !isMobile()) setOpen(false);
    });

    document.getElementById("filter-list").addEventListener("change", (e) => {
      if (e.target.type !== "checkbox") return;
      if (e.target.checked) hidden.delete(e.target.value);
      else hidden.add(e.target.value);
      applyFilter();
    });
    document.getElementById("filter-all").addEventListener("click", () => {
      hidden.clear();
      applyFilter();
    });
    document.getElementById("filter-none").addEventListener("click", () => {
      hidden = new Set(categories.all().map((c) => c.id));
      applyFilter();
    });
  }
})();
