// Anbindung an OpenStreetMap Nominatim (Adressen zu Koordinaten und umgekehrt).
(function () {
  const BASE = "https://nominatim.openstreetmap.org";

  function formatAddress(address, fallback = "") {
    if (!address) return fallback;
    const streetName =
      address.road || address.pedestrian || address.footway || address.path || address.square || address.place;
    const street = [streetName, address.house_number].filter(Boolean).join(" ");
    const cityName = address.city || address.town || address.village || address.municipality;
    const city = [address.postcode, cityName].filter(Boolean).join(" ");
    return [street, city].filter(Boolean).join(", ") || fallback;
  }

  async function request(path, params, signal) {
    const url = `${BASE}${path}?${new URLSearchParams({ format: "jsonv2", "accept-language": "de", ...params })}`;
    const response = await fetch(url, { signal, headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`Nominatim antwortet mit Fehler ${response.status}`);
    return response.json();
  }

  App.nominatim = {
    formatAddress,

    // Koordinaten -> lesbare Adresse (oder "" wenn nichts gefunden wurde).
    async reverse(lat, lng, signal) {
      const data = await request("/reverse", { lat, lon: lng, addressdetails: 1, zoom: 18 }, signal);
      if (!data || data.error) return "";
      return formatAddress(data.address, data.display_name || "");
    },
  };
})();
