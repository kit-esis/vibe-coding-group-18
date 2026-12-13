// Aufgabe 1: Interaktive Leaflet-Karte mit OpenStreetMap-Kacheln.
(function () {
  App.initMap = function () {
    const { center, zoom } = App.config.city;
    const map = L.map("map", { zoomControl: false }).setView(center, zoom);

    L.control.zoom({ position: "bottomright", zoomInTitle: "Hineinzoomen", zoomOutTitle: "Herauszoomen" }).addTo(map);
    L.control.scale({ position: "bottomleft", imperial: false }).addTo(map);

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende',
    }).addTo(map);

    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');

    App.map = map;
    return map;
  };
})();
