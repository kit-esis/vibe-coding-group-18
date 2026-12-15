// Aufgabe 2: Points of Interest anlegen, anzeigen, bearbeiten und löschen.
(function () {
  const { escapeHtml } = App;
  const markers = new Map(); // POI-ID -> Leaflet-Marker
  const actions = []; // Buttons im Infofenster eines POI
  let map, layer;
  let pickCallback = null;
  let tempMarker = null;
  let openPoiId = null;
  let formState = null;
  let reverseController = null;
  let addressTouched = false;

  const pois = (App.pois = {
    // Weitere Module können hier Filter (poi => boolean) ergänzen.
    filters: [],
    // Weitere Module können Marker-Klicks abfangen (poi => true, wenn erledigt).
    clickInterceptors: [],

    init() {
      map = App.map;
      layer = L.layerGroup().addTo(map);

      registerBuiltinActions();
      bindForm();

      document.getElementById("btn-new-poi").addEventListener("click", () => pois.startCreate());
      document.getElementById("pick-cancel").addEventListener("click", () => pois.cancelPick());
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && pickCallback) pois.cancelPick();
      });

      // Klicks auf Buttons im Infofenster (Event-Delegation).
      document.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-poi-action]");
        if (!btn) return;
        const action = actions.find((a) => a.id === btn.dataset.poiAction);
        const poi = pois.get(btn.dataset.poiId);
        if (action && poi) action.handler(poi, btn);
      });

      map.on("popupclose", (e) => {
        if (e.popup && e.popup.options.poiId === openPoiId) {
          openPoiId = null;
          markSelected(null);
        }
      });

      App.on("pois:changed", () => {
        pois.renderMarkers();
        document.getElementById("poi-count").textContent = App.state.pois.length;
      });
    },

    get(id) {
      return (App.state.pois || []).find((p) => p.id === id);
    },

    isVisible(poi) {
      return pois.filters.every((fn) => fn(poi));
    },

    // Farbe und Symbol eines Markers (wird später durch die Kategorien ersetzt).
    style() {
      return { color: "#0088FF", symbol: "map-pin" };
    },

    // Runder Marker mit weißem Symbol und kleiner Spitze, darunter optional der Name.
    markerIcon(poi, extraClass = "") {
      const { color, symbol } = pois.style(poi);
      const label = poi.title ? `<span class="pin-label">${escapeHtml(poi.title)}</span>` : "";
      return L.divIcon({
        className: `poi-marker ${extraClass}`,
        html: `<div class="pin" style="--pin-color:${escapeHtml(color)}"><span class="pin-head">${App.icon(symbol || "map-pin")}</span></div>${label}`,
        iconSize: [34, 42],
        iconAnchor: [17, 42],
        popupAnchor: [0, -40],
      });
    },

    renderMarkers() {
      layer.clearLayers();
      markers.clear();
      for (const poi of App.state.pois || []) {
        if (!pois.isVisible(poi)) continue;
        const marker = L.marker([poi.lat, poi.lng], {
          icon: pois.markerIcon(poi),
          title: poi.title,
          alt: poi.title,
          riseOnHover: true,
        });
        marker.on("click", () => {
          if (pois.clickInterceptors.some((fn) => fn(poi))) return;
          pois.openPopup(poi.id);
        });
        marker.addTo(layer);
        markers.set(poi.id, marker);
      }
      markSelected(openPoiId);
      // Ein offenes Infofenster aktualisieren bzw. schließen.
      if (openPoiId) {
        const poi = pois.get(openPoiId);
        if (poi && pois.isVisible(poi)) pois.openPopup(poi.id);
        else map.closePopup();
      }
    },

    // Buttons im Infofenster registrieren: { id, label, order, className, handler(poi), when(poi) }
    registerAction(action) {
      actions.push(action);
      actions.sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
    },

    popupHtml(poi) {
      const meta = [];
      if (poi.address) meta.push(`<li>${App.icon("map-pin")}<span>${escapeHtml(poi.address)}</span></li>`);
      if (poi.author) meta.push(`<li>${App.icon("user")}<span>${escapeHtml(poi.author)}</span></li>`);
      const date = poi.updatedAt
        ? `Bearbeitet am ${App.formatDate(poi.updatedAt)}`
        : poi.createdAt
          ? `Angelegt am ${App.formatDate(poi.createdAt)}`
          : "";
      if (date) meta.push(`<li>${App.icon("clock")}<span>${date}</span></li>`);

      const buttons = actions
        .filter((a) => !a.when || a.when(poi))
        .map(
          (a) =>
            `<button type="button" class="action-btn ${a.className || ""}" data-poi-action="${a.id}" data-poi-id="${escapeHtml(poi.id)}">${a.label}</button>`
        )
        .join("");

      return `
        <article class="poi-popup">
          ${pois.popupBadge ? pois.popupBadge(poi) : ""}
          <h3 class="poi-title">${escapeHtml(poi.title)}</h3>
          ${poi.description ? `<p class="poi-desc">${escapeHtml(poi.description)}</p>` : ""}
          ${meta.length ? `<ul class="poi-meta">${meta.join("")}</ul>` : ""}
          <div class="popup-actions">${buttons}</div>
        </article>`;
    },

    openPopup(id, { fly = false } = {}) {
      const poi = pois.get(id);
      if (!poi) return;
      const latlng = L.latLng(poi.lat, poi.lng);
      const show = () => {
        openPoiId = poi.id;
        markSelected(poi.id);
        L.popup({ ...App.popupSize(), offset: [0, -40], poiId: poi.id, className: "poi-popup-wrapper" })
          .setLatLng(latlng)
          .setContent(pois.popupHtml(poi))
          .openOn(map);
      };
      if (fly) {
        // Der Ort landet im unteren Teil der Karte, das Infofenster hat darüber Platz.
        const height = map.getSize().y;
        const share = window.matchMedia("(max-width: 640px)").matches ? 0.3 : 0.24;
        App.flyTo(latlng, 16, show, { offsetY: Math.round(Math.min(240, height * share)) });
      } else {
        // Ein direkter Tipp auf einen Marker bricht einen noch laufenden Flug zu einem anderen Ort ab.
        App.cancelFlight();
        map._stop();
        show();
      }
    },

    // ---------- Position auf der Karte wählen ----------
    startPick(text, callback) {
      pois.cancelPick();
      pickCallback = callback;
      document.getElementById("pick-hint-text").textContent = text;
      document.getElementById("pick-hint").hidden = false;
      document.body.classList.add("picking");
      map.closePopup();
      map.on("click", onPickClick);
    },

    cancelPick() {
      pickCallback = null;
      document.getElementById("pick-hint").hidden = true;
      document.body.classList.remove("picking");
      map.off("click", onPickClick);
    },

    startCreate(prefill = {}) {
      if (prefill.lat !== undefined) return pois.openForm({ mode: "create", ...prefill });
      pois.startPick("Klicke auf die Karte, um die Position des neuen Orts zu wählen.", (latlng) =>
        pois.openForm({ mode: "create", lat: latlng.lat, lng: latlng.lng })
      );
    },

    // ---------- Formular ----------
    openForm({ mode, poi = null, lat, lng, title = "", address = "" }) {
      const form = document.getElementById("poi-form");
      const dialog = document.getElementById("poi-dialog");
      form.reset();
      hideError();

      formState = {
        mode,
        id: poi ? poi.id : null,
        lat: poi ? poi.lat : lat,
        lng: poi ? poi.lng : lng,
      };
      addressTouched = Boolean(address);

      form.elements.title.value = poi ? poi.title : title;
      form.elements.description.value = poi ? poi.description || "" : "";
      form.elements.address.value = poi ? poi.address || "" : address;
      form.elements.author.value = poi ? poi.author || "" : localStorage.getItem("stadtapp.author") || "";
      if (pois.fillFormExtras) pois.fillFormExtras(form, poi);

      document.getElementById("poi-dialog-title").textContent = mode === "edit" ? "Ort bearbeiten" : "Neuer POI";
      document.getElementById("poi-coords").textContent = coordsText();
      const meta = [];
      if (poi && poi.createdAt) meta.push(`Angelegt am ${App.formatDate(poi.createdAt)}`);
      if (poi && poi.updatedAt) meta.push(`Bearbeitet am ${App.formatDate(poi.updatedAt)}`);
      document.getElementById("poi-meta").textContent = meta.join("  ·  ");

      if (mode === "create") {
        tempMarker = L.marker([formState.lat, formState.lng], {
          icon: pois.markerIcon({}, "poi-marker-temp"),
          interactive: false,
        }).addTo(map);
        if (!address) fillAddress(false);
      }

      dialog.showModal();
      // Auf Touch-Geräten würde die Tastatur sofort das halbe Formular verdecken.
      if (!window.matchMedia("(pointer: coarse)").matches) form.elements.title.focus();
    },

    async remove(poi) {
      const ok = await App.confirm(`„${poi.title}“ wird dauerhaft gelöscht. Das kann nicht rückgängig gemacht werden.`, {
        title: "Ort löschen?",
      });
      if (!ok) return;
      try {
        await App.api("DELETE", `/api/pois/${encodeURIComponent(poi.id)}`);
        App.state.pois = App.state.pois.filter((p) => p.id !== poi.id);
        map.closePopup();
        App.emit("poi:deleted", poi);
        App.emit("pois:changed");
        App.toast(`„${poi.title}“ wurde gelöscht.`, "success");
      } catch (err) {
        App.toast(`Löschen fehlgeschlagen: ${err.message}`, "error", 6000);
      }
    },
  });

  function coordsText() {
    return formState ? `Position: ${formState.lat.toFixed(5)}, ${formState.lng.toFixed(5)}` : "";
  }

  // Hebt den Marker des geöffneten Orts hervor.
  function markSelected(id) {
    markers.forEach((marker, poiId) => {
      const el = marker.getElement();
      if (el) el.classList.toggle("is-selected", poiId === id);
      marker.setZIndexOffset(poiId === id ? 500 : 0);
    });
  }

  function onPickClick(e) {
    const callback = pickCallback;
    pois.cancelPick();
    if (callback) callback(e.latlng);
  }

  function registerBuiltinActions() {
    // Street View: offizieller Google-Maps-Link, braucht keinen API-Key.
    pois.registerAction({
      id: "streetview",
      label: `${App.icon("scan-eye")}<span>Street View</span>`,
      order: 20,
      handler: (poi) => window.open(App.streetViewUrl(poi.lat, poi.lng), "_blank", "noopener"),
    });
    pois.registerAction({
      id: "edit",
      label: `${App.icon("pencil")}<span>Bearbeiten</span>`,
      order: 80,
      handler: (poi) => pois.openForm({ mode: "edit", poi }),
    });
    pois.registerAction({
      id: "delete",
      label: `${App.icon("trash-2")}<span>Löschen</span>`,
      order: 90,
      className: "action-danger",
      handler: (poi) => pois.remove(poi),
    });
  }

  function showError(message) {
    const el = document.getElementById("poi-error");
    el.textContent = message;
    el.hidden = false;
  }

  function hideError() {
    document.getElementById("poi-error").hidden = true;
  }

  async function fillAddress(force) {
    if (!formState) return;
    const input = document.getElementById("poi-address");
    const button = document.getElementById("poi-address-refresh");
    const hint = document.getElementById("poi-coords");
    const coords = coordsText();

    if (reverseController) reverseController.abort();
    reverseController = new AbortController();
    const { signal } = reverseController;

    button.classList.add("spinning");
    input.placeholder = "Adresse wird ermittelt …";
    hint.textContent = coords;
    try {
      const address = await App.nominatim.reverse(formState.lat, formState.lng, signal);
      if (signal.aborted) return;
      if (force || !addressTouched) {
        input.value = address;
        addressTouched = false;
      }
      if (!address) hint.textContent = `${coords} · Keine Adresse gefunden – gerne von Hand eintragen.`;
    } catch (err) {
      if (signal.aborted) return;
      hint.textContent = `${coords} · Adresse konnte nicht automatisch ermittelt werden – gerne von Hand eintragen.`;
    } finally {
      if (!signal.aborted) {
        button.classList.remove("spinning");
        input.placeholder = "Straße Hausnummer, PLZ Ort";
      }
    }
  }

  function bindForm() {
    const form = document.getElementById("poi-form");
    const dialog = document.getElementById("poi-dialog");
    const submit = document.getElementById("poi-submit");

    form.elements.address.addEventListener("input", () => (addressTouched = true));
    document.getElementById("poi-address-refresh").addEventListener("click", () => fillAddress(true));
    dialog.querySelectorAll("[data-close]").forEach((btn) => btn.addEventListener("click", () => dialog.close()));
    // Klick auf den abgedunkelten Hintergrund schließt das Fenster.
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close();
    });

    dialog.addEventListener("close", () => {
      if (reverseController) reverseController.abort();
      document.getElementById("poi-address-refresh").classList.remove("spinning");
      if (tempMarker) {
        tempMarker.remove();
        tempMarker = null;
      }
      formState = null;
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!formState) return;
      hideError();

      const body = {
        title: form.elements.title.value.trim(),
        description: form.elements.description.value.trim(),
        address: form.elements.address.value.trim(),
        author: form.elements.author.value.trim(),
        lat: formState.lat,
        lng: formState.lng,
      };
      if (pois.readFormExtras) Object.assign(body, pois.readFormExtras(form));
      if (!body.title) {
        showError("Bitte gib einen Titel ein.");
        form.elements.title.focus();
        return;
      }
      const extraError = pois.validateFormExtras && pois.validateFormExtras(body);
      if (extraError) {
        showError(extraError);
        return;
      }

      submit.disabled = true;
      try {
        const { mode, id } = formState;
        const saved =
          mode === "edit"
            ? await App.api("PUT", `/api/pois/${encodeURIComponent(id)}`, body)
            : await App.api("POST", "/api/pois", body);

        if (mode === "edit") {
          App.state.pois = App.state.pois.map((p) => (p.id === saved.id ? saved : p));
        } else {
          App.state.pois = [...App.state.pois, saved];
        }
        if (body.author) localStorage.setItem("stadtapp.author", body.author);
        dialog.close();
        App.emit("pois:changed");
        App.toast(mode === "edit" ? "Änderungen gespeichert." : `„${saved.title}“ wurde angelegt.`, "success");
        if (pois.isVisible(saved)) pois.openPopup(saved.id);
      } catch (err) {
        showError(err.message);
      } finally {
        submit.disabled = false;
      }
    });
  }
})();
