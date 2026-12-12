import fs from "node:fs/promises";
import path from "node:path";

const WG_API_KEY = process.env.WG_API_KEY;
if (!WG_API_KEY) {
  console.error("Missing WG_API_KEY environment variable.");
  process.exit(1);
}

const MODELS = ["mix", "gfs", "ifs", "icon"];
const TIDE_SPOTS = [
  { city: "Christchurch", spotId: 6381 },
  { city: "Auckland", spotId: 25739 }
];

const headers = { Authorization: `Bearer ${WG_API_KEY}` };

async function fetchJson(url) {
  const res = await fetch(url, { headers });
  const isTest = res.headers.get("X-Test-Data") === "1";
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return { data: await res.json(), isTest };
}

async function main() {
  const spotsPath = path.resolve("spots.json");
  const spots = JSON.parse(await fs.readFile(spotsPath, "utf8"));

  let isTestData = false;
  const modelsOut = {};

  for (const wgModel of MODELS) {
    modelsOut[wgModel] = {};
    let chchRaw = null;

    for (const spot of spots) {
      const isChch = (spot.city || "Christchurch") === "Christchurch" && !spot.wgUsePoint;
      if (isChch) {
        if (!chchRaw) {
          const url =
            wgModel === "mix"
              ? "https://api.windguru.cz/v1/forecast/spot/6381/mix"
              : `https://api.windguru.cz/v1/forecast/spot/6381?models=${encodeURIComponent(wgModel)}`;
          const { data, isTest } = await fetchJson(url);
          if (isTest) isTestData = true;
          chchRaw = data;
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
        const { data, isTest } = await fetchJson(url);
        if (isTest) isTestData = true;
        modelsOut[wgModel][spot.id] = data;
      }
    }
  }

  const tidesOut = {};
  for (const { city, spotId } of TIDE_SPOTS) {
    try {
      const { data } = await fetchJson(`https://api.windguru.cz/v1/tides/spot/${spotId}`);
      tidesOut[city] = data;
    } catch (err) {
      console.warn(`Warning: failed to fetch tides for ${city} (${spotId}):`, err.message);
    }
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    isTestData,
    models: modelsOut,
    tides: tidesOut
  };

  await fs.writeFile("forecasts.json", JSON.stringify(payload), "utf8");
  console.log(`Wrote forecasts.json (isTestData=${isTestData}, models=${MODELS.join(",")})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
