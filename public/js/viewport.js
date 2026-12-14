// Wird im <head> geladen und läuft vor dem ersten Zeichnen: stellt fest, wie die Seite
// angezeigt wird (Browser-Tab oder Home-Bildschirm-App), und setzt dafür Klassen an <html>.
(function () {
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const store = {
    get(key) {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      } catch {
        /* privater Modus: dann eben ohne Merken */
      }
    },
  };

  // Gewählten Kartenstil sofort übernehmen: Daran hängt die Hintergrundfarbe der Seite.
  const savedStyle = store.get("stadtapp.mapStyle");
  if (savedStyle && /^[a-z]+$/.test(savedStyle)) root.dataset.mapStyle = savedStyle;

  // Vom Home-Bildschirm gestartet? (navigator.standalone gibt es nur auf dem iPhone/iPad.)
  const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  root.classList.toggle("standalone", standalone);

  // ---------- Versuch „randlos“ im iPhone-Safari ----------
  // Einschalten mit ?randlos=1 (Variante 2: ?randlos=2), ausschalten mit ?randlos=0.
  // Die Wahl wird gemerkt. Aufbau und Hintergrund stehen in app.css bei „html.bleed“.
  const BLEED_KEY = "stadtapp.randlos";
  if (params.has("randlos")) {
    const wanted = params.get("randlos");
    store.set(BLEED_KEY, wanted === "1" || wanted === "2" ? wanted : null);
  }
  const bleed = standalone ? null : store.get(BLEED_KEY);
  if (bleed) {
    root.classList.add("bleed");
    if (bleed === "2") root.classList.add("bleed-open");
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    // Die Seite bleibt immer um die obere Zugabe gescrollt. Verschiebt der Browser sie
    // (Tastatur, Drehen, Zurück-Navigation), wird sie sofort wieder ausgerichtet.
    const pin = () => {
      const offset = parseFloat(getComputedStyle(root).getPropertyValue("--bleed")) || 0;
      if (Math.abs(window.scrollY - offset) > 0.5 || window.scrollX !== 0) window.scrollTo(0, offset);
    };
    ["DOMContentLoaded", "load", "pageshow", "scroll", "resize", "orientationchange"].forEach((type) =>
      window.addEventListener(type, pin, { passive: true })
    );
  }

  // ---------- Diagnose: ?debug=1 zeigt die Messwerte des Geräts ----------
  // Ein Screenshot davon zeigt, wie groß iOS die Seite wirklich macht – das lässt sich
  // nur auf dem echten Gerät sehen.
  if (params.get("debug") === "1") {
    window.addEventListener("DOMContentLoaded", () => {
      const probe = document.createElement("div");
      probe.style.cssText =
        "position:absolute;visibility:hidden;pointer-events:none;top:0;left:0;width:0;" +
        "padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
      const units = ["svh", "dvh", "lvh"].map((unit) => {
        const el = document.createElement("div");
        el.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;top:0;left:0;width:0;height:100${unit}`;
        document.body.append(el);
        return [unit, el];
      });
      const out = document.createElement("pre");
      out.className = "viewport-debug";
      document.body.append(probe);
      (document.querySelector(".app-main") || document.body).append(out);

      const render = () => {
        const inset = getComputedStyle(probe);
        const vv = window.visualViewport;
        // Safari meldet seit iOS 26 eine feste Systemnummer; die echte Version steht in „Version/…“
        // (fehlt in der Home-Bildschirm-App – dort bitte in den Einstellungen nachsehen).
        const safari = navigator.userAgent.match(/Version\/([\d.]+)/);
        const system = navigator.userAgent.match(/OS (\d+[_\d]*) like Mac/);
        out.textContent = [
          `${standalone ? "Home-Bildschirm-App" : "Browser-Tab"} · Safari ${safari ? safari[1] : "–"} · Kennung ${system ? system[1].replace(/_/g, ".") : "–"}`,
          `Bildschirm ${screen.width}×${screen.height} · Fenster ${window.innerWidth}×${window.innerHeight}`,
          `sichtbar ${vv ? Math.round(vv.width) + "×" + Math.round(vv.height) + " ab " + Math.round(vv.offsetTop) : "–"}`,
          units.map(([unit, el]) => `${unit} ${el.offsetHeight}`).join(" · "),
          `Ränder oben ${inset.paddingTop} unten ${inset.paddingBottom} links ${inset.paddingLeft} rechts ${inset.paddingRight}`,
          `Seite ${root.scrollHeight} hoch (Rahmen ${root.clientHeight}) · gescrollt ${Math.round(window.scrollY)}`,
          `Modus ${root.className || "–"} · Stil ${root.dataset.mapStyle || "–"}`,
        ].join("\n");
      };
      render();
      ["resize", "scroll", "orientationchange"].forEach((type) => window.addEventListener(type, render, { passive: true }));
      setInterval(render, 1000);
    });
  }
})();
