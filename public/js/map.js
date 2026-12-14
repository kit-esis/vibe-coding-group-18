// Aufgabe 1: Interaktive Leaflet-Karte mit OpenStreetMap-Daten.
(function () {
  const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende';
  const CARTO = '&copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>';

  // Kartenstile. Alle zeigen OpenStreetMap-Daten, nur die Darstellung unterscheidet sich.
  const STYLES = [
    {
      id: "modern",
      name: "Modern",
      url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
      options: { subdomains: "abcd", maxZoom: 20, attribution: `${OSM} ${CARTO}` },
    },
    {
      id: "hell",
      name: "Hell",
      url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
      options: { subdomains: "abcd", maxZoom: 20, attribution: `${OSM} ${CARTO}` },
    },
    {
      id: "osm",
      name: "Klassisch",
      url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      options: { maxZoom: 19, attribution: OSM },
    },
  ];
  const STORAGE_KEY = "stadtapp.mapStyle";
  const LABEL_ZOOM = 16; // ab dieser Zoomstufe stehen die Namen neben den Markern

  let tileLayer = null;
  let styleId = null;
  let locateMarker = null;

  App.mapStyles = STYLES;

  App.initMap = function () {
    const { center, zoom } = App.config.city;
    const reduced = App.prefersReducedMotion();
    // Bei reduzierter Bewegung springt die Karte, statt zu zoomen.
    const map = L.map("map", {
      zoomControl: false,
      attributionControl: false,
      zoomAnimation: !reduced,
      maxZoom: 19,
    }).setView(center, zoom);

    L.control
      .attribution({ position: "bottomleft", prefix: '<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>' })
      .addTo(map);

    // Leaflet verschiebt die Karte für Infofenster (autoPan) immer animiert.
    // Bei reduzierter Bewegung wird daraus ein Sprung.
    if (reduced) {
      const panBy = map.panBy;
      map.panBy = function (offset, options) {
        return panBy.call(this, offset, { ...options, animate: false });
      };
    }

    App.map = map;

    const saved = localStorage.getItem(STORAGE_KEY);
    setStyle(STYLES.some((s) => s.id === saved) ? saved : App.config.mapStyle);

    const updateLabels = () => map.getContainer().classList.toggle("show-labels", map.getZoom() >= LABEL_ZOOM);
    map.on("zoomend", updateLabels);
    updateLabels();

    bindControls(map);
    return map;
  };

  function styleById(id) {
    return STYLES.find((s) => s.id === id) || STYLES[0];
  }

  function setStyle(id) {
    const style = styleById(id);
    if (style.id === styleId) return;
    if (tileLayer) tileLayer.remove();
    tileLayer = L.tileLayer(style.url, { ...style.options, className: `tiles-${style.id}` }).addTo(App.map);
    styleId = style.id;
    App.map.getContainer().dataset.mapStyle = style.id;
    renderStyleOptions();
  }

  // Vorschau: die Kachel, in der die Stadtmitte liegt.
  function previewUrl(style) {
    const z = 14;
    const [lat, lng] = App.config.city.center;
    const n = 2 ** z;
    const x = Math.floor(((lng + 180) / 360) * n);
    const rad = (lat * Math.PI) / 180;
    const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
    return style.url.replace("{s}", "a").replace("{z}", z).replace("{x}", x).replace("{y}", y).replace("{r}", "@2x");
  }

  function renderStyleOptions() {
    const el = document.getElementById("style-options");
    if (!el) return;
    el.innerHTML = STYLES.map(
      (s) => `<button type="button" class="style-option" role="radio" aria-checked="${s.id === styleId}" data-style="${s.id}">
        <span class="style-thumb"><img src="${previewUrl(s)}" alt="" loading="lazy" draggable="false"></span>
        <span class="style-name">${App.escapeHtml(s.name)}</span>
      </button>`
    ).join("");
  }

  function bindControls(map) {
    const panel = document.getElementById("style-panel");
    const styleBtn = document.getElementById("btn-map-style");

    const setPanel = (open) => {
      panel.hidden = !open;
      styleBtn.setAttribute("aria-expanded", String(open));
      styleBtn.classList.toggle("active", open);
    };

    document.getElementById("zoom-in").addEventListener("click", () => map.zoomIn(1));
    document.getElementById("zoom-out").addEventListener("click", () => map.zoomOut(1));
    styleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setPanel(panel.hidden);
    });
    document.getElementById("style-close").addEventListener("click", () => setPanel(false));
    document.getElementById("style-options").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-style]");
      if (!btn) return;
      setStyle(btn.dataset.style);
      localStorage.setItem(STORAGE_KEY, btn.dataset.style);
    });
    document.addEventListener("click", (e) => {
      if (!panel.hidden && !e.target.closest("#style-panel, #btn-map-style")) setPanel(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !panel.hidden) setPanel(false);
    });

    document.getElementById("btn-locate").addEventListener("click", locate);

    // Steuerelemente sollen keine Klicks oder Scrolls an die Karte weitergeben.
    const controls = document.getElementById("map-controls");
    L.DomEvent.disableClickPropagation(controls);
    L.DomEvent.disableScrollPropagation(controls);
  }

  async function locate() {
    const btn = document.getElementById("btn-locate");
    if (btn.classList.contains("loading")) return;
    btn.classList.add("loading");
    try {
      const pos = await App.geo.getPosition();
      App.showMyPosition(pos);
      App.flyTo([pos.lat, pos.lng], 16);
      btn.classList.add("active");
      if (L.latLng(pos.lat, pos.lng).distanceTo(App.config.city.center) > 50000) {
        App.toast(`Du bist gerade nicht in ${App.config.city.name}.`);
      }
    } catch (err) {
      App.toast(err.message, "error", 7000);
    } finally {
      btn.classList.remove("loading");
    }
  }

  // Blauer Punkt für den eigenen Standort (auch von der Routenplanung genutzt).
  App.showMyPosition = function (pos) {
    if (locateMarker) locateMarker.remove();
    locateMarker = L.marker([pos.lat, pos.lng], {
      icon: L.divIcon({ className: "me-marker", html: '<span class="me-halo"></span><span class="me-dot"></span>', iconSize: [22, 22], iconAnchor: [11, 11] }),
      title: "Dein Standort",
      interactive: false,
      keyboard: false,
      zIndexOffset: -100,
    }).addTo(App.map);
  };

  // Fliegt zu einer Position und ruft danach "done" auf. Startet währenddessen
  // ein neuer Flug, wird der alte Callback verworfen.
  // offsetY: Der Ort landet so viele Pixel unterhalb der Mitte – Platz für das
  // Infofenster darüber, damit die Karte danach nicht noch einmal nachrücken muss.
  let flightId = 0;
  App.flyTo = function (latlng, minZoom, done, { offsetY = 0 } = {}) {
    const map = App.map;
    const zoom = Math.max(map.getZoom(), minZoom);
    const target = offsetY
      ? map.unproject(map.project(L.latLng(latlng), zoom).subtract([0, offsetY]), zoom)
      : L.latLng(latlng);
    const id = ++flightId;
    if ((map.getCenter().distanceTo(target) < 2 && map.getZoom() === zoom) || App.prefersReducedMotion()) {
      map.setView(target, zoom, { animate: false });
      if (done) done();
      return;
    }
    map.once("moveend", () => {
      if (id === flightId && done) done();
    });
    map.flyTo(target, zoom, { duration: 0.7 });
  };
})();
