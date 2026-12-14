// Gemeinsame Grundfunktionen der StadtApp (Event-Bus, API-Aufrufe, Hilfsfunktionen).
(function () {
  const listeners = {};

  const App = (window.App = {
    config: window.APP_CONFIG || {},
    state: {},

    on(event, fn) {
      (listeners[event] = listeners[event] || []).push(fn);
    },

    emit(event, payload) {
      (listeners[event] || []).forEach((fn) => {
        try {
          fn(payload);
        } catch (err) {
          console.error(`Fehler im Listener für "${event}":`, err);
        }
      });
    },

    $(selector, root = document) {
      return root.querySelector(selector);
    },

    // SVG-Icon aus dem Sprite (siehe lib/icons.js), z. B. App.icon("map-pin").
    icon(name, className = "") {
      return `<svg class="i ${className}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
    },

    escapeHtml(value) {
      return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    },

    // Aufruf der eigenen Server-API. Wirft einen Error mit verständlicher Meldung.
    async api(method, url, body) {
      const options = { method, headers: {} };
      if (body !== undefined) {
        options.headers["Content-Type"] = "application/json";
        options.body = JSON.stringify(body);
      }
      let response;
      try {
        response = await fetch(url, options);
      } catch (err) {
        throw new Error("Keine Verbindung zum Server.");
      }
      const data = response.status === 204 ? null : await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error((data && data.error) || `Serverfehler (${response.status})`);
      }
      return data;
    },

    // 850 -> "850 m", 7300 -> "7,3 km"
    formatDistance(meters) {
      if (!Number.isFinite(meters)) return "–";
      if (meters < 1000) return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
      return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0).replace(".", ",")} km`;
    },

    // 480 -> "8 min", 5520 -> "1 h 32 min"
    formatDuration(seconds) {
      if (!Number.isFinite(seconds)) return "–";
      const minutes = Math.max(1, Math.round(seconds / 60));
      if (minutes < 60) return `${minutes} min`;
      const h = Math.floor(minutes / 60);
      const m = minutes % 60;
      return m ? `${h} h ${m} min` : `${h} h`;
    },

    formatDate(iso) {
      if (!iso) return "";
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return "";
      return date.toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
    },

    // Sicherheitsabfrage als eigenes Fenster. Liefert ein Promise<boolean>.
    confirm(message, { okLabel = "Löschen", title = "Wirklich löschen?" } = {}) {
      const dialog = document.getElementById("confirm-dialog");
      dialog.querySelector(".alert-title").textContent = title;
      document.getElementById("confirm-message").textContent = message;
      document.getElementById("confirm-ok").textContent = okLabel;
      dialog.returnValue = "";
      dialog.showModal();
      return new Promise((resolve) => {
        dialog.addEventListener("close", () => resolve(dialog.returnValue === "ok"), { once: true });
      });
    },

    prefersReducedMotion() {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    },

    // 1 -> "1 Stopp", 3 -> "3 Stopps"
    plural(count, one, many) {
      return `${count} ${count === 1 ? one : many}`;
    },

    // Hinweis oben am Bildschirm (wie ein iOS-Banner). Der Timer pausiert, solange der Tab nicht sichtbar ist,
    // damit keine Meldung ungelesen verschwindet.
    toast(message, type = "info", timeout = 3500) {
      const container = document.getElementById("toasts");
      if (!container) return;
      const el = document.createElement("div");
      el.className = `toast toast-${type}`;
      el.setAttribute("role", type === "error" ? "alert" : "status");
      const iconName = { success: "circle-check", error: "circle-alert" }[type] || "info";
      el.innerHTML = `<span class="toast-icon">${App.icon(iconName)}</span><span class="toast-text"></span>`;
      el.querySelector(".toast-text").textContent = message;
      container.appendChild(el);

      let remaining = timeout;
      let startedAt = 0;
      let timer = null;

      const dismiss = () => {
        document.removeEventListener("visibilitychange", onVisibility);
        el.classList.add("toast-hide");
        el.addEventListener("transitionend", () => el.remove(), { once: true });
        setTimeout(() => el.remove(), 400); // Fallback ohne Transition
      };
      const start = () => {
        startedAt = Date.now();
        timer = setTimeout(dismiss, remaining);
      };
      const onVisibility = () => {
        if (document.hidden) {
          clearTimeout(timer);
          remaining = Math.max(0, remaining - (Date.now() - startedAt));
        } else {
          start();
        }
      };

      document.addEventListener("visibilitychange", onVisibility);
      if (!document.hidden) start();
    },
  });
})();
