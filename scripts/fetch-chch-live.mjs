import fs from "node:fs/promises";

const URL = "https://mpyc.nz/weather/json/weewx_data.json";

function parseNum(val) {
  if (val == null) return null;
  const m = String(val).match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

async function main() {
  const res = await fetch(URL, {
    headers: { "User-Agent": "chch_kite-bot/1.0" }
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${URL}`);
  }
  const raw = await res.json();
  const cur = raw.current || {};

  const payload = {
    updatedAt: new Date().toISOString(),
    station: raw.site || "Scott Park Weather",
    stationUrl: "https://mpyc.nz/weather/",
    datetime: cur.datetime || null,
    epoch: parseNum(cur.datetime_raw) || parseNum(cur.epoch),
    tempC: parseNum(cur.outTemp_formatted ?? cur.outTemp),
    windKn: parseNum(cur.windspeed),
    gustKn: parseNum(cur.windGust_formatted ?? cur.windGust),
    dirDeg: parseNum(cur.winddir_formatted ?? cur.winddir),
    compass: cur.windcompass || null,
    rainRateMmHr: parseNum(cur.rainRate),
    humidityPct: parseNum(cur.outHumidity)
  };

  await fs.writeFile("chch_live.json", JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log("Wrote chch_live.json:", payload);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
