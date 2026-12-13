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

    formatDate(iso) {
      if (!iso) return "";
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return "";
      return date.toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
    },

    // Sicherheitsabfrage als eigenes Fenster. Liefert ein Promise<boolean>.
    confirm(message, { okLabel = "Löschen" } = {}) {
      const dialog = document.getElementById("confirm-dialog");
      document.getElementById("confirm-message").textContent = message;
      document.getElementById("confirm-ok").textContent = okLabel;
      dialog.returnValue = "";
      dialog.showModal();
      return new Promise((resolve) => {
        dialog.addEventListener("close", () => resolve(dialog.returnValue === "ok"), { once: true });
      });
    },

    toast(message, type = "info", timeout = 3500) {
      const container = document.getElementById("toasts");
      if (!container) return;
      const el = document.createElement("div");
      el.className = `toast toast-${type}`;
      el.textContent = message;
      container.appendChild(el);
      setTimeout(() => {
        el.classList.add("toast-hide");
        setTimeout(() => el.remove(), 300);
      }, timeout);
    },
  });
})();
