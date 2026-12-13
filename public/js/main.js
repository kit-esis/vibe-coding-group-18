// Startpunkt der App: Karte aufbauen, Module starten, Daten laden.
(function () {
  App.initMap();
  App.pois.init();
  App.categories.init();
  App.search.init();
  App.list.init();
  App.routing.init();

  async function loadData() {
    try {
      const [categories, pois] = await Promise.all([App.api("GET", "/api/categories"), App.api("GET", "/api/pois")]);
      App.state.categories = categories;
      App.emit("categories:loaded");
      App.state.pois = pois;
      App.emit("pois:changed");
    } catch (err) {
      App.toast(`Daten konnten nicht geladen werden: ${err.message}`, "error", 6000);
    }
  }

  loadData();
})();
