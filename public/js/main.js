// Startpunkt der App: Karte aufbauen, Module starten, Daten laden.
(function () {
  App.initMap();
  App.pois.init();
  App.categories.init();
  App.search.init();
  App.list.init();
  App.routing.init();
  App.tours.init();
  App.sheets.init();

  async function loadData() {
    try {
      const [categories, pois, tours] = await Promise.all([
        App.api("GET", "/api/categories"),
        App.api("GET", "/api/pois"),
        App.api("GET", "/api/tours"),
      ]);
      App.state.categories = categories;
      App.emit("categories:loaded");
      App.state.pois = pois;
      App.state.tours = tours;
      App.emit("pois:changed");
      App.emit("tours:changed");
    } catch (err) {
      App.toast(`Daten konnten nicht geladen werden: ${err.message}`, "error", 6000);
    }
  }

  loadData();
})();
