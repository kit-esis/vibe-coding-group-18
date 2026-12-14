// Sheets auf dem Smartphone: Liste, Touren und Filter wachsen aus der Tab-Leiste (siehe app.css).
// Dieses Modul meldet der Seite, ob ein Sheet offen ist (die Tab-Leiste macht dann Platz),
// führt den Fokus mit und lässt ein Sheet an Griff oder Kopfzeile nach unten wegziehen.
(function () {
  const mobile = window.matchMedia("(max-width: 640px)");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const SLOP = 4; // px, bis aus einem Tippen ein Ziehen wird
  const DISMISS_SHARE = 0.3; // Anteil der Sheet-Höhe, ab dem Loslassen schließt
  const DISMISS_MAX = 170; // … höchstens aber so viele px
  const FLICK = 0.5; // px/ms: ein schneller Wisch nach unten schließt unabhängig von der Strecke
  const EASE = "cubic-bezier(0.32, 0.72, 0, 1)"; // wie --ease-drawer
  const RISE_MS = 440; // wie --sheet-rise
  const FALL_MS = 300; // wie --sheet-fall: Hülle und Innenfläche kommen gemeinsam an
  const SNAP_MS = 380;

  // Nach oben gibt das Sheet nur zäh nach: je weiter gezogen, desto weniger Bewegung.
  const rubber = (distance) => 46 * (1 - 1 / (distance / 140 + 1));
  // Umkehrung: aus der gezeigten Lage zurück auf die gezogene Strecke (für das Nachgreifen).
  const unrubber = (shown) => (140 * Math.min(shown, 45)) / (46 - Math.min(shown, 45));

  // Doppeltipp-Schutz: Ein Sheet erscheint genau dort, wo eben noch die Tab-Leiste war (und
  // umgekehrt). Der zweite Tipp eines Doppeltipps träfe sonst das, was gerade erst
  // erschienen ist – eine Listenzeile, einen Filter-Schalter, einen anderen Tab.
  const GUARD_MS = 500; // etwas länger als das Aufwachsen des Sheets
  const GUARD_RADIUS = 30; // px um den ersten Tipp

  const focusWithin = new WeakSet(); // Sheets, in denen der Fokus zuletzt lag

  const sheets = (App.sheets = {
    init() {
      const all = [...document.querySelectorAll("[data-sheet]")];
      const openSheets = () => all.filter((el) => !el.hidden);
      const sync = () => document.body.classList.toggle("sheet-open", openSheets().length > 0);
      let topmost = null; // das zuletzt geöffnete Sheet
      let lastTap = null; // { x, y, t } des letzten echten Tipps
      let guard = null; // { x, y, until }

      const observer = new MutationObserver((records) => {
        sync();
        const changed = [...new Set(records.map((record) => record.target))];
        changed.forEach((sheet) => {
          if (!sheet.hidden) topmost = sheet;
        });
        moveFocus(changed);
        // Kam das Öffnen oder Schließen von einem Tipp, gilt um ihn herum kurz der Schutz.
        if (mobile.matches && lastTap && performance.now() - lastTap.t < 100) {
          guard = { x: lastTap.x, y: lastTap.y, until: lastTap.t + GUARD_MS };
        }
      });
      all.forEach((sheet) => {
        observer.observe(sheet, { attributes: true, attributeFilter: ["hidden"] });
        // Chromium nimmt einem Element den Fokus, sobald es `hidden` bekommt – noch bevor der
        // Beobachter läuft. Deshalb merkt sich das Modul selbst, ob der Fokus im Sheet lag.
        sheet.addEventListener("focusin", () => focusWithin.add(sheet));
        sheet.addEventListener("focusout", (e) => {
          if (e.relatedTarget && !sheet.contains(e.relatedTarget)) focusWithin.delete(sheet);
        });
        bindDrag(sheet);
      });
      sync();

      document.addEventListener(
        "click",
        (e) => {
          // Nur echte Tipps und Mausklicks: Tastatur (detail 0) und Skript-Klicks sind nie gemeint.
          if (!e.isTrusted || e.detail === 0) return;
          if (guard && e.timeStamp < guard.until && Math.hypot(e.clientX - guard.x, e.clientY - guard.y) < GUARD_RADIUS) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          lastTap = { x: e.clientX, y: e.clientY, t: e.timeStamp };
        },
        true
      );

      // In der Einfangphase: Der Zustand wird geprüft, bevor ein anderes Modul auf dieselbe
      // Taste reagiert und z. B. die Positionswahl schon beendet hat.
      document.addEventListener(
        "keydown",
        (e) => {
          if (e.key !== "Escape" || !mobile.matches || e.isComposing) return;
          // Escape gilt immer dem Obersten: Ein offener Dialog, das Kartenstil-Menü, die
          // Positionswahl auf der Karte oder ein Eingabefeld (Suche, Tourname) gehen vor.
          if (document.querySelector("dialog[open], .style-panel:not([hidden])")) return;
          if (document.body.classList.contains("picking")) return;
          if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
          const open = topmost && !topmost.hidden ? topmost : openSheets()[0];
          if (open) sheets.close(open);
        },
        true
      );

      // Wechsel in die schmale Ansicht (Drehen, Fenster verkleinern): Dort ist immer nur ein
      // Sheet offen – das zuletzt geöffnete bleibt.
      mobile.addEventListener("change", () => {
        if (!mobile.matches) return;
        const open = openSheets();
        const keep = topmost && !topmost.hidden ? topmost : open[open.length - 1];
        open.forEach((sheet) => {
          if (sheet !== keep) sheets.close(sheet);
        });
      });
    },

    close(sheet) {
      const button = sheet.querySelector("[data-sheet-close]");
      if (button) button.click();
    },
  });

  // Die Tab-Leiste ist unsichtbar, solange ein Sheet offen ist: Der Fokus wandert ins Sheet
  // und beim Schließen zurück auf den Knopf, der es geöffnet hat. `changed` sind die Sheets,
  // die gerade geöffnet oder geschlossen wurden.
  function moveFocus(changed) {
    if (!mobile.matches) return;
    const active = document.activeElement;
    const closed = changed.filter((sheet) => sheet.hidden);
    const opened = changed.filter((sheet) => !sheet.hidden);
    // Lag der Fokus in einem der geschlossenen Sheets (oder hat der Browser ihn dort gerade entfernt)?
    const lost = !active || active === document.body;
    const from = closed.find((sheet) => sheet.contains(active) || (lost && focusWithin.has(sheet)));
    closed.forEach((sheet) => focusWithin.delete(sheet));

    const target = opened[opened.length - 1];
    if (target) {
      // Woher der Fokus kommt, zählt nicht: iOS setzt beim Antippen eines Knopfs keinen.
      // Ziel ist die Überschrift des Sheets (siehe index.ejs).
      if (!target.contains(active)) (target.querySelector("[data-sheet-title]") || target).focus({ preventScroll: true });
    } else if (from) {
      const trigger = document.querySelector(`[aria-controls="${from.id}"]`);
      if (trigger) trigger.focus({ preventScroll: true });
    }
  }

  function currentOffset(sheet) {
    const transform = getComputedStyle(sheet).transform;
    return transform && transform !== "none" ? new DOMMatrixReadOnly(transform).m42 : 0;
  }

  function bindDrag(sheet) {
    const zones = [...sheet.querySelectorAll("[data-sheet-handle]")];
    const closer = sheet.querySelector("[data-sheet-close]");
    let drag = null; // { id, startY, base, offset, moved, samples }
    let settle = null; // laufende Rückstell-Animation der Hülle
    let parked = 0; // Timer: Lage erst zurücksetzen, wenn das Sheet ausgeblendet ist
    let rising = 0; // Timer: Ende des Aufwachsens

    const place = (y) => {
      sheet.style.transform = y ? `translate3d(0, ${y}px, 0)` : "";
    };

    const within = (el, e) => {
      const box = el.getBoundingClientRect();
      return e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
    };

    // Solange das Sheet aufwächst, trifft ein Tipp im oberen Teil mitunter nur die Hülle:
    // Chromium rechnet den Zuschnitt der Innenfläche erst nach der Animation neu. Griff,
    // Kopfzeile und X sind dann schon zu sehen – also entscheidet dort die Lage des Tipps.
    const onCloser = (e) => !!closer && e.target === sheet && within(closer, e);
    const onHandle = (e) => {
      if (e.target === sheet) return !onCloser(e) && zones.some((zone) => within(zone, e));
      return !!e.target.closest("[data-sheet-handle]") && !e.target.closest("button, a, input, select, textarea, label");
    };

    // Beendet das Ziehen und gibt den Zeiger frei; liefert den letzten Stand.
    const release = () => {
      const last = drag;
      drag = null;
      if (last && sheet.hasPointerCapture(last.id)) sheet.releasePointerCapture(last.id);
      return last;
    };

    // Bringt die Hülle aus der Lage `from` in die Ruhelage. `leaving`: Das Sheet schließt gerade.
    const settleFrom = (from, duration, leaving) => {
      if (settle) settle.cancel();
      settle = null;
      clearTimeout(parked);
      if (from && leaving && reducedMotion.matches) {
        // Ohne Bewegung blendet das Sheet dort aus, wo es losgelassen wurde. Erst danach
        // kehrt die (dann unsichtbare) Hülle in die Ruhelage zurück.
        place(from);
        parked = setTimeout(() => place(0), duration);
        return;
      }
      place(0);
      if (!from || reducedMotion.matches) return;
      const animation = sheet.animate(
        [{ transform: `translate3d(0, ${from}px, 0)` }, { transform: "translate3d(0, 0, 0)" }],
        { duration, easing: EASE }
      );
      settle = animation;
      const done = () => {
        if (settle === animation) settle = null;
      };
      animation.finished.then(done, done);
    };

    const velocityOf = (samples, now) => {
      const last = samples[samples.length - 1];
      // Stand der Finger vor dem Loslassen still, zählt das nicht als Wisch.
      if (!last || now - last.t > 80 || samples.length < 2) return 0;
      const first = samples[0];
      return (last.y - first.y) / Math.max(1, last.t - first.t);
    };

    const end = (e, cancelled) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { moved, offset, samples } = release();
      if (!moved) return;

      const velocity = cancelled ? 0 : velocityOf(samples, e.timeStamp);
      const limit = Math.min(sheet.offsetHeight * DISMISS_SHARE, DISMISS_MAX);
      const dismiss = !cancelled && !sheet.hidden && ((velocity > FLICK && offset > 12) || (offset > limit && velocity > -0.2));

      if (dismiss) {
        // Die Hülle gleitet zurück, während die Innenfläche (CSS) zur Leiste zusammenläuft:
        // Aus jeder Lage landet das Sheet genau in der Tab-Leiste.
        settleFrom(offset, FALL_MS, true);
        sheets.close(sheet);
      } else {
        settleFrom(offset, SNAP_MS, false);
      }
    };

    // Alle Zeiger-Ereignisse laufen über die Hülle: Sie hält auch den Zeiger fest.
    sheet.addEventListener("pointerdown", (e) => {
      if (drag || sheet.hidden || !mobile.matches) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!onHandle(e)) return;

      // Mitten im Zurückgleiten gegriffen: von der aktuellen Lage aus weiterziehen. Oberhalb
      // der Ruhelage ist die gezeigte Lage gedämpft – gerechnet wird mit der gezogenen Strecke,
      // sonst spränge das Sheet beim ersten Millimeter.
      const at = currentOffset(sheet);
      if (settle) {
        settle.cancel();
        settle = null;
      }
      clearTimeout(parked);
      place(at);
      drag = {
        id: e.pointerId,
        startY: e.clientY,
        base: at >= 0 ? at : -unrubber(-at),
        offset: at,
        moved: at !== 0,
        samples: [{ t: e.timeStamp, y: e.clientY }],
      };
      sheet.setPointerCapture(e.pointerId);
    });

    sheet.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      // Maus ohne gedrückte Taste: Das Loslassen ging verloren (z. B. außerhalb des Fensters).
      if (e.pointerType === "mouse" && !(e.buttons & 1)) {
        end(e, true);
        return;
      }
      const delta = e.clientY - drag.startY;
      if (!drag.moved) {
        if (Math.abs(delta) < SLOP) return;
        drag.moved = true;
        // Ohne Sprung losfahren: Die Strecke bis zur Schwelle zählt nicht mit.
        drag.startY += Math.sign(delta) * SLOP;
      }
      const raw = drag.base + (e.clientY - drag.startY);
      drag.offset = raw >= 0 ? raw : -rubber(-raw);
      place(drag.offset);

      drag.samples.push({ t: e.timeStamp, y: e.clientY });
      while (drag.samples.length > 2 && e.timeStamp - drag.samples[0].t > 100) drag.samples.shift();
    });

    sheet.addEventListener("pointerup", (e) => end(e, false));
    sheet.addEventListener("pointercancel", (e) => end(e, true));
    // Nach pointerup und pointercancel ist das Ziehen schon beendet; hier landet nur, wem der
    // Zeiger auf anderem Weg entzogen wurde.
    sheet.addEventListener("lostpointercapture", (e) => end(e, true));

    sheet.addEventListener("click", (e) => {
      if (mobile.matches && onCloser(e)) sheets.close(sheet);
    });

    new MutationObserver(() => {
      clearTimeout(rising);
      if (!sheet.hidden) {
        // Frisch geöffnet: Ruhelage, und bis zum Ende des Aufwachsens gehört jede Berührung
        // der Hülle dem Sheet (siehe .sheet-rising in app.css).
        clearTimeout(parked);
        place(0);
        if (mobile.matches) {
          sheet.classList.add("sheet-rising");
          rising = setTimeout(() => sheet.classList.remove("sheet-rising"), RISE_MS + 80);
        }
        return;
      }
      sheet.classList.remove("sheet-rising");
      // Anderweitig geschlossen, während das Sheet verschoben ist: Lage aufräumen.
      const last = release();
      if (last) settleFrom(last.offset, FALL_MS, true);
    }).observe(sheet, { attributes: true, attributeFilter: ["hidden"] });

    // Wechsel auf die breite Ansicht: Dort gibt es kein Ziehen.
    mobile.addEventListener("change", () => {
      if (mobile.matches) return;
      release();
      if (settle) settle.cancel();
      settle = null;
      clearTimeout(parked);
      clearTimeout(rising);
      sheet.classList.remove("sheet-rising");
      place(0);
    });
  }
})();
