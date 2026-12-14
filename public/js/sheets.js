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
  const FALL_MS = 300; // wie --sheet-fall: Hülle und Innenfläche kommen gemeinsam an
  const SNAP_MS = 380;

  // Nach oben gibt das Sheet nur zäh nach: je weiter gezogen, desto weniger Bewegung.
  const rubber = (distance) => 46 * (1 - 1 / (distance / 140 + 1));

  const sheets = (App.sheets = {
    init() {
      const all = [...document.querySelectorAll("[data-sheet]")];
      const sync = () => document.body.classList.toggle("sheet-open", all.some((el) => !el.hidden));

      const observer = new MutationObserver((records) => {
        sync();
        records.forEach(({ target }) => moveFocus(target));
      });
      all.forEach((sheet) => {
        observer.observe(sheet, { attributes: true, attributeFilter: ["hidden"] });
        bindDrag(sheet);
      });
      sync();

      document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape" || !mobile.matches) return;
        const open = all.find((el) => !el.hidden);
        if (open) sheets.close(open);
      });
    },

    close(sheet) {
      const button = sheet.querySelector("[data-sheet-close]");
      if (button) button.click();
    },
  });

  // Die Tab-Leiste ist unsichtbar, solange ein Sheet offen ist: Der Fokus wandert ins Sheet
  // und beim Schließen zurück auf den Knopf, der es geöffnet hat.
  function moveFocus(sheet) {
    if (!mobile.matches) return;
    const trigger = document.querySelector(`[aria-controls="${sheet.id}"]`);
    const active = document.activeElement;
    if (!sheet.hidden) {
      if (active && active.closest("#nav-actions") && !sheet.contains(active)) sheet.focus({ preventScroll: true });
    } else if (trigger && (sheet.contains(active) || active === sheet)) {
      trigger.focus({ preventScroll: true });
    }
  }

  function currentOffset(sheet) {
    const transform = getComputedStyle(sheet).transform;
    return transform && transform !== "none" ? new DOMMatrixReadOnly(transform).m42 : 0;
  }

  function bindDrag(sheet) {
    let drag = null; // { id, zone, startY, base, offset, moved, samples }
    let settle = null; // laufende Rückstell-Animation der Hülle

    const place = (y) => {
      sheet.style.transform = y ? `translate3d(0, ${y}px, 0)` : "";
    };

    // Lässt die Hülle von ihrer aktuellen Lage zurück auf die Ruhelage gleiten.
    const settleFrom = (from, duration) => {
      place(0);
      if (settle) settle.cancel();
      settle = null;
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
      const { zone, moved, offset, samples } = drag;
      drag = null;
      if (zone.hasPointerCapture(e.pointerId)) zone.releasePointerCapture(e.pointerId);
      sheet.classList.remove("sheet-dragging");
      if (!moved) return;

      const velocity = cancelled ? 0 : velocityOf(samples, e.timeStamp);
      const limit = Math.min(sheet.offsetHeight * DISMISS_SHARE, DISMISS_MAX);
      const dismiss = !cancelled && !sheet.hidden && ((velocity > FLICK && offset > 12) || (offset > limit && velocity > -0.2));

      if (dismiss) {
        // Die Hülle gleitet zurück, während die Innenfläche (CSS) zur Leiste zusammenläuft:
        // Aus jeder Lage landet das Sheet genau in der Tab-Leiste.
        settleFrom(offset, FALL_MS);
        sheets.close(sheet);
      } else {
        settleFrom(offset, SNAP_MS);
      }
    };

    sheet.querySelectorAll("[data-sheet-handle]").forEach((zone) => {
      zone.addEventListener("pointerdown", (e) => {
        if (drag || sheet.hidden || !mobile.matches) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (e.target.closest("button, a, input, select, textarea, label")) return;

        // Mitten im Zurückgleiten gegriffen: von der aktuellen Lage aus weiterziehen.
        const base = currentOffset(sheet);
        if (settle) {
          settle.cancel();
          settle = null;
        }
        place(base);
        drag = {
          id: e.pointerId,
          zone,
          startY: e.clientY,
          base,
          offset: base,
          moved: base !== 0,
          samples: [{ t: e.timeStamp, y: e.clientY }],
        };
        zone.setPointerCapture(e.pointerId);
      });

      zone.addEventListener("pointermove", (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const delta = e.clientY - drag.startY;
        if (!drag.moved) {
          if (Math.abs(delta) < SLOP) return;
          drag.moved = true;
          // Ohne Sprung losfahren: Die Strecke bis zur Schwelle zählt nicht mit.
          drag.startY += Math.sign(delta) * SLOP;
          sheet.classList.add("sheet-dragging");
        }
        const raw = drag.base + (e.clientY - drag.startY);
        drag.offset = raw >= 0 ? raw : -rubber(-raw);
        place(drag.offset);

        drag.samples.push({ t: e.timeStamp, y: e.clientY });
        while (drag.samples.length > 2 && e.timeStamp - drag.samples[0].t > 100) drag.samples.shift();
      });

      zone.addEventListener("pointerup", (e) => end(e, false));
      zone.addEventListener("pointercancel", (e) => end(e, true));
    });

    // Wird das Sheet anderweitig geschlossen, während es verschoben ist: Lage aufräumen.
    new MutationObserver(() => {
      if (!sheet.hidden || drag === null) return;
      const { offset, zone, id } = drag;
      drag = null;
      if (zone.hasPointerCapture(id)) zone.releasePointerCapture(id);
      sheet.classList.remove("sheet-dragging");
      settleFrom(offset, FALL_MS);
    }).observe(sheet, { attributes: true, attributeFilter: ["hidden"] });

    // Wechsel auf die breite Ansicht: Dort gibt es kein Ziehen.
    mobile.addEventListener("change", () => {
      if (mobile.matches) return;
      drag = null;
      if (settle) settle.cancel();
      settle = null;
      place(0);
    });
  }
})();
