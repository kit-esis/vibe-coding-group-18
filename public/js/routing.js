// Aufgabe 5: Routenplanung vom eigenen Standort zu einem Ort (OSRM von OpenStreetMap).
(function () {
  const { escapeHtml } = App;

  const MODES = [
    { id: "foot", label: "Zu Fuß", icon: "🚶", symbol: "footprints", profile: "routed-foot" },
    { id: "bike", label: "Fahrrad", icon: "🚲", symbol: "bike", profile: "routed-bike" },
    { id: "car", label: "Auto", icon: "🚗", symbol: "car", profile: "routed-car" },
  ];

  // ---------- OSRM-Anbindung (wird auch von den Touren genutzt) ----------
  App.osrm = {
    MODES,

    mode(id) {
      return MODES.find((m) => m.id === id) || MODES[0];
    },

    // points: [{lat, lng}, ...] -> { distance (m), duration (s), latlngs, legs }
    async route(points, modeId, signal) {
      const mode = App.osrm.mode(modeId);
      const coords = points.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(";");
      const url = `https://routing.openstreetmap.de/${mode.profile}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false`;

      const timeout = new AbortController();
      const timer = setTimeout(() => timeout.abort(), 20000);
      const onAbort = () => timeout.abort();
      if (signal) signal.addEventListener("abort", onAbort);
      try {
        const response = await fetch(url, { signal: timeout.signal });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data || data.code !== "Ok" || !data.routes || !data.routes.length) {
          const reason = data && data.code === "NoRoute" ? "Es wurde kein Weg gefunden." : "Der Routing-Dienst hat keine Route geliefert.";
          throw new Error(reason);
        }
        const route = data.routes[0];
        return {
          distance: route.distance,
          duration: route.duration,
          latlngs: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
          legs: (route.legs || []).map((leg) => ({ distance: leg.distance, duration: leg.duration })),
        };
      } catch (err) {
        if (signal && signal.aborted) throw err;
        if (err.name === "AbortError") throw new Error("Der Routing-Dienst antwortet nicht.");
        if (err instanceof TypeError) throw new Error("Der Routing-Dienst ist nicht erreichbar.");
        throw err;
      } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener("abort", onAbort);
      }
    },
  };

  // ---------- Standort ----------
  function geolocationError(err) {
    if (!err || err.code === undefined) return err;
    const messages = {
      1: "Du hast den Zugriff auf deinen Standort nicht erlaubt. Erlaube ihn in den Einstellungen deines Browsers (bzw. unter macOS in den Systemeinstellungen → Datenschutz & Sicherheit → Ortungsdienste) und versuche es erneut.",
      2: "Dein Standort konnte gerade nicht bestimmt werden. Prüfe, ob die Ortungsdienste deines Geräts eingeschaltet sind.",
      3: "Die Standortbestimmung hat zu lange gedauert. Bitte versuche es erneut.",
    };
    return new Error(messages[err.code] || "Dein Standort konnte nicht bestimmt werden.");
  }

  function getPosition() {
    if (!window.isSecureContext) {
      return Promise.reject(new Error("Der Standort kann nur über eine sichere Verbindung (https://) abgefragt werden."));
    }
    if (!navigator.geolocation) {
      return Promise.reject(new Error("Dein Browser unterstützt keine Standortbestimmung."));
    }
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        (err) => reject(geolocationError(err)),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
      );
    });
  }

  App.geo = { getPosition };

  // Route wie in Apple Karten: blaue Linie mit weißem Rand.
  App.routeLines = function (latlngs, { dashed = false } = {}) {
    const common = { interactive: false, lineCap: "round", lineJoin: "round" };
    return [
      L.polyline(latlngs, { ...common, color: "#ffffff", weight: 10, opacity: 1, dashArray: dashed ? "1 14" : null }),
      L.polyline(latlngs, { ...common, color: "#0088FF", weight: 6, opacity: 1, dashArray: dashed ? "1 14" : null }),
    ];
  };

  // Entfernung und Dauer als zwei große Kennzahlen.
  App.routeStatsHtml = function (distance, duration, prefix = "") {
    return `<div class="route-stats">
        <div class="stat"><span class="stat-label">Entfernung</span><span class="stat-value">${prefix}${App.formatDistance(distance)}</span></div>
        <div class="stat"><span class="stat-label">Dauer</span><span class="stat-value">${prefix}${App.formatDuration(duration)}</span></div>
      </div>`;
  };

  // ---------- Route zum Ziel ----------
  let layer = null;
  let panel, info;
  let target = null;
  let origin = null;
  let mode = localStorage.getItem("stadtapp.routeMode") || "foot";
  let controller = null;

  const routing = (App.routing = {
    init() {
      panel = document.getElementById("route-panel");
      info = document.getElementById("route-info");

      document.getElementById("route-modes").innerHTML = MODES.map(
        (m) => `<button type="button" class="mode-tab" role="radio" data-mode="${m.id}" aria-checked="false">
          ${App.icon(m.symbol)}<span>${m.label}</span></button>`
      ).join("");
      document.getElementById("route-modes").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-mode]");
        if (!btn || btn.dataset.mode === mode) return;
        mode = btn.dataset.mode;
        localStorage.setItem("stadtapp.routeMode", mode);
        renderModes();
        calculate();
      });
      document.getElementById("route-close").addEventListener("click", () => routing.clear());
      info.addEventListener("click", (e) => {
        if (e.target.closest("[data-route-retry]")) {
          origin = null;
          calculate();
        }
      });

      App.pois.registerAction({
        id: "route",
        label: `${App.icon("navigation")}<span>Route hierher</span>`,
        order: 10,
        className: "btn-primary",
        handler: (poi) => routing.routeTo({ lat: poi.lat, lng: poi.lng, name: poi.title }),
      });
      App.search.registerPlaceAction({
        id: "route",
        label: `${App.icon("navigation")}<span>Route hierher</span>`,
        order: 10,
        className: "btn-primary",
        handler: (place) => routing.routeTo({ lat: place.lat, lng: place.lng, name: place.name }),
      });
    },

    routeTo(destination) {
      App.emit("route:starting");
      target = destination;
      App.map.closePopup();
      document.getElementById("route-title").textContent = `Route zu ${destination.name}`;
      panel.hidden = false;
      calculate();
    },

    clear() {
      if (controller) controller.abort();
      if (layer) layer.remove();
      layer = null;
      target = null;
      panel.hidden = true;
    },

    isActive() {
      return Boolean(target);
    },
  });

  function renderModes() {
    const tabs = document.getElementById("route-modes");
    tabs.style.setProperty("--n", MODES.length);
    tabs.style.setProperty("--i", Math.max(0, MODES.findIndex((m) => m.id === mode)));
    tabs.querySelectorAll("[data-mode]").forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-checked", String(active));
    });
  }

  function showStatus(text) {
    info.innerHTML = `<div class="route-status"><span class="spinner" aria-hidden="true"></span>${escapeHtml(text)}</div>`;
  }

  function showError(message) {
    info.innerHTML = `<div class="route-error">${App.icon("circle-alert")}<span>${escapeHtml(message)}</span></div>
      <button type="button" class="btn btn-sm" data-route-retry>Erneut versuchen</button>`;
  }

  async function calculate() {
    renderModes();
    if (controller) controller.abort();
    controller = new AbortController();
    const { signal } = controller;
    const destination = target;

    try {
      if (!origin) {
        showStatus("Dein Standort wird ermittelt …");
        origin = await getPosition();
        // Standort nach 2 Minuten neu abfragen.
        const used = origin;
        setTimeout(() => {
          if (origin === used) origin = null;
        }, 120000);
      }
      if (signal.aborted) return;
      showStatus("Route wird berechnet …");
      const route = await App.osrm.route([origin, destination], mode, signal);
      if (signal.aborted) return;
      const far = L.latLng(origin.lat, origin.lng).distanceTo(App.config.city.center) > 50000;
      info.innerHTML = `
        ${App.routeStatsHtml(route.distance, route.duration)}
        ${far ? `<p class="route-note">Hinweis: Du bist gerade weit von ${escapeHtml(App.config.city.name)} entfernt.</p>` : ""}`;
      // Erst jetzt zeichnen: Die Karte der Route hat ihre endgültige Höhe.
      draw(route, origin, destination);
    } catch (err) {
      if (signal.aborted) return;
      if (layer) layer.remove();
      layer = null;
      showError(err.message);
    }
  }

  function draw(route, from, to) {
    if (layer) layer.remove();
    layer = L.featureGroup(App.routeLines(route.latlngs)).addTo(App.map);
    L.circleMarker([to.lat, to.lng], { radius: 6, color: "#ffffff", weight: 3, fillColor: "#0088FF", fillOpacity: 1, interactive: false }).addTo(layer);
    App.showMyPosition(from);

    const isMobile = window.matchMedia("(max-width: 640px)").matches;
    // Die Route bleibt zwischen Suchleiste (oben, samt Platz für den Marker am Ziel) und
    // Routen-Karte (unten) sichtbar. Auf sehr niedrigen Bildschirmen behält sie mindestens
    // 120 px Höhe und läuft dann unter die Karte.
    const top = App.chrome().top + 50;
    const card = panel.offsetParent ? panel.offsetParent.clientHeight - panel.offsetTop + 16 : 60;
    const bottom = Math.max(60, Math.min(card, App.map.getSize().y - top - 120));
    App.fitBounds(layer.getBounds(), {
      points: route.latlngs.concat([[from.lat, from.lng], [to.lat, to.lng]]),
      paddingTopLeft: [isMobile ? 30 : 60, top],
      paddingBottomRight: [isMobile ? 30 : 60, bottom],
      maxZoom: 17,
      animate: !App.prefersReducedMotion(),
    });
  }
})();
