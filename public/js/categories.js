// Aufgabe 3: Kategorien (Farbe + Icon der Marker) und Filter in der Navigationsleiste.
(function () {
  const { escapeHtml } = App;
  const STORAGE_KEY = "stadtapp.hiddenCategories";
  const FALLBACK = { id: "sonstiges", name: "Sonstiges", color: "#64748b", icon: "📍" };
  let hidden = new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"));

  const categories = (App.categories = {
    init() {
      // Marker-Aussehen und Infofenster der POIs um die Kategorie erweitern.
      App.pois.style = (poi) => {
        const cat = poi.category ? categories.get(poi.category) : null;
        return cat ? { color: cat.color, icon: cat.icon } : { color: "#f59e0b", icon: "" };
      };
      App.pois.popupBadge = (poi) => categories.badge(poi.category);
      App.pois.filters.push((poi) => !hidden.has(poi.category));
      App.pois.fillFormExtras = (form, poi) => {
        form.elements.category.value = poi ? poi.category : "";
      };
      App.pois.readFormExtras = (form) => ({ category: form.elements.category.value });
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
      return `<span class="cat-badge" style="--cat-color:${escapeHtml(cat.color)}"><span aria-hidden="true">${cat.icon}</span> ${escapeHtml(cat.name)}</span>`;
    },

    iconHtml(id, size = "") {
      const cat = categories.get(id);
      return `<span class="cat-icon ${size}" style="--cat-color:${escapeHtml(cat.color)}" title="${escapeHtml(cat.name)}" aria-hidden="true">${cat.icon}</span>`;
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

  function renderSelect() {
    const select = document.getElementById("poi-category");
    select.innerHTML =
      `<option value="" disabled>Kategorie wählen …</option>` +
      categories
        .all()
        .map((c) => `<option value="${escapeHtml(c.id)}">${c.icon}  ${escapeHtml(c.name)}</option>`)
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
            <input type="checkbox" value="${escapeHtml(c.id)}" ${hidden.has(c.id) ? "" : "checked"}>
            ${categories.iconHtml(c.id)}
            <span class="filter-name">${escapeHtml(c.name)}</span>
            <span class="filter-count">${counts[c.id] || 0}</span>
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

    const setOpen = (open) => {
      panel.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
    };

    button.addEventListener("click", (e) => {
      e.stopPropagation();
      setOpen(panel.hidden);
    });
    document.addEventListener("click", (e) => {
      if (!panel.hidden && !e.target.closest("#filter-dropdown")) setOpen(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !panel.hidden) setOpen(false);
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
