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
  const iphone = /iPhone|iPod/.test(navigator.userAgent);
  if (standalone && iphone) {
    // Auf dem iPhone füllt die App immer den ganzen Bildschirm. Dessen Höhe kommt hier aus
    // screen.*, weil iOS in diesem Modus je nach Version auch 100lvh zu kurz meldet
    // (screen.width/height drehen sich auf dem iPhone nicht mit). Verwendet in app.css.
    const setScreenHeight = () => {
      const portrait = matchMedia("(orientation: portrait)").matches;
      const height = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
      root.style.setProperty("--screen-h", `${height}px`);
    };
    setScreenHeight();
    ["resize", "orientationchange"].forEach((type) => window.addEventListener(type, setScreenHeight, { passive: true }));
  }

  // ---------- iPhone-Safari (Tab): Karte hinter Safaris Leisten ----------
  // Safari zeichnet hinter seinen Leisten nur gewöhnlichen Seiteninhalt, der über den
  // sichtbaren Bereich hinausragt (Aufbau dazu in app.css bei „html.spill“ / „html.bleed“).
  //   Standard auf dem iPhone: Die Karte ragt nach unten hinaus und liegt damit hinter
  //     Safaris unterer Leiste.
  //   Versuch ?randlos=1 (Variante ?randlos=2): zusätzlich oben hinter die Uhrzeit. Dafür
  //     muss die Seite ein Stück gescrollt stehen.
  //   ?randlos=0 schaltet beides ab. Die Wahl wird gemerkt, ?randlos=auto vergisst sie.
  const MODE_KEY = "stadtapp.randlos";
  if (params.has("randlos")) {
    const wanted = params.get("randlos");
    store.set(MODE_KEY, ["0", "1", "2"].includes(wanted) ? wanted : null);
  }
  const mode = store.get(MODE_KEY);
  const ios = iphone || /iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const canClip = !!(window.CSS && CSS.supports && CSS.supports("overflow", "clip"));
  const spill = ios && !standalone && canClip && mode !== "0";
  const runway = spill && (mode === "1" || mode === "2");
  if (spill) {
    root.classList.add("spill");
    if (runway) root.classList.add("bleed");
    if (mode === "2") root.classList.add("bleed-open");
  }

  // Im Safari-Tab wie in der Home-Bildschirm-App kann die Seite höher sein als der sichtbare
  // Bereich (in der App, solange iOS ihn zu kurz misst). Verrutschen darf sie trotzdem nie,
  // sonst läge die Karte nicht mehr unter den schwebenden Leisten: Sie bleibt ganz oben bzw.
  // beim Versuch um die obere Zugabe gescrollt. Verschiebt der Browser sie (Fokus, Drehen,
  // Zurück-Navigation), wird sie wieder ausgerichtet – nur nicht, solange die
  // Bildschirmtastatur offen ist: Dann schiebt iOS das Eingabefeld selbst ins Sichtbare.
  if (spill || (standalone && iphone)) {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    const view = window.visualViewport;
    const keyboardOpen = () => !!view && view.height < window.innerHeight - 120;
    const pin = () => {
      if (keyboardOpen()) return;
      const offset = runway ? parseFloat(getComputedStyle(root).getPropertyValue("--bleed")) || 0 : 0;
      if (Math.abs(window.scrollY - offset) > 0.5 || window.scrollX !== 0) window.scrollTo(0, offset);
    };
    ["DOMContentLoaded", "load", "pageshow", "scroll", "resize", "orientationchange"].forEach((type) =>
      window.addEventListener(type, pin, { passive: true })
    );
    if (view) view.addEventListener("resize", pin);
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
