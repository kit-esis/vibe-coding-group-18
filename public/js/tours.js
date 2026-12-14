// Aufgabe 6: Touren – eine Abfolge von mindestens zwei Orten mit Route.
(function () {
  const { escapeHtml } = App;
  const MAX_STOPS = 30;
  // Geschätzte Geschwindigkeiten (km/h), falls der Routing-Dienst nicht erreichbar ist.
  const FALLBACK_SPEED = { foot: 4.5, bike: 15, car: 30 };

  let panel, body, button;
  let view = "list"; // list | detail | edit
  let selectedId = null;
  let draft = null; // { id, name, mode, poiIds }
  let editError = "";
  let layer = null;
  let route = null; // { key, distance, duration, legs, latlngs, fallback, loading, error }
  let routeController = null;
  let routeTimer = null;

  const isMobile = () => window.matchMedia("(max-width: 640px)").matches;

  const tours = (App.tours = {
    init() {
      panel = document.getElementById("tour-panel");
      body = document.getElementById("tour-body");
      button = document.getElementById("btn-tours");

      button.addEventListener("click", () => tours.toggle());
      document.getElementById("tour-close").addEventListener("click", () => tours.toggle(false));
      body.addEventListener("click", onClick);
      body.addEventListener("input", (e) => {
        if (e.target.id === "tour-name" && draft) draft.name = e.target.value;
      });

      // Im Bearbeitungsmodus fügt ein Klick auf einen Marker (oder Listeneintrag) einen Stopp hinzu.
      App.pois.clickInterceptors.push((poi) => {
        if (!tours.isEditing()) return false;
        addStop(poi);
        return true;
      });

      App.on("tours:changed", update);
      App.on("pois:changed", () => {
        if (draft) draft.poiIds = draft.poiIds.filter((id) => App.pois.get(id));
        update();
      });
      App.on("poi:deleted", reloadTours);
      App.on("route:starting", () => {
        if (view === "detail") showView("list");
      });
      App.on("panel:opening", (name) => {
        if (name !== "tours" && isMobile()) tours.toggle(false);
      });
    },

    all() {
      return App.state.tours || [];
    },

    get(id) {
      return tours.all().find((t) => t.id === id);
    },

    isEditing() {
      return view === "edit" && !panel.hidden;
    },

    toggle(force) {
      const open = force === undefined ? panel.hidden : force;
      if (open) App.emit("panel:opening", "tours");
      panel.hidden = !open;
      button.classList.toggle("active", open);
      button.setAttribute("aria-expanded", String(open));
      document.body.classList.toggle("tours-open", open);
      update();
    },
  });

  // ---------- Hilfsfunktionen ----------
  function stopsOf(ids) {
    return ids.map((id) => App.pois.get(id)).filter(Boolean);
  }

  function modeLabel(modeId) {
    return App.osrm.mode(modeId).label;
  }

  function currentTourData() {
    if (panel.hidden) return null;
    if (view === "edit" && draft) return { ids: draft.poiIds, mode: draft.mode };
    if (view === "detail") {
      const tour = tours.get(selectedId);
      if (tour) return { ids: tour.poiIds, mode: tour.mode };
    }
    return null;
  }

  function showView(next, id) {
    view = next;
    if (id !== undefined) selectedId = id;
    editError = "";
    update();
  }

  async function reloadTours() {
    try {
      App.state.tours = await App.api("GET", "/api/tours");
      App.emit("tours:changed");
    } catch (err) {
      console.error(err);
    }
  }

  // ---------- Bearbeiten ----------
  function startEdit(tour) {
    draft = tour
      ? { id: tour.id, name: tour.name, mode: tour.mode, poiIds: [...tour.poiIds] }
      : { id: null, name: "", mode: "foot", poiIds: [] };
    showView("edit");
    setTimeout(() => {
      const input = document.getElementById("tour-name");
      if (input && !tour && !isMobile()) input.focus();
    }, 0);
  }

  function addStop(poi) {
    if (!draft) return;
    if (draft.poiIds[draft.poiIds.length - 1] === poi.id) {
      App.toast(`„${poi.title}“ ist bereits der letzte Stopp.`);
      return;
    }
    if (draft.poiIds.length >= MAX_STOPS) {
      App.toast(`Eine Tour kann höchstens ${MAX_STOPS} Stopps haben.`, "error");
      return;
    }
    draft.poiIds.push(poi.id);
    editError = "";
    update();
    const list = body.querySelector(".tour-stops");
    if (list && list.lastElementChild) list.lastElementChild.scrollIntoView({ block: "nearest" });
  }

  function moveStop(index, delta) {
    const ids = draft.poiIds;
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    update();
  }

  function validateDraft() {
    if (!draft.name.trim()) return "Bitte gib der Tour einen Namen.";
    if (draft.poiIds.length < 2) return "Eine Tour braucht mindestens zwei Orte. Klicke auf Marker in der Karte, um Stopps hinzuzufügen.";
    if (draft.poiIds.some((id, i) => i > 0 && id === draft.poiIds[i - 1])) {
      return "Ein Ort kann nicht zweimal direkt hintereinander besucht werden. Bitte ändere die Reihenfolge.";
    }
    return "";
  }

  async function saveDraft() {
    draft.name = draft.name.trim();
    editError = validateDraft();
    if (editError) return update();

    const payload = { name: draft.name, mode: draft.mode, poiIds: draft.poiIds };
    const saveButton = body.querySelector('[data-tour-action="save"]');
    if (saveButton) saveButton.disabled = true;
    try {
      const saved = draft.id
        ? await App.api("PUT", `/api/tours/${encodeURIComponent(draft.id)}`, payload)
        : await App.api("POST", "/api/tours", payload);
      const exists = tours.get(saved.id);
      App.state.tours = exists ? tours.all().map((t) => (t.id === saved.id ? saved : t)) : [...tours.all(), saved];
      App.toast(exists ? "Tour gespeichert." : `Tour „${saved.name}“ wurde erstellt.`, "success");
      draft = null;
      view = "detail";
      selectedId = saved.id;
      App.emit("tours:changed");
    } catch (err) {
      editError = err.message;
      update();
    }
  }

  async function deleteTour(tour) {
    const ok = await App.confirm(`Die Tour „${tour.name}“ wird gelöscht. Die Orte selbst bleiben erhalten.`, {
      title: "Tour löschen?",
    });
    if (!ok) return;
    try {
      await App.api("DELETE", `/api/tours/${encodeURIComponent(tour.id)}`);
      App.state.tours = tours.all().filter((t) => t.id !== tour.id);
      view = "list";
      App.toast(`Tour „${tour.name}“ wurde gelöscht.`, "success");
      App.emit("tours:changed");
    } catch (err) {
      App.toast(`Löschen fehlgeschlagen: ${err.message}`, "error", 6000);
    }
  }

  // ---------- Klicks im Panel ----------
  function onClick(e) {
    const el = e.target.closest("[data-tour-action]");
    if (!el) return;
    const { tourAction: action, id } = el.dataset;
    const index = Number(el.dataset.index);
    const tour = tours.get(selectedId);

    switch (action) {
      case "open":
        showView("detail", id);
        fitTour();
        break;
      case "back":
        showView("list");
        break;
      case "new":
        startEdit(null);
        break;
      case "edit":
        if (tour) startEdit(tour);
        break;
      case "delete":
        if (tour) deleteTour(tour);
        break;
      case "mode":
        if (draft && draft.mode !== el.dataset.mode) {
          draft.mode = el.dataset.mode;
          // Nur den Umschalter aktualisieren (nicht neu zeichnen), damit die Markierung gleiten kann.
          const tabs = el.closest(".mode-tabs");
          tabs.style.setProperty("--i", App.osrm.MODES.findIndex((m) => m.id === draft.mode));
          tabs.querySelectorAll("[data-mode]").forEach((btn) => {
            const active = btn.dataset.mode === draft.mode;
            btn.classList.toggle("active", active);
            btn.setAttribute("aria-checked", String(active));
          });
          updateMap();
          refreshTotals();
        }
        break;
      case "up":
        moveStop(index, -1);
        break;
      case "down":
        moveStop(index, 1);
        break;
      case "remove":
        draft.poiIds.splice(index, 1);
        update();
        break;
      case "cancel":
        view = draft && draft.id ? "detail" : "list";
        draft = null;
        update();
        break;
      case "save":
        saveDraft();
        break;
      case "focus-stop": {
        const poi = App.pois.get(id);
        if (!poi) break;
        if (isMobile()) tours.toggle(false);
        if (App.categories.show(poi.category)) App.toast(`Kategorie „${App.categories.get(poi.category).name}“ wurde wieder eingeblendet.`);
        App.pois.openPopup(poi.id, { fly: true });
        break;
      }
      case "route-start": {
        const first = tour && App.pois.get(tour.poiIds[0]);
        if (first) App.routing.routeTo({ lat: first.lat, lng: first.lng, name: first.title });
        break;
      }
    }
  }

  // ---------- Darstellung im Panel ----------
  function totalsHtml(ids) {
    if (ids.length < 2) return "";
    if (!route || route.loading) {
      return `<div class="route-status"><span class="spinner" aria-hidden="true"></span>Route wird berechnet …</div>`;
    }
    const prefix = route.fallback ? "ca. " : "";
    return `
      ${App.routeStatsHtml(route.distance, route.duration, prefix)}
      ${route.fallback ? `<p class="route-note">${App.icon("circle-alert")}<span>${escapeHtml(route.error)} Angezeigt wird die Luftlinie.</span></p>` : ""}`;
  }

  function renderList() {
    const all = [...tours.all()].sort((a, b) => a.name.localeCompare(b.name, "de"));
    const items = all.length
      ? all
          .map((tour) => {
            const stops = stopsOf(tour.poiIds);
            const path = stops.length ? `${stops[0].title} → ${stops[stops.length - 1].title}` : "keine Stopps";
            return `<li>
              <button type="button" class="tour-list-item" data-tour-action="open" data-id="${escapeHtml(tour.id)}">
                <span class="tour-list-icon" aria-hidden="true">${App.icon(App.osrm.mode(tour.mode).symbol)}</span>
                <span class="tour-list-text">
                  <span class="tour-list-title">${escapeHtml(tour.name)}</span>
                  <span class="tour-list-sub">${App.plural(stops.length, "Stopp", "Stopps")} · ${escapeHtml(path)}</span>
                </span>
                ${App.icon("chevron-right", "chevron")}
              </button>
            </li>`;
          })
          .join("")
      : `<li class="list-empty">Noch keine Touren – erstelle die erste!</li>`;

    return `
      <div class="tour-scroll">
        <ul class="tour-list">${items}</ul>
      </div>
      <div class="tour-footer">
        <button type="button" class="btn btn-primary btn-block btn-lg" data-tour-action="new">${App.icon("plus")}<span>Neue Tour</span></button>
      </div>`;
  }

  function renderDetail(tour) {
    const stops = stopsOf(tour.poiIds);
    const legs = route && !route.loading && route.legs ? route.legs : [];
    const items = stops
      .map((poi, i) => {
        const leg = legs[i];
        const legHtml =
          leg && i < stops.length - 1
            ? `<li class="tour-leg" aria-hidden="true">${route.fallback ? "ca. " : ""}${App.formatDistance(leg.distance)} · ${App.formatDuration(leg.duration)}</li>`
            : "";
        return `<li>
            <button type="button" class="tour-stop" data-tour-action="focus-stop" data-id="${escapeHtml(poi.id)}">
              <span class="tour-num">${i + 1}</span>
              ${App.categories.iconHtml(poi.category, "small")}
              <span class="tour-stop-title">${escapeHtml(poi.title)}</span>
              ${App.icon("chevron-right", "chevron")}
            </button>
          </li>${legHtml}`;
      })
      .join("");

    return `
      <div class="tour-scroll">
        <button type="button" class="text-btn tour-back" data-tour-action="back">${App.icon("chevron-left")}<span>Alle Touren</span></button>
        <h3 class="tour-name">${escapeHtml(tour.name)}</h3>
        <p class="tour-mode-line">${App.icon(App.osrm.mode(tour.mode).symbol)}<span>Empfohlen: ${modeLabel(tour.mode)} · ${App.plural(stops.length, "Stopp", "Stopps")}</span></p>
        <div class="tour-totals" id="tour-totals">${totalsHtml(tour.poiIds)}</div>
        ${stops.length < 2 ? `<p class="tour-warning">Diese Tour hat nur noch ${stops.length} Ort${stops.length === 1 ? "" : "e"}, weil Orte gelöscht wurden. Bearbeite sie, um neue Stopps hinzuzufügen.</p>` : ""}
        <ol class="tour-stops">${items}</ol>
      </div>
      <div class="tour-footer">
        <button type="button" class="action-btn action-primary" data-tour-action="route-start" ${stops.length ? "" : "disabled"}>${App.icon("navigation")}<span>Route zum Start</span></button>
        <button type="button" class="action-btn" data-tour-action="edit">${App.icon("pencil")}<span>Bearbeiten</span></button>
        <button type="button" class="action-btn action-danger" data-tour-action="delete">${App.icon("trash-2")}<span>Löschen</span></button>
      </div>`;
  }

  function renderEdit() {
    const stops = draft.poiIds.map((id) => App.pois.get(id)).filter(Boolean);
    const modes = App.osrm.MODES.map(
      (m) => `<button type="button" class="mode-tab ${m.id === draft.mode ? "active" : ""}" role="radio"
        aria-checked="${m.id === draft.mode}" data-tour-action="mode" data-mode="${m.id}">${App.icon(m.symbol)}<span>${m.label}</span></button>`
    ).join("");

    const items = stops.length
      ? stops
          .map(
            (poi, i) => `<li class="tour-stop-edit">
              <span class="tour-num">${i + 1}</span>
              <span class="tour-stop-title">${escapeHtml(poi.title)}</span>
              <span class="stop-buttons">
                <button type="button" class="icon-btn" data-tour-action="up" data-index="${i}" aria-label="Nach oben" title="Nach oben" ${i === 0 ? "disabled" : ""}>${App.icon("chevron-up")}</button>
                <button type="button" class="icon-btn" data-tour-action="down" data-index="${i}" aria-label="Nach unten" title="Nach unten" ${i === stops.length - 1 ? "disabled" : ""}>${App.icon("chevron-down")}</button>
                <button type="button" class="icon-btn icon-btn-danger" data-tour-action="remove" data-index="${i}" aria-label="Entfernen" title="Entfernen">${App.icon("minus")}</button>
              </span>
            </li>`
          )
          .join("")
      : `<li class="tour-empty">Noch keine Stopps ausgewählt.</li>`;

    return `
      <div class="tour-scroll">
        <h3 class="tour-edit-title">${draft.id ? "Tour bearbeiten" : "Neue Tour"}</h3>
        <div class="group-section">
          <label class="group-label" for="tour-name">Name</label>
          <div class="group">
            <input id="tour-name" class="row-input" maxlength="100" placeholder="z. B. Mein Lieblingsspaziergang" value="${escapeHtml(draft.name)}" autocomplete="off">
          </div>
        </div>
        <div class="group-section">
          <span class="group-label">Empfohlene Fortbewegung</span>
          <div class="mode-tabs" role="radiogroup" aria-label="Fortbewegung"
               style="--n:${App.osrm.MODES.length};--i:${Math.max(0, App.osrm.MODES.findIndex((m) => m.id === draft.mode))}">${modes}</div>
        </div>
        <div class="tour-hint">${App.icon("mouse-pointer-click")}<span>Tippe nacheinander auf Marker in der Karte oder auf Einträge in der Orte-Liste, um sie als Stopps hinzuzufügen.</span></div>
        <span class="group-label">Stopps</span>
        <ol class="tour-stops tour-stops-edit">${items}</ol>
        <div class="tour-totals" id="tour-totals">${totalsHtml(draft.poiIds)}</div>
        <p class="form-error" role="alert" ${editError ? "" : "hidden"}>${escapeHtml(editError)}</p>
      </div>
      <div class="tour-footer tour-footer-split">
        <button type="button" class="btn btn-lg" data-tour-action="cancel">Abbrechen</button>
        <button type="button" class="btn btn-primary btn-lg" data-tour-action="save">Speichern</button>
      </div>`;
  }

  function render() {
    if (panel.hidden) return;
    if (view === "detail" && !tours.get(selectedId)) view = "list";
    if (view === "edit" && !draft) view = "list";

    const scroll = body.querySelector(".tour-scroll");
    const scrollTop = scroll ? scroll.scrollTop : 0;
    const active = document.activeElement && document.activeElement.id === "tour-name";
    const caret = active ? document.activeElement.selectionStart : null;

    if (view === "list") body.innerHTML = renderList();
    else if (view === "detail") body.innerHTML = renderDetail(tours.get(selectedId));
    else body.innerHTML = renderEdit();

    const newScroll = body.querySelector(".tour-scroll");
    if (newScroll) newScroll.scrollTop = scrollTop;
    if (active) {
      const input = document.getElementById("tour-name");
      if (input) {
        input.focus();
        input.setSelectionRange(caret, caret);
      }
    }
    document.body.classList.toggle("tour-editing", tours.isEditing());
  }

  // ---------- Darstellung auf der Karte ----------
  function update() {
    render();
    updateMap();
  }

  function clearMap() {
    if (layer) layer.remove();
    layer = null;
    document.body.classList.remove("tour-active");
  }

  function updateMap() {
    const data = currentTourData();
    clearRouteTimer();
    if (!data || !data.ids.length) {
      clearMap();
      if (routeController) routeController.abort();
      route = null;
      return;
    }

    App.routing.clear();
    const stops = stopsOf(data.ids);
    const key = `${data.mode}|${data.ids.join(",")}`;

    if (!route || route.key !== key) {
      if (routeController) routeController.abort();
      route = stops.length >= 2 ? { key, loading: true } : null;
      if (route) routeTimer = setTimeout(() => calculateRoute(key, stops, data.mode), view === "edit" ? 350 : 0);
    }
    drawMap(stops);
  }

  function clearRouteTimer() {
    if (routeTimer) clearTimeout(routeTimer);
    routeTimer = null;
  }

  async function calculateRoute(key, stops, mode) {
    routeController = new AbortController();
    const { signal } = routeController;
    try {
      const result = await App.osrm.route(stops, mode, signal);
      if (signal.aborted || !route || route.key !== key) return;
      route = { key, ...result };
    } catch (err) {
      if (signal.aborted || !route || route.key !== key) return;
      route = { key, ...straightLine(stops, mode), fallback: true, error: err.message };
    }
    refreshTotals();
    drawMap(stops);
  }

  // Ersatzweise Luftlinie mit geschätzter Dauer.
  function straightLine(stops, mode) {
    const speed = (FALLBACK_SPEED[mode] || 4.5) / 3.6; // m/s
    const legs = stops.slice(1).map((poi, i) => {
      const distance = L.latLng(stops[i].lat, stops[i].lng).distanceTo([poi.lat, poi.lng]);
      return { distance, duration: distance / speed };
    });
    return {
      distance: legs.reduce((sum, l) => sum + l.distance, 0),
      duration: legs.reduce((sum, l) => sum + l.duration, 0),
      legs,
      latlngs: stops.map((p) => [p.lat, p.lng]),
    };
  }

  function refreshTotals() {
    // Im Detailmodus komplett neu zeichnen (Teilstrecken), sonst nur die Summen.
    if (view === "detail") return render();
    const el = document.getElementById("tour-totals");
    const data = currentTourData();
    if (el && data) el.innerHTML = totalsHtml(data.ids);
  }

  function drawMap(stops) {
    if (layer) layer.remove();
    layer = L.featureGroup().addTo(App.map);
    document.body.classList.add("tour-active");

    if (route && route.latlngs) {
      App.routeLines(route.latlngs, { dashed: route.fallback }).forEach((line) => line.addTo(layer));
    }

    stops.forEach((poi, i) => {
      const marker = L.marker([poi.lat, poi.lng], {
        icon: L.divIcon({
          className: "tour-stop-marker",
          html: `<span class="tour-num">${i + 1}</span>`,
          iconSize: [20, 20],
          iconAnchor: [-5, 49],
        }),
        zIndexOffset: 1000 + i,
        title: `${i + 1}. ${poi.title}`,
        keyboard: false,
      }).addTo(layer);
      marker.on("click", () => {
        if (App.pois.clickInterceptors.some((fn) => fn(poi))) return;
        App.pois.openPopup(poi.id);
      });
    });
  }

  function fitTour() {
    const data = currentTourData();
    if (!data) return;
    const stops = stopsOf(data.ids);
    if (!stops.length) return;
    const points = stops.map((p) => [p.lat, p.lng]);
    const mobile = isMobile();
    App.fitBounds(L.latLngBounds(points), {
      points,
      paddingTopLeft: [mobile ? 30 : 60, App.chrome().top + 2],
      paddingBottomRight: [mobile ? 30 : 400, mobile ? Math.round(window.innerHeight * 0.5) : 60],
      maxZoom: 16,
      animate: !App.prefersReducedMotion(),
    });
  }
})();
