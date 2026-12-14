// Aufgabe 4: Suche nach eigenen Orten (POIs) und Adressen (OpenStreetMap Nominatim).
(function () {
  const { escapeHtml } = App;
  const placeActions = [];
  let input, resultsEl, clearBtn;
  let items = []; // aktuell angezeigte Treffer (flach, für die Tastatursteuerung)
  let activeIndex = -1;
  let addressResults = [];
  let addressState = "idle"; // idle | loading | done | error
  let debounceTimer = null;
  let controller = null;
  let placeMarker = null;
  let currentPlace = null;

  // Kleinschreibung, ohne Akzente, ß -> ss: "Café Größe" -> "cafe grosse"
  function normalize(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/ß/g, "ss");
  }

  const search = (App.search = {
    query: "",
    normalize,

    init() {
      input = document.getElementById("search-input");
      resultsEl = document.getElementById("search-results");
      clearBtn = document.getElementById("search-clear");
      // Auf schmalen Bildschirmen reicht der Platz nur für einen kurzen Platzhalter.
      if (window.matchMedia("(max-width: 640px)").matches) input.placeholder = "Suchen";

      input.addEventListener("input", () => search.setQuery(input.value));
      input.addEventListener("focus", () => {
        if (search.query) open();
      });
      input.addEventListener("keydown", onKeyDown);
      clearBtn.addEventListener("click", () => {
        search.setQuery("");
        input.focus();
      });
      resultsEl.addEventListener("mousedown", (e) => e.preventDefault()); // Fokus im Feld behalten
      resultsEl.addEventListener("click", (e) => {
        const el = e.target.closest("[data-index]");
        if (el) select(Number(el.dataset.index));
      });
      document.addEventListener("click", (e) => {
        if (!e.target.closest("#search")) close();
      });

      document.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-place-action]");
        if (!btn || !currentPlace) return;
        const action = placeActions.find((a) => a.id === btn.dataset.placeAction);
        if (action) action.handler(currentPlace);
      });

      search.registerPlaceAction({
        id: "create-poi",
        label: `${App.icon("plus")}<span>Hier POI anlegen</span>`,
        order: 60,
        handler: (place) => {
          App.map.closePopup();
          App.pois.startCreate({ lat: place.lat, lng: place.lng, title: place.name, address: place.address });
        },
      });

      App.on("pois:changed", () => {
        if (search.query && !resultsEl.hidden) render();
      });
    },

    // Treffer unter den eigenen Orten, sortiert nach Relevanz.
    matchPois(query, limit = Infinity) {
      const q = normalize(query).trim();
      if (!q) return App.state.pois || [];
      const words = q.split(/\s+/);
      return (App.state.pois || [])
        .map((poi) => {
          const title = normalize(poi.title);
          const category = App.categories ? normalize(App.categories.get(poi.category).name) : "";
          const rest = `${normalize(poi.address)} ${category} ${normalize(poi.description)} ${normalize(poi.author)}`;
          if (!words.every((w) => title.includes(w) || rest.includes(w))) return null;
          const score = title.startsWith(q) ? 0 : title.includes(q) ? 1 : words.every((w) => title.includes(w)) ? 2 : 3;
          return { poi, score };
        })
        .filter(Boolean)
        .sort((a, b) => a.score - b.score || a.poi.title.localeCompare(b.poi.title, "de"))
        .slice(0, limit)
        .map((m) => m.poi);
    },

    setQuery(value) {
      if (input.value !== value) input.value = value;
      search.query = value.trim();
      clearBtn.hidden = !value;
      App.emit("search:changed", search.query);

      clearTimeout(debounceTimer);
      if (controller) controller.abort();
      addressResults = [];

      if (!search.query) {
        addressState = "idle";
        close();
        return;
      }

      if (search.query.length >= 3) {
        addressState = "loading";
        debounceTimer = setTimeout(searchAddresses, 400);
      } else {
        addressState = "idle";
      }
      render();
      open();
    },

    registerPlaceAction(action) {
      placeActions.push(action);
      placeActions.sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
    },

    // Zeigt eine Adresse (kein POI) mit Marker und Infofenster auf der Karte.
    showPlace(place) {
      const map = App.map;
      if (placeMarker) placeMarker.remove();
      currentPlace = place;
      // Rote Stecknadel wie in Apple Karten.
      placeMarker = L.marker([place.lat, place.lng], {
        icon: L.divIcon({
          className: "poi-marker place-marker is-selected",
          html: `<div class="pin" style="--pin-color:#FF3B30"><span class="pin-head">${App.icon("map-pin")}</span></div>`,
          iconSize: [34, 42],
          iconAnchor: [17, 42],
          popupAnchor: [0, -40],
        }),
        title: place.name,
        zIndexOffset: 600,
      }).addTo(map);

      const buttons = placeActions
        .map((a) => `<button type="button" class="action-btn ${a.className || ""}" data-place-action="${a.id}">${a.label}</button>`)
        .join("");
      placeMarker.bindPopup(
        `<article class="poi-popup">
          <span class="cat-badge cat-badge-neutral">${App.icon("map-pin")}Adresse</span>
          <h3 class="poi-title">${escapeHtml(place.name)}</h3>
          ${place.address ? `<p class="poi-desc">${escapeHtml(place.address)}</p>` : ""}
          <p class="poi-hint">Hier gibt es noch keinen POI. Möchtest du einen anlegen?</p>
          <div class="popup-actions">${buttons}</div>
        </article>`,
        { maxWidth: 320, minWidth: 320, offset: [0, 0], autoPanPaddingTopLeft: [40, 90], autoPanPaddingBottomRight: [40, 100], className: "poi-popup-wrapper" }
      );
      placeMarker.on("popupclose", () => {
        // Marker verschwindet, sobald das Infofenster geschlossen wird.
        setTimeout(() => {
          if (placeMarker && !placeMarker.isPopupOpen()) {
            placeMarker.remove();
            placeMarker = null;
          }
        }, 0);
      });

      const marker = placeMarker;
      const offsetY = Math.round(Math.min(160, map.getSize().y * 0.16));
      App.flyTo([place.lat, place.lng], 17, () => marker === placeMarker && marker.openPopup(), { offsetY });
    },
  });

  async function searchAddresses() {
    controller = new AbortController();
    const { signal } = controller;
    try {
      addressResults = await App.nominatim.search(search.query, signal);
      if (signal.aborted) return;
      addressState = "done";
    } catch (err) {
      if (signal.aborted) return;
      addressState = "error";
    }
    render();
  }

  function render() {
    const poiMatches = search.matchPois(search.query, 6);
    items = [
      ...poiMatches.map((poi) => ({ type: "poi", poi })),
      ...addressResults.map((place) => ({ type: "place", place })),
    ];
    activeIndex = items.length ? 0 : -1;

    let html = `<div class="search-section">Meine Orte</div>`;
    html += poiMatches.length
      ? poiMatches
          .map((poi, i) => {
            const cat = App.categories.get(poi.category);
            const hiddenNote = App.categories.isHidden(poi.category) ? " · ausgeblendet" : "";
            return `<div class="search-item" role="option" data-index="${i}" id="search-item-${i}">
              ${App.categories.iconHtml(poi.category, "small")}
              <div class="search-text">
                <div class="search-title">${escapeHtml(poi.title)}</div>
                <div class="search-sub">${escapeHtml(cat.name)}${poi.address ? " · " + escapeHtml(poi.address) : ""}${hiddenNote}</div>
              </div>
            </div>`;
          })
          .join("")
      : `<div class="search-empty">Keine passenden Orte.</div>`;

    html += `<div class="search-section">Adressen</div>`;
    if (addressState === "loading") {
      html += `<div class="search-empty">Adressen werden gesucht …</div>`;
    } else if (addressState === "error") {
      html += `<div class="search-empty search-error">Die Adresssuche ist gerade nicht erreichbar.</div>`;
    } else if (addressState === "idle") {
      html += `<div class="search-empty">Mindestens 3 Zeichen eingeben.</div>`;
    } else if (!addressResults.length) {
      html += `<div class="search-empty">Keine Adressen in ${escapeHtml(App.config.city.name)} gefunden.</div>`;
    } else {
      html += addressResults
        .map((place, j) => {
          const i = poiMatches.length + j;
          return `<div class="search-item" role="option" data-index="${i}" id="search-item-${i}">
            <span class="cat-icon small place-icon" aria-hidden="true">${App.icon("map-pin")}</span>
            <div class="search-text">
              <div class="search-title">${escapeHtml(place.name)}</div>
              <div class="search-sub">${escapeHtml(place.address)}</div>
            </div>
          </div>`;
        })
        .join("");
      html += `<div class="search-attribution">Adressen: © OpenStreetMap / Nominatim</div>`;
    }

    resultsEl.innerHTML = html;
    highlight();
  }

  function highlight() {
    resultsEl.querySelectorAll(".search-item").forEach((el) => {
      const active = Number(el.dataset.index) === activeIndex;
      el.classList.toggle("active", active);
      el.setAttribute("aria-selected", String(active));
      if (active) el.scrollIntoView({ block: "nearest" });
    });
    input.setAttribute("aria-activedescendant", activeIndex >= 0 ? `search-item-${activeIndex}` : "");
  }

  function open() {
    resultsEl.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  function close() {
    resultsEl.hidden = true;
    input.setAttribute("aria-expanded", "false");
  }

  function onKeyDown(e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!items.length) return;
      e.preventDefault();
      open();
      activeIndex = (activeIndex + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      highlight();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0) select(activeIndex);
    } else if (e.key === "Escape") {
      close();
    }
  }

  function select(index) {
    const item = items[index];
    if (!item) return;
    close();
    input.blur();
    if (item.type === "poi") {
      const { poi } = item;
      if (App.categories.show(poi.category)) {
        App.toast(`Kategorie „${App.categories.get(poi.category).name}“ wurde wieder eingeblendet.`);
      }
      App.pois.openPopup(poi.id, { fly: true });
    } else {
      search.showPlace(item.place);
    }
  }
})();
