const crypto = require("crypto");
const express = require("express");
const { parsePoi } = require("./validate");
const { CATEGORIES } = require("./categories");

function createApi(store) {
  const router = express.Router();
  const db = () => store.data;
  const now = () => new Date().toISOString();

  function badRequest(res, errors) {
    return res.status(400).json({ error: errors.join(" "), errors });
  }

  function findPoi(req, res) {
    const poi = db().pois.find((p) => p.id === req.params.id);
    if (!poi) res.status(404).json({ error: "Dieser Ort existiert nicht (mehr)." });
    return poi;
  }

  // ---------- Kategorien ----------
  router.get("/categories", (req, res) => {
    res.json(CATEGORIES);
  });

  // ---------- Points of Interest ----------
  router.get("/pois", (req, res) => {
    res.json(db().pois);
  });

  router.post("/pois", (req, res) => {
    const { errors, value } = parsePoi(req.body);
    if (errors.length) return badRequest(res, errors);
    const poi = { id: crypto.randomUUID(), ...value, createdAt: now(), updatedAt: null };
    db().pois.push(poi);
    store.save();
    res.status(201).json(poi);
  });

  router.put("/pois/:id", (req, res) => {
    const poi = findPoi(req, res);
    if (!poi) return;
    const { errors, value } = parsePoi(req.body, poi);
    if (errors.length) return badRequest(res, errors);
    Object.assign(poi, value, { updatedAt: now() });
    store.save();
    res.json(poi);
  });

  router.delete("/pois/:id", (req, res) => {
    const poi = findPoi(req, res);
    if (!poi) return;
    db().pois = db().pois.filter((p) => p.id !== poi.id);
    store.save();
    res.status(204).end();
  });

  router.use((req, res) => res.status(404).json({ error: "Unbekannte API-Adresse." }));

  return router;
}

module.exports = createApi;
