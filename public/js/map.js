// Aufgabe 1: Interaktive Leaflet-Karte mit OpenStreetMap-Kacheln.
(function () {
  App.initMap = function () {
    const { center, zoom } = App.config.city;
    // Bei reduzierter Bewegung springt die Karte, statt zu zoomen.
    const map = L.map("map", { zoomControl: false, zoomAnimation: !App.prefersReducedMotion() }).setView(center, zoom);

    L.control.zoom({ position: "bottomright", zoomInTitle: "Hineinzoomen", zoomOutTitle: "Herauszoomen" }).addTo(map);
    L.control.scale({ position: "bottomleft", imperial: false }).addTo(map);

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende',
    }).addTo(map);

    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');

    // Leaflet verschiebt die Karte für Infofenster (autoPan) immer animiert.
    // Bei reduzierter Bewegung wird daraus ein Sprung.
    if (App.prefersReducedMotion()) {
      const panBy = map.panBy;
      map.panBy = function (offset, options) {
        return panBy.call(this, offset, { ...options, animate: false });
      };
    }

    App.map = map;
    return map;
  };

  // Fliegt zu einer Position und ruft danach "done" auf. Startet währenddessen
  // ein neuer Flug, wird der alte Callback verworfen.
  let flightId = 0;
  App.flyTo = function (latlng, minZoom, done) {
    const map = App.map;
    const target = L.latLng(latlng);
    const zoom = Math.max(map.getZoom(), minZoom);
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
