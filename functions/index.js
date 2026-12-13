const fs = require("node:fs");
const path = require("node:path");
const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");

const WG_API_KEY = defineSecret("WG_API_KEY");
const ZEPHYR_API_KEY = defineSecret("ZEPHYR_API_KEY");

const SPOTS = JSON.parse(fs.readFileSync(path.join(__dirname, "spots.json"), "utf8"));
const MODELS = ["mix", "gfs", "ifs", "icon"];
const TIDE_SPOTS = [
  { city: "Christchurch", spotId: 6381 },
  { city: "Auckland", spotId: 25739 }
];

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

exports.getLiveWind = onRequest(
  { region: "australia-southeast1", secrets: [ZEPHYR_API_KEY], cors: true },
  async (req, res) => {
    try {
      const key = ZEPHYR_API_KEY.value();
      const url = `https://api.zephyrapp.nz/v1/geojson?key=${encodeURIComponent(key)}`;
      const zRes = await fetch(url, { headers: { "User-Agent": "kite-on-firebase/1.0" } });
      if (!zRes.ok) {
        res.status(502).json({ error: `Zephyr HTTP ${zRes.status}` });
        return;
      }
      const geo = await zRes.json();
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

      const spotsOut = {};
      const citiesOut = {};
      for (const spot of SPOTS) {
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
          dirDeg: Math.round(p.currentBearing)
        };
        spotsOut[spot.id] = entry;
        const city = spot.city || "Christchurch";
        if (!citiesOut[city]) citiesOut[city] = entry;
      }

      res.set("Cache-Control", "public, max-age=300, s-maxage=300");
      res.json({
        updatedAt: new Date().toISOString(),
        source: "Zephyr",
        spots: spotsOut,
        cities: citiesOut
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }
);

exports.getForecasts = onRequest(
  { region: "australia-southeast1", secrets: [WG_API_KEY], cors: true },
  async (req, res) => {
    try {
      const headers = { Authorization: `Bearer ${WG_API_KEY.value()}` };
      let isTestData = false;
      const modelsOut = {};

      async function fetchWg(url) {
        const r = await fetch(url, { headers });
        if (r.headers.get("X-Test-Data") === "1") isTestData = true;
        if (!r.ok) throw new Error(`Windguru HTTP ${r.status} for ${url}`);
        return r.json();
      }

      for (const wgModel of MODELS) {
        modelsOut[wgModel] = {};
        let chchRaw = null;
        for (const spot of SPOTS) {
          const isChch = (spot.city || "Christchurch") === "Christchurch" && !spot.wgUsePoint;
          if (isChch) {
            if (!chchRaw) {
              const url =
                wgModel === "mix"
                  ? "https://api.windguru.cz/v1/forecast/spot/6381/mix"
                  : `https://api.windguru.cz/v1/forecast/spot/6381?models=${encodeURIComponent(wgModel)}`;
              chchRaw = await fetchWg(url);
            }
            modelsOut[wgModel][spot.id] = chchRaw;
          } else {
            const wgId = spot.wgSpotId;
            const url = wgId
              ? wgModel === "mix"
                ? `https://api.windguru.cz/v1/forecast/spot/${wgId}/mix`
                : `https://api.windguru.cz/v1/forecast/spot/${wgId}?models=${encodeURIComponent(wgModel)}`
              : wgModel === "mix"
              ? `https://api.windguru.cz/v1/forecast/point/mix?lat=${spot.lat}&lon=${spot.lon}`
              : `https://api.windguru.cz/v1/forecast/point?lat=${spot.lat}&lon=${spot.lon}&models=${encodeURIComponent(wgModel)}`;
            modelsOut[wgModel][spot.id] = await fetchWg(url);
          }
        }
      }

      const tidesOut = {};
      await Promise.all(
        TIDE_SPOTS.map(async ({ city, spotId }) => {
          try {
            tidesOut[city] = await fetchWg(`https://api.windguru.cz/v1/tides/spot/${spotId}`);
          } catch {}
        })
      );

      res.set("Cache-Control", "public, max-age=1800, s-maxage=1800");
      res.json({
        updatedAt: new Date().toISOString(),
        isTestData,
        models: modelsOut,
        tides: tidesOut
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }
);
