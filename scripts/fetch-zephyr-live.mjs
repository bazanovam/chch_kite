import fs from "node:fs/promises";

const ZEPHYR_API_KEY = process.env.ZEPHYR_API_KEY;
if (!ZEPHYR_API_KEY) {
  console.log("ZEPHYR_API_KEY not set, skipping Zephyr fetch.");
  process.exit(0);
}

const URL = `https://api.zephyrapp.nz/v1/geojson?key=${encodeURIComponent(ZEPHYR_API_KEY)}`;

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function kmhToKn(kmh) {
  return kmh == null ? null : Math.round((kmh / 1.852) * 10) / 10;
}

async function main() {
  const spots = JSON.parse(await fs.readFile("spots.json", "utf8"));
  const res = await fetch(URL, { headers: { "User-Agent": "kite-on-bot/1.0" } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching Zephyr GeoJSON`);
  }
  const geo = await res.json();
  const nowSec = Math.floor(Date.now() / 1000);
  const maxAgeSec = 2 * 3600;

  const activeStations = (geo.features || []).filter((f) => {
    const p = f?.properties;
    const c = f?.geometry?.coordinates;
    if (!p || !Array.isArray(c) || c.length < 2) return false;
    if (p.currentAverage == null || p.currentBearing == null) return false;
    if (!p.lastUpdateUnix || nowSec - p.lastUpdateUnix > maxAgeSec) return false;
    return true;
  });

  console.log(`Loaded ${(geo.features || []).length} Zephyr stations (${activeStations.length} active within 2h).`);

  const spotsOut = {};
  const citiesOut = {};

  for (const spot of spots) {
    let best = null;
    let bestDist = Infinity;
    for (const f of activeStations) {
      const [lon, lat] = f.geometry.coordinates;
      const dist = haversineKm(spot.lat, spot.lon, lat, lon);
      if (dist < bestDist) {
        bestDist = dist;
        best = f;
      }
    }
    if (!best) continue;
    const p = best.properties;
    const entry = {
      station: p.name || "Zephyr",
      stationId: p.id,
      link: p.link || "https://www.zephyrapp.nz/",
      distanceKm: Math.round(bestDist * 10) / 10,
      epoch: p.lastUpdateUnix,
      tempC: p.currentTemperature != null ? Math.round(p.currentTemperature * 10) / 10 : null,
      windKn: kmhToKn(p.currentAverage),
      gustKn: kmhToKn(p.currentGust ?? p.currentAverage),
      dirDeg: Math.round(p.currentBearing),
      rawAvgKmh: p.currentAverage,
      rawGustKmh: p.currentGust ?? p.currentAverage
    };
    spotsOut[spot.id] = entry;
    const city = spot.city || "Christchurch";
    if (!citiesOut[city]) citiesOut[city] = entry;
    console.log(`  ${spot.id} (${city}) -> ${entry.station} (${entry.distanceKm} km): ${entry.windKn}-${entry.gustKn} kn (raw ${entry.rawAvgKmh}-${entry.rawGustKmh}) @ ${entry.dirDeg}°, ${entry.tempC}°C`);
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    source: "Zephyr",
    spots: spotsOut,
    cities: citiesOut
  };

  await fs.writeFile("live_wind.json", JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log("Wrote live_wind.json");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
