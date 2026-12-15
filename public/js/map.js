// Aufgabe 1: Interaktive Leaflet-Karte mit OpenStreetMap-Daten.
// Zusätzlich optional Google- und Apple-Karten, wenn ein Schlüssel hinterlegt ist.
(function () {
  const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende';
  const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  const { googleMapsKey, mapkitToken } = App.config;

  // Kartenstile. „Modern“ nutzt die frei verfügbaren OpenStreetMap-Kacheln (kein API-Key nötig)
  // und zeichnet sie per CSS-Filter ruhiger (siehe .tiles-modern in app.css).
  // Google und Apple liefern eigene Karten und brauchen einen Schlüssel (siehe config.js).
  const STYLES = [
    { id: "modern", name: "Modern", url: OSM_TILES, options: { maxZoom: 19, attribution: OSM } },
    googleMapsKey && { id: "google", name: "Satellit", createLayer: createGoogleLayer },
    mapkitToken && { id: "apple", name: "Apple", createLayer: createAppleLayer },
  ].filter(Boolean);
  const STORAGE_KEY = "stadtapp.mapStyle";
  const LABEL_ZOOM = 16; // ab dieser Zoomstufe stehen die Namen neben den Markern

  let tileLayer = null;
  let styleId = null;
  let locateMarker = null;
  let stopWheelZoom = null; // hält das eigene Mausrad-Zoomen an (gesetzt in enableSmoothWheelZoom)

  // Auf hochauflösenden Bildschirmen bleiben die Kacheln auch zwischen zwei Zoomstufen scharf.
  // Dort darf die Karte auf jeder Zwischenstufe stehen bleiben – wie in Apple Karten.
  const restsAnywhere = () => (window.devicePixelRatio || 1) >= 1.5;

  // Kacheln schon knapp außerhalb des sichtbaren Bereichs laden (edgeBuffer in Kacheln),
  // damit beim Verschieben keine leeren Flächen aufblitzen.
  const BufferedTiles = L.TileLayer.extend({
    _getTiledPixelBounds(center) {
      const bounds = L.TileLayer.prototype._getTiledPixelBounds.call(this, center);
      const pad = this.getTileSize().multiplyBy(this.options.edgeBuffer || 0);
      return new L.Bounds(bounds.min.subtract(pad), bounds.max.add(pad));
    },
  });

  // ---------- Drehen ----------
  // Die Karte lässt sich drehen (Plugin leaflet-rotate, siehe server.js). Wie in Apple Karten:
  // zwei Finger drehen, am Computer Ziehen mit rechter Maustaste oder Strg; der Kompass erscheint,
  // sobald die Karte nicht mehr nach Norden zeigt, und richtet sie per Tipp wieder aus.
  const ROTATE_START = 12; // Grad: erst ab dieser Drehung der Finger dreht die Karte mit
  const NORTH_SNAP = 7; // Grad: so nah an Norden rastet die Karte beim Loslassen ein
  const TURN_RADIUS = 120; // px: liegen die Finger enger, zählt ihre Drehung anteilig weniger
  // Fehlt das Plugin (z. B. nach git pull ohne npm install), läuft die Karte ohne Drehen weiter.
  const CAN_ROTATE = !!(L.Map.TouchGestures && L.Map.prototype.setBearing);

  const wrap180 = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;

  // Drehung der Karte in Grad, -180 bis 180 (positiv: im Uhrzeigersinn gedreht).
  App.bearing = function () {
    return App.map && CAN_ROTATE ? wrap180(App.map.getBearing()) : 0;
  };

  // Ein Versatz auf dem Bildschirm (px) als Versatz in der Karte, die gedreht sein kann.
  App.toMapOffset = function (offset) {
    const theta = (App.bearing() * Math.PI) / 180;
    return theta ? L.point(offset).rotate(-theta) : L.point(offset);
  };

  // Zurück nach Norden. Je weiter die Karte gedreht ist, desto länger die Drehung (bis 0,5 s).
  App.resetNorth = function () {
    const map = App.map;
    const angle = Math.abs(App.bearing());
    // Halten gerade Finger oder Maus die Karte, drehen sie weiter; dann nichts tun.
    if (!angle || map.touchGestures._gesture || App.mouseRotating) return;
    if (App.prefersReducedMotion()) map.setBearing(0);
    else map.setBearing(0, { animate: true, duration: 0.25 + (0.25 * angle) / 180, easeLinearity: 0.35 });
  };

  // Nach einer Drehgeste: Liegt die Karte fast genau nach Norden, rastet sie dort ein.
  function settleBearing(map) {
    if (map._animatingZoom) return map.once("zoomend", () => settleBearing(map));
    const angle = Math.abs(App.bearing());
    if (angle && angle < NORTH_SNAP) App.resetNorth();
  }

  // Zwei-Finger-Geste: Zoomen und Drehen zugleich. Ersetzt die Bewegung des Plugins:
  // - Drehen setzt erst ein, wenn sich die Finger um ROTATE_START gedreht haben – beim reinen
  //   Zoomen bleibt die Karte gerade. Danach folgt sie den Fingern ohne Sprung.
  // - Die Stelle zwischen den Fingern bleibt unter den Fingern (auch gedreht).
  // - Leaflet hängt ans Loslassen sonst immer eine 250-ms-Animation, in der die Karte keine
  //   Eingaben annimmt. Liegt der Zoom im erlaubten Bereich, ist sie überflüssig.
  // - Liegen die Finger eng beieinander (Zoomen heraus), ändert schon ein kleiner Versatz
  //   ihren Winkel stark. Bis zum Einsetzen zählt die Drehung deshalb nach Abstand gewichtet,
  //   und beim kräftigen Zoomen liegt die Schwelle höher.
  // - Danach dreht jede Bewegung die Karte um ihren Anteil weiter (nicht absolut), so springt
  //   nichts, falls zwischendurch etwas anderes die Karte gedreht hat.
  const startGesture = CAN_ROTATE && L.Map.TouchGestures.prototype._onTouchStart;
  const fingerAngle = (a, b) => (Math.atan2(a.clientY - b.clientY, a.clientX - b.clientX) * 180) / Math.PI;
  if (CAN_ROTATE) L.Map.TouchGestures.include({
    _onTouchStart(e) {
      const idle = !this._gesture;
      startGesture.call(this, e);
      if (!idle || !this._gesture) return;
      this._turn = 0;
      this._turning = false;
      this._lastAngle = fingerAngle(e.touches[0], e.touches[1]);
    },

    _onTouchMove(e) {
      if (!e.touches || e.touches.length !== 2 || !this._gesture) return;
      const map = this._map;
      L.DomEvent.preventDefault(e);
      const p1 = map.mouseEventToContainerPoint(e.touches[0]);
      const p2 = map.mouseEventToContainerPoint(e.touches[1]);

      let turned = false;
      if (this._rotating) {
        const angle = fingerAngle(e.touches[0], e.touches[1]);
        const step = wrap180(angle - this._lastAngle);
        this._lastAngle = angle;
        if (this._turning) {
          if (step) map.setBearing(map.getBearing() + step);
          turned = true;
        } else {
          const dist = p1.distanceTo(p2);
          this._turn += step * Math.min(1, dist / TURN_RADIUS);
          // Wer deutlich zoomt, will meist nicht drehen: bis doppelte Schwelle bei Faktor 2.
          const zoomed = Math.min(2, Math.max(dist / this._startDist, this._startDist / dist));
          if (Math.abs(this._turn) >= ROTATE_START * zoomed) this._turning = turned = true;
        }
      }
      if (!this._zooming) return;

      const scale = p1.distanceTo(p2) / this._startDist;
      const delta = p1.add(p2).divideBy(2).subtract(this._centerPoint);
      if (scale === 1 && !delta.x && !delta.y && !turned) return;
      this._zoom = map.getScaleZoom(scale, this._startZoom);
      if (
        !map.options.bounceAtZoomLimits &&
        ((this._zoom < map.getMinZoom() && scale < 1) || (this._zoom > map.getMaxZoom() && scale > 1))
      ) {
        this._zoom = map._limitZoom(this._zoom);
      }
      this._center = map.unproject(
        map.project(this._pinchStartLatLng, this._zoom).subtract(App.toMapOffset(delta)),
        this._zoom
      );
      if (!this._moved) {
        map._moveStart(true, false);
        this._moved = true;
      }
      L.Util.cancelAnimFrame(this._animRequest);
      this._animRequest = L.Util.requestAnimFrame(
        () => map._move(this._center, this._zoom, { pinch: true, round: false }),
        this,
        true
      );
    },

    _onTouchEnd() {
      const map = this._map;
      L.DomEvent.off(document, "touchmove", this._onTouchMove, this);
      L.DomEvent.off(document, "touchend touchcancel", this._onTouchEnd, this);
      L.Util.cancelAnimFrame(this._animRequest);
      const active = !!this._gesture && this._moved;
      const turned = this._turning;
      delete this._gesture;
      this._zooming = this._rotating = this._turning = false;
      if (active) {
        const zoom = map._limitZoom(this._zoom);
        if (zoom === this._zoom) {
          map._move(this._center, zoom);
          map._moveEnd(true);
        } else if (map.options.zoomAnimation) {
          map._animateZoom(this._center, zoom, true, map.options.zoomSnap); // federt an der Zoomgrenze zurück
        } else {
          map._resetView(this._center, zoom);
        }
      }
      if (turned) settleBearing(map);
    },
  });

  App.mapStyles = STYLES;

  App.initMap = function () {
    const { center, zoom } = App.config.city;
    const reduced = App.prefersReducedMotion();
    // Bei reduzierter Bewegung springt die Karte, statt zu zoomen.
    const map = L.map("map", {
      zoomControl: false,
      attributionControl: false,
      zoomAnimation: !reduced,
      // Mausrad/Trackpad: eigenes stufenloses Zoomen (siehe unten) statt Leaflets Stufen
      scrollWheelZoom: reduced,
      // Stufenlos: Nach einer Fingergeste bleibt die Karte dort stehen, wo man loslässt.
      zoomSnap: reduced ? 1 : 0,
      zoomDelta: 1,
      minZoom: Math.max(3, zoom - 6),
      maxZoom: 19,
      // Verschieben gleitet länger und weicher aus (Leaflets Standard bremst sehr abrupt).
      inertia: !reduced,
      inertiaDeceleration: 1800,
      inertiaMaxSpeed: 750,
      easeLinearity: 0.3,
      // Ohne Kontextmenü-Simulation: Ein langsamer Tipp auf einen Marker zählt als Tipp.
      tapHold: false,
      // Drehen (leaflet-rotate): mit zwei Fingern; Maus siehe enableMouseRotate. Ohne Neigen,
      // ohne die Steuerung des Plugins (eigener Kompass) und ohne Umschalt + Mausrad.
      rotate: true,
      bearing: 0,
      touchRotate: true,
      touchPitch: false,
      pitchDrag: false,
      shiftKeyRotate: false,
      rotateControl: false,
      // Das Plugin schaltet das Nachfedern an der Zoomgrenze ab; Leaflets Standard bleibt.
      bounceAtZoomLimits: true,
    }).setView(center, zoom);
    if (!reduced) stopWheelZoom = enableSmoothWheelZoom(map);
    if (CAN_ROTATE) enableMouseRotate(map);

    L.control
      .attribution({ position: "bottomleft", prefix: '<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>' })
      .addTo(map);

    // Rückt die Karte für ein Infofenster nach (autoPan), gleitet sie etwas länger und weicher
    // als Leaflets fester 250-ms-Schub. Bei reduzierter Bewegung springt sie.
    let autoPanning = false;
    map.on("autopanstart", () => {
      autoPanning = true;
    });
    const panBy = map.panBy;
    map.panBy = function (offset, options) {
      let opts = options;
      if (autoPanning) {
        opts = { duration: 0.4, easeLinearity: 0.25, ...options };
        autoPanning = false;
      }
      return panBy.call(this, offset, reduced ? { ...opts, animate: false } : opts);
    };

    App.map = map;

    // Ändert der Kartenrahmen seine Größe, ohne dass das Fenster es meldet (die
    // Home-Bildschirm-App wächst kurz nach dem Start auf die volle Höhe), zieht die Karte nach.
    if ("ResizeObserver" in window) {
      new ResizeObserver(() => {
        const box = map.getContainer();
        const size = map.getSize();
        if (box.clientWidth !== size.x || box.clientHeight !== size.y) map.invalidateSize({ debounceMoveend: true });
      }).observe(map.getContainer());
    }

    const saved = localStorage.getItem(STORAGE_KEY);
    setStyle(STYLES.some((s) => s.id === saved) ? saved : App.config.mapStyle);

    const updateLabels = () => map.getContainer().classList.toggle("show-labels", map.getZoom() >= LABEL_ZOOM);
    map.on("zoom zoomend", updateLabels);
    updateLabels();

    // Auf dem Smartphone weicht die Kartensteuerung dem Infofenster aus.
    map.on("popupopen", () => document.body.classList.add("popup-open"));
    map.on("popupclose", () => document.body.classList.remove("popup-open"));

    bindControls(map);
    return map;
  };

  // Stufenloses Zoomen mit Mausrad und Trackpad.
  // Leaflet zoomt sonst in ganzen Stufen mit je einer eigenen Animation. Hier folgt der Zoom
  // einer gedämpften Feder: Sie beschleunigt und bremst weich, behält ihr Tempo, wenn neue
  // Eingaben kommen, und die Stelle unter dem Mauszeiger bleibt stehen.
  // - Mausrad: Jeder Rastschritt ist genau eine Stufe, als eine durchgehende Bewegung.
  // - Trackpad (Scrollen und Pinch): Der Zoom folgt den Fingern direkt. Auf hochauflösenden
  //   Bildschirmen bleibt er danach stehen; sonst gleitet er auf die nächste ganze Stufe,
  //   weil die Kacheln nur dort scharf sind.
  function enableSmoothWheelZoom(map) {
    const FOLLOW = 30; // Federhärte, solange die Finger auf dem Trackpad sind (folgt fast direkt)
    const GLIDE = 16; // Federhärte für Rad-Schritte und das Ausgleiten (ca. 300 ms)
    const IDLE_MS = 120; // so lange ohne Eingabe gilt die Geste als beendet
    const TRACKPAD_PX_PER_LEVEL = 140;
    const PINCH_LEVEL_PER_PX = 0.0144;
    const MAX_STEP = 0.5; // größter Zoomsprung durch ein einzelnes Ereignis

    let z = 0; // aktueller Zoom
    let v = 0; // Tempo in Stufen pro Sekunde
    let goal = 0;
    let kind = null; // "wheel" | "trackpad" | "pinch", pro Geste einmal bestimmt
    let gestureStart = 0;
    let direction = 0;
    let active = false; // kommen gerade Eingaben?
    let frame = null;
    let lastTime = 0;
    let moved = false;
    let own = false; // true, während die Schleife selbst "movestart" auslöst
    let anchorPx = null;
    let anchorLatLng = null;
    let idleTimer = null;
    let lastEventTime = 0;

    const clamp = (zoom) => Math.min(map.getMaxZoom(), Math.max(map.getMinZoom(), zoom));

    map.getContainer().addEventListener(
      "wheel",
      (e) => {
        e.preventDefault(); // verhindert auch das Seiten-Zoomen beim Trackpad-Pinch
        if (map._animatingZoom) return;
        // Rohwerte lesen: Leaflets getWheelDelta hängt von Betriebssystem und Pixeldichte ab.
        const px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 100 : e.deltaY;
        if (!px) return;
        if (frame === null) start();
        const dir = px < 0 ? 1 : -1;
        if (!active) {
          const notch = e.wheelDeltaY && Math.abs(e.wheelDeltaY) >= 120 && e.wheelDeltaY % 120 === 0;
          kind = e.ctrlKey ? "pinch" : e.deltaMode !== 0 || Math.abs(px) >= 50 || notch ? "wheel" : "trackpad";
          gestureStart = z;
          // Rad-Schritte während des Ausgleitens zählen ab dem bisherigen Ziel weiter.
          const base = kind === "wheel" && goal % 1 === 0 && dir === direction ? goal : z;
          goal = kind === "wheel" ? (dir > 0 ? Math.floor(base + 1e-6) + 1 : Math.ceil(base - 1e-6) - 1) : z;
        } else if (kind === "wheel") {
          // Doch ein Trackpad? Dessen Ereignisse kommen dicht hintereinander und in beliebiger
          // Größe; ein Mausrad liefert einzelne, gleich große Rastschritte.
          const notchLike = e.deltaMode !== 0 || (e.wheelDeltaY && e.wheelDeltaY % 120 === 0) || Math.abs(px) >= 100;
          if (!notchLike || e.timeStamp - lastEventTime < 30) {
            kind = "trackpad";
            goal = z;
          } else {
            goal += dir;
          }
        }
        lastEventTime = e.timeStamp;
        if (kind !== "wheel") {
          const dz = kind === "pinch" ? -px * PINCH_LEVEL_PER_PX : -px / TRACKPAD_PX_PER_LEVEL;
          goal += Math.max(-MAX_STEP, Math.min(MAX_STEP, dz));
        }
        goal = clamp(goal);
        direction = dir;
        anchorPx = map.mouseEventToContainerPoint(e);
        anchorLatLng = map.containerPointToLatLng(anchorPx);
        active = true;
        clearTimeout(idleTimer);
        idleTimer = setTimeout(endGesture, IDLE_MS);
      },
      { passive: false }
    );

    function endGesture() {
      active = false;
      if (kind === "wheel" || restsAnywhere()) return;
      // Auf eine ganze Stufe ausgleiten – in die Richtung, in die die Bewegung gerade läuft.
      v = Math.max(-8, Math.min(8, v));
      let target = Math.round(z + v * 0.15);
      if (target === Math.round(gestureStart) && Math.abs(goal - gestureStart) > 0.15) target = Math.round(gestureStart) + Math.sign(goal - gestureStart);
      goal = clamp(target);
    }

    // Übernimmt etwas anderes die Karte (Ziehen, Flug, Zoom-Tasten), endet die Schleife sofort
    // und ohne Sprung auf der aktuellen Zwischenstufe.
    map.on("movestart", () => {
      if (!own && frame !== null) halt(false);
    });
    // Ohne hochauflösenden Bildschirm: Bleibt die Karte nach Ziehen oder Fingergeste zwischen
    // zwei Stufen stehen, gleitet sie auf die nächste ganze Stufe.
    map.on("moveend", () => {
      if (restsAnywhere() || frame !== null || !(map.getZoom() % 1)) return;
      requestAnimationFrame(() => {
        if (frame !== null || map._animatingZoom || flying || !(map.getZoom() % 1)) return;
        if ((map._panAnim && map._panAnim._inProgress) || (map.dragging && map.dragging.moving())) return;
        start();
        kind = "wheel";
        anchorPx = map.getSize().divideBy(2);
        anchorLatLng = map.getCenter();
        goal = clamp(Math.round(z));
      });
    });

    function start() {
      App.cancelFlight();
      map._stop(); // laufende Flug- oder Schwenk-Animation anhalten
      z = map.getZoom();
      v = 0;
      goal = z;
      direction = 0;
      active = false;
      moved = false;
      lastTime = 0;
      frame = requestAnimationFrame(step);
    }

    function step(now) {
      // Der Zeitstempel des ersten Frames kann vor dem Start liegen: dann 1 Frame annehmen.
      const dt = lastTime && now > lastTime ? Math.min(0.064, (now - lastTime) / 1000) : 0.016;
      lastTime = now;
      // Kritisch gedämpfte Feder in geschlossener Form (stabil bei jeder Bildrate)
      const w = active && kind !== "wheel" ? FOLLOW : GLIDE;
      const x = z - goal;
      const t = (v + w * x) * dt;
      const decay = Math.exp(-w * dt);
      let next = goal + (x + t) * decay;
      v = (v - w * t) * decay;
      if (next !== clamp(next)) {
        next = clamp(next);
        v = 0;
      }
      const settled = !active && Math.abs(goal - next) < 0.01 && Math.abs(v) < 0.1;
      if (settled) next = goal;
      if (next !== z) {
        z = next;
        // Die Stelle unter dem Mauszeiger bleibt an ihrem Platz (auch auf gedrehter Karte).
        const offset = App.toMapOffset(anchorPx.subtract(map.getSize().divideBy(2)));
        const center = map.unproject(map.project(anchorLatLng, z).subtract(offset), z);
        if (!moved) {
          own = true;
          map._moveStart(true, false);
          own = false;
          moved = true;
        }
        // pinch: Kachel-Ebenen werden nur skaliert und erst beim Wechsel der Stufe neu
        // aufgebaut – ohne das Flag würde Leaflet das Raster in jedem Frame zurücksetzen.
        map._move(center, z, { pinch: true });
      }
      if (settled) return halt(true);
      frame = requestAnimationFrame(step);
    }

    // complete: true beendet die Bewegung selbst ("moveend"/"zoomend"); bei false übernimmt
    // eine andere Bewegung und meldet ihr Ende später selbst.
    function halt(complete) {
      if (frame === null) return;
      cancelAnimationFrame(frame);
      clearTimeout(idleTimer);
      frame = null;
      active = false;
      v = 0;
      if (!moved) return;
      moved = false;
      map.fire("zoom"); // ein vollständiger Durchlauf: Kacheln nachladen und aufräumen
      // Ohne eigenes Ende trotzdem "zoomend" melden: Erst dann richtet Leaflet Linien
      // (Routen, Touren) auf die neue Zoomstufe aus.
      if (complete) map._moveEnd(true);
      else map.fire("zoomend");
    }

    return () => halt(true);
  }

  // Drehen mit der Maus: Ziehen mit rechter Maustaste oder Strg + linker (wie in anderen Karten-Apps).
  // Weit weg von der Mitte folgt die Karte dem Zeiger wie eine Drehscheibe; nahe der Mitte
  // dreht waagerechtes Ziehen. Das Kontextmenü des Browsers erscheint auf der Karte nicht.
  function enableMouseRotate(map) {
    const box = map.getContainer();
    const outside = (target) => target.closest && target.closest(".leaflet-popup, .leaflet-control-container");
    let last = null; // letzte Zeigerposition während des Drehens
    let travel = 0;
    let pending = 0;
    let frame = null;
    let swallowClick = false;

    box.addEventListener(
      "mousedown",
      (e) => {
        if (last || outside(e.target) || !(e.button === 2 || (e.button === 0 && e.ctrlKey))) return;
        e.preventDefault();
        e.stopPropagation(); // sonst verschiebt Leaflet die Karte
        // Laufende Flüge und Zooms hält erst die erste echte Drehung an (siehe onMove):
        // Ein bloßer Rechtsklick lässt sie weiterlaufen.
        last = { x: e.clientX, y: e.clientY };
        travel = 0;
        pending = 0;
        swallowClick = false;
        document.addEventListener("mousemove", onMove);
        document.addEventListener("mouseup", onUp);
        window.addEventListener("blur", onUp);
      },
      true
    );
    box.addEventListener("contextmenu", (e) => {
      if (!outside(e.target)) e.preventDefault();
    });
    // Nach Strg + Ziehen löst das Loslassen keinen Klick auf Karte oder Marker aus.
    box.addEventListener(
      "click",
      (e) => {
        if (!swallowClick) return;
        swallowClick = false;
        e.preventDefault();
        e.stopPropagation();
      },
      true
    );

    function onMove(e) {
      if (!(e.buttons & 3)) return onUp(); // außerhalb des Fensters losgelassen
      const rect = box.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const a = Math.hypot(last.x - cx, last.y - cy);
      const b = Math.hypot(e.clientX - cx, e.clientY - cy);
      const step = a > 60 && b > 60
        ? wrap180((Math.atan2(e.clientY - cy, e.clientX - cx) - Math.atan2(last.y - cy, last.x - cx)) * (180 / Math.PI))
        : (e.clientX - last.x) * 0.4 * (e.clientY < cy ? 1 : -1);
      travel += Math.hypot(e.clientX - last.x, e.clientY - last.y);
      last = { x: e.clientX, y: e.clientY };
      if (travel < 3) return;
      if (!App.mouseRotating) {
        App.mouseRotating = true;
        App.cancelFlight();
        if (stopWheelZoom) stopWheelZoom();
        map._stop();
        map._stopPitchBearingAnimation();
      }
      pending += step;
      if (frame === null) frame = requestAnimationFrame(apply);
    }

    function blockContextMenu() {
      const block = (ev) => {
        ev.preventDefault();
        done();
      };
      const done = () => {
        document.removeEventListener("contextmenu", block, true);
        clearTimeout(timer);
      };
      const timer = setTimeout(done, 400);
      document.addEventListener("contextmenu", block, true);
    }

    function apply() {
      frame = null;
      if (pending) map.setBearing(map.getBearing() + pending);
      pending = 0;
    }

    function onUp(e) {
      if (!last) return;
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      window.removeEventListener("blur", onUp);
      if (frame !== null) cancelAnimationFrame(frame);
      apply();
      const turned = travel >= 3;
      swallowClick = turned && !!e && e.type === "mouseup" && e.button === 0;
      if (swallowClick) setTimeout(() => (swallowClick = false), 0);
      // Windows öffnet das Kontextmenü erst beim Loslassen – wo auch immer das geschieht.
      if (turned && e && e.type === "mouseup" && e.button === 2) blockContextMenu();
      last = null;
      App.mouseRotating = false;
      if (turned) settleBearing(map);
    }
  }

  // Kompass: zeigt die Drehung der Karte und richtet sie per Tipp nach Norden aus. Sichtbar nur,
  // solange die Karte gedreht ist; nach dem Zurückdrehen bleibt er noch kurz stehen.
  function bindCompass(map) {
    const compass = document.getElementById("compass");
    const button = document.getElementById("btn-compass");
    const dial = compass.querySelector(".compass-dial");
    let hideTimer = null;
    const update = () => {
      const angle = App.bearing();
      dial.style.transform = angle ? `rotate(${angle}deg)` : "";
      if (Math.abs(angle) >= 0.05) {
        clearTimeout(hideTimer);
        hideTimer = null;
        compass.classList.remove("is-off");
      } else if (!compass.classList.contains("is-off") && !hideTimer) {
        hideTimer = setTimeout(() => {
          hideTimer = null;
          if (Math.abs(App.bearing()) >= 0.05) return;
          // Der Knopf verschwindet: Fokus nicht im Nichts lassen.
          if (compass.contains(document.activeElement)) map.getContainer().focus({ preventScroll: true });
          compass.classList.add("is-off");
        }, 250);
      }
    };
    map.on("rotate", update);
    button.addEventListener("click", App.resetNorth);
    update();
  }

  // Breite und Randabstände der Infofenster: auf schmalen Bildschirmen passt sich die
  // Karte dem Platz an (Innenabstand der Fläche: 2 × 20 px, Rand: 2 × 12 px).
  App.popupSize = function () {
    const narrow = window.innerWidth <= 640;
    const width = Math.min(320, window.innerWidth - 24 - (narrow ? 36 : 40));
    const side = narrow ? 12 : 40;
    const chrome = App.chrome();
    return {
      maxWidth: width,
      minWidth: width,
      autoPanPaddingTopLeft: [side, chrome.top + 32],
      autoPanPaddingBottomRight: [side, Math.max(100, chrome.bottom + 28)],
    };
  };

  // Wie weit Suchleiste (oben) und Tab-Leiste (unten, nur Smartphone) in die Karte ragen,
  // in px ab Kartenrand. Gemessen statt fest verdrahtet: In der Home-Bildschirm-App rücken
  // beide um Statusleiste und Home-Balken nach innen.
  App.chrome = function () {
    const frame = App.map.getContainer().getBoundingClientRect();
    const bar = document.querySelector(".navbar").getBoundingClientRect();
    const dock = document.getElementById("nav-actions").getBoundingClientRect();
    return {
      top: Math.max(0, Math.round(bar.bottom - frame.top)),
      bottom: window.innerWidth <= 640 ? Math.max(0, Math.round(frame.bottom - dock.top)) : 0,
    };
  };

  function styleById(id) {
    return STYLES.find((s) => s.id === id) || STYLES[0];
  }

  // Stile, deren Schlüssel abgelehnt wurde: zurück zum Standard und nicht erneut versuchen.
  const failedStyles = new Set();
  function failStyle(id, message) {
    if (failedStyles.has(id)) return;
    failedStyles.add(id);
    App.toast(message, "error", 8000);
    if (localStorage.getItem(STORAGE_KEY) === id) localStorage.removeItem(STORAGE_KEY);
    if (styleId === id) setStyle(App.config.mapStyle);
  }

  let styleRequest = 0;
  async function setStyle(id, { save = false } = {}) {
    const style = styleById(id);
    if (style.id === styleId) return;
    if (failedStyles.has(style.id)) {
      App.toast(`${style.name}-Karte ist gerade nicht verfügbar.`, "error", 5000);
      return;
    }
    const request = ++styleRequest;
    let layer;
    try {
      // updateWhenIdle: false lädt Kacheln auch auf dem Smartphone schon während der Bewegung
      // (Leaflet wartet dort sonst, bis die Karte steht).
      layer = style.createLayer
        ? await style.createLayer()
        : new BufferedTiles(style.url, {
            ...style.options,
            edgeBuffer: 1,
            keepBuffer: 2,
            updateWhenIdle: false,
            updateWhenZooming: true,
            updateInterval: 100,
            className: `tiles-${style.id}`,
          });
    } catch (err) {
      console.error(err);
      if (request !== styleRequest) return;
      App.toast(`${style.name}-Karte konnte nicht geladen werden.`, "error", 7000);
      // Beim Start gibt es noch gar keine Karte: dann den Standardstil nehmen.
      if (!tileLayer && style.id !== App.config.mapStyle) setStyle(App.config.mapStyle);
      return;
    }
    if (request !== styleRequest) return; // inzwischen wurde ein anderer Stil gewählt
    const old = tileLayer;
    tileLayer = layer.addTo(App.map);
    if (old) {
      // Der alte Stil bleibt liegen, bis der neue geladen ist – kein leerer Moment beim Wechsel.
      // Ausnahme Apple: Die Apple-Karte liegt unter Leaflets Ebenen, alte Kacheln würden sie verdecken.
      const drop = () => old._map && old.remove();
      if (layer instanceof AppleLayer) drop();
      else {
        tileLayer.once("load", () => setTimeout(drop, 250));
        setTimeout(drop, 3000);
      }
    }
    styleId = style.id;
    if (save) localStorage.setItem(STORAGE_KEY, style.id);
    App.map.getContainer().dataset.mapStyle = style.id;
    // Auch an <html>: Daran hängt die Hintergrundfarbe der Seite (Landfarbe des Stils).
    document.documentElement.dataset.mapStyle = style.id;
    renderStyleOptions();
  }

  // Lädt ein externes Skript genau einmal.
  const scripts = {};
  function loadScript(src) {
    if (!scripts[src]) {
      scripts[src] = new Promise((resolve, reject) => {
        const el = document.createElement("script");
        el.src = src;
        el.async = true;
        el.crossOrigin = "anonymous";
        el.onload = resolve;
        el.onerror = () => {
          delete scripts[src];
          reject(new Error(`Skript nicht erreichbar: ${src}`));
        };
        document.head.appendChild(el);
      });
    }
    return scripts[src];
  }

  // Google-Satellit: offizielle Maps JavaScript API (Luftbild mit Straßennamen, "hybrid"),
  // in Leaflet eingebunden über GoogleMutant.
  // (Google-Kacheln direkt per URL zu laden, verbieten die Nutzungsbedingungen.)
  let googleReady = null;
  function createGoogleLayer() {
    if (!googleReady) {
      googleReady = new Promise((resolve, reject) => {
        window.__stadtappGoogleReady = resolve;
        // Ungültiger oder gesperrter Key: Google ruft diese Funktion auf.
        window.gm_authFailure = () => failStyle("google", "Google-Karte: API-Key ungültig oder nicht freigegeben.");
        const params = new URLSearchParams({ key: googleMapsKey, v: "weekly", loading: "async", language: "de", region: "DE", callback: "__stadtappGoogleReady" });
        loadScript(`https://maps.googleapis.com/maps/api/js?${params}`).catch(reject);
      })
        .then(() => loadScript("/vendor/googlemutant/Leaflet.GoogleMutant.js"))
        .catch((err) => {
          googleReady = null;
          throw err;
        });
    }
    return googleReady.then(() => L.gridLayer.googleMutant({ type: "hybrid", maxZoom: 21 }));
  }

  // Apple: MapKit JS. Eine Apple-Karte liegt unsichtbar für die Maus hinter Leaflets
  // Ebenen und folgt jeder Bewegung der Leaflet-Karte. Marker, Routen und Bedienung
  // bleiben dadurch unverändert Leaflet.
  let mapkitReady = null;
  function createAppleLayer() {
    if (!mapkitReady) {
      mapkitReady = loadScript("https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.js")
        .then(() => {
          mapkit.init({ authorizationCallback: (done) => done(mapkitToken), language: "de" });
          mapkit.addEventListener("error", (e) => {
            console.error("MapKit:", e.status);
            failStyle("apple", "Apple-Karte: Token ungültig oder für diese Domain nicht freigegeben.");
          });
        })
        .catch((err) => {
          mapkitReady = null;
          throw err;
        });
    }
    return mapkitReady.then(() => new AppleLayer());
  }

  const AppleLayer = L.Layer.extend({
    onAdd(map) {
      this._el = L.DomUtil.create("div", "apple-map");
      map.getContainer().prepend(this._el);
      map.getContainer().classList.add("has-apple-map");
      this._mk = new mapkit.Map(this._el, {
        isRotationEnabled: true, // nur damit MapKit die Drehung von Leaflet übernehmen darf
        isScrollEnabled: false,
        isZoomEnabled: false,
        showsCompass: mapkit.FeatureVisibility.Hidden,
        showsScale: mapkit.FeatureVisibility.Hidden,
        showsZoomControl: false,
        showsMapTypeControl: false,
        showsUserLocationControl: false,
        showsPointsOfInterest: true,
      });
      this._sync();
      // Größe erst nach dem Einfügen bekannt: im nächsten Frame noch einmal abgleichen.
      requestAnimationFrame(() => this._sync());
    },
    onRemove(map) {
      this._mk.destroy();
      this._mk = null;
      this._el.remove();
      map.getContainer().classList.remove("has-apple-map");
    },
    getEvents() {
      return {
        move: this._sync,
        zoom: this._sync,
        viewreset: this._sync,
        rotate: this._rotate,
        resize: this._sync,
        zoomanim: this._zoomAnim,
      };
    },
    // Die Karte lässt sich drehen (leaflet-rotate): MapKit dreht seine Karte mit. Den Ausschnitt
    // setzt MapKit nur ungedreht richtig – daher kurz auf Norden, Ausschnitt setzen, zurückdrehen
    // (alles im selben Frame, ohne sichtbares Zwischenbild).
    _rotate() {
      this._sync();
    },
    // Ausschnitt um einen Mittelpunkt als MapKit-Rechteck (Web-Mercator, Einheitsquadrat 0..1).
    _rect(center, zoom) {
      const map = this._map;
      const scale = map.options.crs.scale(zoom);
      const half = map.getSize().divideBy(2);
      const c = map.project(center, zoom);
      const nw = c.subtract(half).divideBy(scale);
      const se = c.add(half).divideBy(scale);
      return new mapkit.MapRect(nw.x, nw.y, se.x - nw.x, se.y - nw.y);
    },
    _apply(rect, animated) {
      const mk = this._mk;
      if (!mk) return;
      const bearing = App.bearing();
      if (mk.rotation) mk.rotation = 0;
      mk.setVisibleMapRectAnimated(rect, animated);
      // Gleiche Richtung wie leaflet-rotate (im Uhrzeigersinn positiv).
      if (bearing) mk.rotation = bearing;
    },
    _sync() {
      this._apply(this._rect(this._map.getCenter(), this._map.getZoom()), false);
    },
    // Leaflet zoomt mit Tasten per CSS-Animation: Apple-Karte gleich zum Ziel mitzoomen lassen.
    _zoomAnim(e) {
      this._apply(this._rect(e.center, e.zoom), !App.bearing());
    },
  });

  // Vorschau: die Kachel, in der die Stadtmitte liegt.
  function previewUrl(style) {
    const z = 14;
    const [lat, lng] = App.config.city.center;
    const n = 2 ** z;
    const x = Math.floor(((lng + 180) / 360) * n);
    const rad = (lat * Math.PI) / 180;
    const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
    return style.url.replace("{z}", z).replace("{x}", x).replace("{y}", y);
  }

  // Google und Apple haben keine frei abrufbaren Kacheln: Dort zeigt die Vorschau eine gezeichnete
  // Karte des Karlsruher Fächers (Schloss, Strahlenstraßen, Hardtwald) in den Farben des Stils
  // (Google: Satellitenbild, Apple: Karte).
  const THUMB_COLORS = {
    // Google-Satellit: Luftbild-Töne
    google: { land: "#8e8a7c", park: "#4d6338", garden: "#5f7a44", water: "#35566a", road: "#d8d4ca", casing: "#6f6b60", major: "#f1d27a", majorCasing: "#6f6b60", building: "#b3ada0", castle: "#c9c2b2" },
    apple: { land: "#f7f4ee", park: "#d3eabd", garden: "#c3e2a8", water: "#9fd3f6", road: "#ffffff", casing: "#e6e0d4", major: "#ffd98c", majorCasing: "#f2c062", building: "#ece6da", castle: "#ddd4c4" },
  };
  function fanThumbSvg(c) {
    const cx = 50, cy = 30; // Schloss
    const ray = (deg, from, to) => {
      const r = (deg * Math.PI) / 180;
      return `M${(cx + Math.cos(r) * from).toFixed(1)} ${(cy + Math.sin(r) * from).toFixed(1)}L${(cx + Math.cos(r) * to).toFixed(1)} ${(cy + Math.sin(r) * to).toFixed(1)}`;
    };
    const south = [18, 38, 58, 78, 90, 102, 122, 142, 162].map((d) => ray(d, 21, 140)).join("");
    const north = [-150, -120, -90, -60, -30].map((d) => ray(d, 15, 60)).join("");
    const blocks = [
      [6, 40, 12, 8], [84, 40, 11, 8], [10, 62, 13, 8], [28, 63, 10, 9], [62, 62, 11, 9], [78, 61, 14, 8],
      [24, 74, 12, 7], [44, 70, 12, 8], [64, 77, 13, 6], [84, 74, 12, 8], [36, 86, 12, 6], [58, 88, 12, 6],
    ].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5"/>`).join("");
    return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="100" height="100" fill="${c.land}"/>
      <path d="M-5 -5H105V${cy}H-5Z" fill="${c.park}"/>
      <g fill="${c.building}">${blocks}</g>
      <circle cx="${cx}" cy="${cy}" r="16" fill="${c.garden}"/>
      <ellipse cx="14" cy="92" rx="11" ry="6" fill="${c.water}"/>
      <path d="${north}" stroke="${c.road}" stroke-width="0.9" stroke-opacity="0.8" fill="none"/>
      <g fill="none" stroke-linecap="round">
        <path d="${south}" stroke="${c.casing}" stroke-width="2.8"/>
        <path d="M${cx - 21} ${cy}A21 21 0 0 0 ${cx + 21} ${cy}M-5 58H105" stroke="${c.casing}" stroke-width="3.8"/>
        <path d="${south}" stroke="${c.road}" stroke-width="1.6"/>
        <path d="M${cx - 21} ${cy}A21 21 0 0 0 ${cx + 21} ${cy}M-5 58H105" stroke="${c.road}" stroke-width="2.6"/>
        <path d="M-5 90C30 84 60 80 105 70" stroke="${c.majorCasing}" stroke-width="5"/>
        <path d="M-5 90C30 84 60 80 105 70" stroke="${c.major}" stroke-width="3.4"/>
      </g>
      <path d="M${cx - 9} ${cy - 3}h18v4h-5v4h-8v-4h-5z" fill="${c.castle}"/>
    </svg>`;
  }

  function thumbHtml(style) {
    if (!style.url) return `<span class="style-thumb style-thumb-drawn">${fanThumbSvg(THUMB_COLORS[style.id])}</span>`;
    return `<span class="style-thumb"><img src="${previewUrl(style)}" alt="" loading="lazy" draggable="false"></span>`;
  }


  function renderStyleOptions() {
    const el = document.getElementById("style-options");
    if (!el) return;
    el.innerHTML = STYLES.map(
      (s) => `<button type="button" class="style-option" role="radio" aria-checked="${s.id === styleId}" data-style="${s.id}">
        ${thumbHtml(s)}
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

    // Die Tasten führen immer auf eine ganze Stufe (dort sind die Kacheln am schärfsten).
    document.getElementById("zoom-in").addEventListener("click", () => map.setZoom(Math.floor(map.getZoom() + 1e-6) + 1));
    document.getElementById("zoom-out").addEventListener("click", () => map.setZoom(Math.ceil(map.getZoom() - 1e-6) - 1));
    styleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setPanel(panel.hidden);
    });
    document.getElementById("style-close").addEventListener("click", () => setPanel(false));
    document.getElementById("style-options").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-style]");
      if (!btn) return;
      setStyle(btn.dataset.style, { save: true });
    });
    document.addEventListener("click", (e) => {
      if (!panel.hidden && !e.target.closest("#style-panel, #btn-map-style")) setPanel(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !panel.hidden) setPanel(false);
    });

    document.getElementById("btn-locate").addEventListener("click", locate);
    bindCompass(map);

    // Steuerelemente sollen keine Klicks oder Scrolls an die Karte weitergeben.
    const controls = document.getElementById("map-controls");
    L.DomEvent.disableClickPropagation(controls);
    L.DomEvent.disableScrollPropagation(controls);

    // Wer die Karte selbst zieht, bricht einen laufenden Flug ab.
    map.on("dragstart", App.cancelFlight);
    // Ein Flug meldet "moveend" erst an seinem Ende (oder wenn ihn etwas unterbricht).
    map.on("moveend", () => {
      flying = false;
    });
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

  // Google Street View an dieser Stelle (Maps URLs, ohne API-Key). Gibt es dort kein
  // Panorama, zeigt Google das nächstgelegene oder die Karte.
  App.streetViewUrl = function (lat, lng) {
    return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lng.toFixed(6)}`;
  };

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

  // Bewegt die Karte zu einer Position und ruft danach "done" auf. Liegt das Ziel in der
  // Nähe, gleitet die Karte direkt hin; nur bei weiten Wegen fliegt sie (heraus- und wieder
  // hineinzoomen). Greift man währenddessen selbst ein oder startet ein neuer Flug, wird
  // "done" verworfen.
  // offsetY: Der Ort landet so viele Pixel unterhalb der Mitte – Platz für das
  // Infofenster darüber, damit die Karte danach nicht noch einmal nachrücken muss.
  let flightId = 0;
  let pendingEnd = null; // wartender "moveend"-Handler des laufenden Flugs
  let flying = false; // läuft gerade map.flyTo?
  App.cancelFlight = function () {
    flightId++;
    flying = false;
    if (pendingEnd) App.map.off("moveend", pendingEnd);
    pendingEnd = null;
  };

  // Passt den Ausschnitt an (Route, Tour). Ohne hochauflösenden Bildschirm auf einer ganzen
  // Zoomstufe: Sonst würde die Karte danach auf die nächste Stufe gleiten und den Inhalt
  // womöglich wieder aus dem Bild schieben.
  // options.points (optional): die einzelnen Punkte (Route, Stopps). Auf gedrehter Karte passt
  // der Ausschnitt dann genau um sie statt um das schräg liegende Rechteck um alle Punkte.
  App.fitBounds = function (bounds, options = {}) {
    const map = App.map;
    App.cancelFlight();
    if (stopWheelZoom) stopWheelZoom();
    if (Math.abs(App.bearing()) >= 0.01) return fitRotated(bounds, options);
    if (restsAnywhere() || App.prefersReducedMotion()) return map.fitBounds(bounds, options);
    const padding = L.point(options.paddingTopLeft || [0, 0]).add(options.paddingBottomRight || [0, 0]);
    const whole = Math.floor(map.getBoundsZoom(bounds, false, padding) + 1e-6);
    return map.fitBounds(bounds, { ...options, maxZoom: Math.min(options.maxZoom ?? Infinity, whole) });
  };

  // Wie map.fitBounds, aber auf gedrehter Karte: Die Punkte werden in Bildschirmrichtung
  // gedreht, dort eingepasst (samt Randabständen oben/unten/links/rechts am Bildschirm) und die
  // Mitte zurück in die Karte gedreht. Leaflet selbst rechnet die Abstände in Kartenrichtung.
  function fitRotated(bounds, options) {
    const map = App.map;
    const theta = (App.bearing() * Math.PI) / 180;
    const from = map.getZoom();
    const latlngs = options.points && options.points.length
      ? options.points
      : [bounds.getNorthWest(), bounds.getNorthEast(), bounds.getSouthEast(), bounds.getSouthWest()];
    const box = L.bounds(latlngs.map((ll) => map.project(L.latLng(ll), from).rotate(theta)));
    const topLeft = L.point(options.paddingTopLeft || [0, 0]);
    const bottomRight = L.point(options.paddingBottomRight || [0, 0]);
    const room = map.getSize().subtract(topLeft).subtract(bottomRight);
    const extent = box.getSize();
    const scale = Math.min(Math.max(room.x, 1) / Math.max(extent.x, 1e-6), Math.max(room.y, 1) / Math.max(extent.y, 1e-6));
    let zoom = map.getScaleZoom(scale, from);
    const snap = map.options.zoomSnap;
    if (snap) zoom = Math.floor(Math.round(zoom / (snap / 100)) * (snap / 100) / snap) * snap;
    if (!restsAnywhere()) zoom = Math.floor(zoom + 1e-6); // Kacheln nur auf ganzen Stufen scharf
    zoom = Math.min(options.maxZoom ?? Infinity, zoom);
    zoom = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), zoom));
    const middle = box.getCenter().multiplyBy(map.getZoomScale(zoom, from)).add(bottomRight.subtract(topLeft).divideBy(2));
    return map.setView(map.unproject(middle.rotate(-theta), zoom), zoom, options);
  }
  App.flyTo = function (latlng, minZoom, done, { offsetY = 0 } = {}) {
    const map = App.map;
    // Läuft gerade Leaflets Zoom-Animation (Taste, Doppelklick), erst deren Ende abwarten.
    if (map._animatingZoom) {
      App.cancelFlight();
      const id = flightId;
      pendingEnd = () => {
        if (id === flightId) App.flyTo(latlng, minZoom, done, { offsetY });
      };
      map.once("moveend", pendingEnd);
      return;
    }
    if (stopWheelZoom) stopWheelZoom();
    map._stop();
    App.cancelFlight();
    const zoom = Math.max(map.getZoom(), minZoom);
    // Auf gedrehter Karte liegt „unterhalb der Mitte“ in einer anderen Kartenrichtung.
    const target = offsetY
      ? map.unproject(map.project(L.latLng(latlng), zoom).subtract(App.toMapOffset([0, offsetY])), zoom)
      : L.latLng(latlng);
    const id = ++flightId;
    const distance = () => map.project(map.getCenter(), zoom).distanceTo(map.project(target, zoom));
    const arrived = () => map.getZoom() === zoom && distance() < 2;
    if (arrived() || App.prefersReducedMotion()) {
      map.setView(target, zoom, { animate: false });
      if (done) done();
      return;
    }
    // Fremde oder vorzeitige "moveend"-Ereignisse zählen nicht: erst die Ankunft löst "done" aus.
    const onEnd = () => {
      if (id !== flightId) return map.off("moveend", onEnd);
      if (!arrived()) return;
      App.cancelFlight();
      if (done) done();
    };
    pendingEnd = onEnd;
    map.on("moveend", onEnd);
    const d = distance();
    const size = map.getSize();
    if (map.getZoom() === zoom && d <= Math.max(size.x, size.y)) {
      map.panTo(target, { animate: true, duration: Math.min(0.6, 0.3 + d / 2000), easeLinearity: 0.2 });
    } else {
      flying = true;
      map.flyTo(target, zoom, { duration: Math.min(1.1, 0.6 + d / 6000) });
    }
  };
})();
