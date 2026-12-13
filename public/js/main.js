// Startpunkt der App: Karte aufbauen, Module starten, Daten laden.
(function () {
  App.initMap();
  App.pois.init();

  async function loadData() {
    try {
      App.state.pois = await App.api("GET", "/api/pois");
      App.emit("pois:changed");
    } catch (err) {
      App.toast(`Daten konnten nicht geladen werden: ${err.message}`, "error", 6000);
    }
  }

  loadData();
})();
