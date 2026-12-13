let SPOTS = [];

const STORAGE_TIDES_KEY = "chch_kite_linz_tides_v1";
const STORAGE_RULES_KEY = "chch_kite_rules_v1";
const STORAGE_SELECTED_KEY = "chch_kite_selected_spots_v2";
const STORAGE_MODEL_KEY = "chch_kite_model_v2";
const STORAGE_UNIT_KEY = "chch_kite_unit_v1";
const STORAGE_WG_KEY = "chch_kite_wg_api_key_v1";
const DEFAULT_WG_KEY = "wg_test_R0j3Q1nmemFn5qVqKAZjZO5bdwDSVzJw";
const VALID_MODELS = new Set(["wg:mix", "wg:gfs", "wg:ifs", "wg:icon"]);

function loadInitialRulesBySpot() {
  const base = {};
  for (const s of SPOTS) base[s.id] = { ...s.defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_RULES_KEY) || "{}");
    for (const s of SPOTS) {
      if (saved[s.id]) base[s.id] = { ...s.defaults, ...saved[s.id] };
    }
  } catch {}
  return base;
}

function loadInitialSelectedSpots() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_SELECTED_KEY) || "null");
    if (Array.isArray(saved)) {
      const valid = saved.filter((id) => SPOTS.some((s) => s.id === id));
      if (valid.length > 0) return valid;
    }
  } catch {}
  return SPOTS.map((s) => s.id);
}

const savedModel = localStorage.getItem(STORAGE_MODEL_KEY);
const state = {
  selectedSpotIds: [],
  hourlySpotId: "estuary",
  model: VALID_MODELS.has(savedModel) ? savedModel : "wg:mix",
  unit: localStorage.getItem(STORAGE_UNIT_KEY) || "kn",
  rulesBySpot: {},
  forecasts: {}, // key `${spotId}:${model}`
  tideEventsByCity: {}
};

const els = {
  modelSelect: document.getElementById("modelSelect"),
  unitSelect: document.getElementById("unitSelect"),
  allSpotsCheckbox: document.getElementById("allSpotsCheckbox"),
  spotCheckboxes: document.getElementById("spotCheckboxes"),
  selectedSpotsGrid: document.getElementById("selectedSpotsGrid"),
  includeBorderlineToggle: document.getElementById("includeBorderlineToggle"),
  sessionsSummary: document.getElementById("sessionsSummary"),
  sessionsGrid: document.getElementById("sessionsGrid"),
  hourlySpotTabs: document.getElementById("hourlySpotTabs"),
  daylightOnlyToggle: document.getElementById("daylightOnlyToggle"),
  forecastBody: document.getElementById("forecastBody")
};

function getSpot(id) {
  return SPOTS.find((s) => s.id === id) || SPOTS[0];
}

function getRules(spotId) {
  return state.rulesBySpot[spotId] || getSpot(spotId).defaults;
}

function unitLabel() {
  return state.unit === "ms" ? "m/s" : state.unit === "kmh" ? "km/h" : "kn";
}

function convertWind(kn, decimals = 0) {
  if (kn == null || Number.isNaN(kn)) return "—";
  const val = state.unit === "ms" ? kn * 0.514444 : state.unit === "kmh" ? kn * 1.852 : kn;
  return decimals > 0 ? val.toFixed(decimals) : Math.round(val);
}

function saveSelectedSpots() {
  localStorage.setItem(STORAGE_SELECTED_KEY, JSON.stringify(state.selectedSpotIds));
}

function degToCardinal(deg) {
  const dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

function windCompassSvg(deg, size = 16) {
  const rot = (((deg + 180) % 360) + 360) % 360;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" style="display:inline-block;vertical-align:middle;flex-shrink:0;margin-left:4px;" aria-hidden="true">
    <g transform="rotate(${rot.toFixed(1)} 12 12)">
      <polygon points="12,2 6.5,21 12,16.5 17.5,21" fill="#e8f1fa"/>
    </g>
  </svg>`;
}

function directionMatches(deg, minDeg, maxDeg) {
  const d = ((deg % 360) + 360) % 360;
  if (minDeg <= maxDeg) return d >= minDeg && d <= maxDeg;
  return d >= minDeg || d <= maxDeg;
}

function directionMatchesMargin(deg, minDeg, maxDeg, margin) {
  return directionMatches(deg, (minDeg - margin + 360) % 360, (maxDeg + margin) % 360);
}

function windChipClass(knots) {
  if (knots >= 15) return "wind-strong";
  if (knots >= 12) return "wind-go";
  if (knots >= 10) return "wind-border";
  return "wind-light";
}

function wgWindColor(kn) {
  const stops = [
    [0, [148, 163, 184]],
    [5, [103, 232, 249]],
    [10, [74, 222, 128]],
    [15, [22, 163, 74]],
    [20, [250, 204, 21]],
    [25, [249, 115, 22]],
    [30, [239, 68, 68]],
    [35, [217, 70, 239]],
    [45, [147, 51, 234]]
  ];
  const v = Math.max(0, Math.min(45, kn || 0));
  for (let i = 0; i < stops.length - 1; i++) {
    const [k1, c1] = stops[i];
    const [k2, c2] = stops[i + 1];
    if (v <= k2) {
      const t = (v - k1) / (k2 - k1);
      const r = Math.round(c1[0] + (c2[0] - c1[0]) * t);
      const g = Math.round(c1[1] + (c2[1] - c1[1]) * t);
      const b = Math.round(c1[2] + (c2[2] - c1[2]) * t);
      return `rgb(${r}, ${g}, ${b})`;
    }
  }
  return "rgb(147, 51, 234)";
}

function formatDayHour(isoStr) {
  const [datePart, timePart] = isoStr.split("T");
  const d = new Date(`${datePart}T12:00:00`);
  const dayName = d.toLocaleDateString("en-NZ", { weekday: "short", day: "numeric", month: "short" });
  return { dayName, time: timePart.slice(0, 5) };
}

function isoToLocalMs(isoStr) {
  return Date.parse(`${isoStr}+13:00`);
}

function formatTimeHHMM(ms) {
  return new Date(ms).toLocaleTimeString("en-NZ", {
    timeZone: "Pacific/Auckland",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}

function generateApproxTides(startMs, days = 12) {
  const anchorHighMs = Date.parse("2026-12-09T17:45:00+13:00");
  const halfCycleMs = 6.21028 * 3600 * 1000;
  const endMs = startMs + days * 24 * 3600 * 1000;
  const events = [];
  let n = Math.floor((startMs - 12 * 3600 * 1000 - anchorHighMs) / halfCycleMs);
  while (true) {
    const ms = anchorHighMs + n * halfCycleMs;
    if (ms > endMs) break;
    if (ms >= startMs - 12 * 3600 * 1000) {
      events.push({ ms, type: Math.abs(n) % 2 === 0 ? "H" : "L" });
    }
    n++;
  }
  return events;
}

function loadSavedTides() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_TIDES_KEY) || "null");
    if (saved && Array.isArray(saved.events) && saved.events.length > 0) return saved.events;
  } catch {}
  return null;
}

function getCityTides(city = "Christchurch") {
  if (state.tideEventsByCity[city]?.length) return state.tideEventsByCity[city];
  if (state.tideEventsByCity.Christchurch?.length) return state.tideEventsByCity.Christchurch;
  return generateApproxTides(Date.now(), 12);
}

function fmtDuration(ms) {
  const mins = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function getTideStatusForTime(ms, rule, city = "Christchurch") {
  const events = getCityTides(city);
  const threeHrsMs = 3 * 3600 * 1000;
  const twoHrsMs = 2 * 3600 * 1000;
  let nextHigh = null;
  let nextLow = null;
  let aroundHigh = null;

  for (const ev of events) {
    if (ev.type === "H" && Math.abs(ev.ms - ms) <= twoHrsMs && !aroundHigh) aroundHigh = ev;
    if (ev.ms >= ms - 15 * 60 * 1000) {
      if (ev.type === "H" && !nextHigh) nextHigh = ev;
      if (ev.type === "L" && !nextLow) nextLow = ev;
    }
    if (nextHigh && nextLow && aroundHigh) break;
  }

  const inPreHigh = nextHigh && nextHigh.ms - ms <= threeHrsMs && nextHigh.ms - ms >= -15 * 60 * 1000;
  const inPreLow = nextLow && nextLow.ms - ms <= threeHrsMs && nextLow.ms - ms >= -15 * 60 * 1000;

  let label = "—";
  if (rule === "2h_around_high" && aroundHigh) {
    label = `High ±2h (${formatTimeHHMM(aroundHigh.ms)})`;
  } else if (inPreHigh) {
    label = `Pre-High (${formatTimeHHMM(nextHigh.ms)})`;
  } else if (inPreLow) {
    label = `Pre-Low (${formatTimeHHMM(nextLow.ms)})`;
  } else if (nextHigh && nextLow) {
    const next = nextHigh.ms < nextLow.ms ? nextHigh : nextLow;
    label = `Next ${next.type === "H" ? "High" : "Low"} ${formatTimeHHMM(next.ms)}`;
  }

  let ok = true;
  let countdown = "";
  if (rule === "3h_before_high_or_low") {
    ok = Boolean(inPreHigh || inPreLow);
    if (ok) {
      const target = inPreHigh && (!inPreLow || nextHigh.ms <= nextLow.ms) ? nextHigh : nextLow;
      countdown = `${fmtDuration(target.ms - ms)} left`;
    } else if (nextHigh || nextLow) {
      const nextEv = !nextLow || (nextHigh && nextHigh.ms < nextLow.ms) ? nextHigh : nextLow;
      countdown = `opens in ${fmtDuration(nextEv.ms - threeHrsMs - ms)}`;
    }
  } else if (rule === "3h_before_high") {
    ok = Boolean(inPreHigh);
    if (ok) countdown = `${fmtDuration(nextHigh.ms - ms)} left`;
    else if (nextHigh) countdown = `opens in ${fmtDuration(nextHigh.ms - threeHrsMs - ms)}`;
  } else if (rule === "2h_around_high") {
    ok = Boolean(aroundHigh);
    if (ok) countdown = `${fmtDuration(aroundHigh.ms + twoHrsMs - ms)} left`;
    else if (nextHigh) countdown = `opens in ${fmtDuration(nextHigh.ms - twoHrsMs - ms)}`;
  }

  const incoming = nextHigh && nextLow ? nextHigh.ms < nextLow.ms : Boolean(nextHigh);
  return { ok, label, countdown, incoming };
}

function getWgKey() {
  return localStorage.getItem(STORAGE_WG_KEY) || DEFAULT_WG_KEY;
}

function utcToNzIso(utcStr) {
  const d = new Date(utcStr);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Pacific/Auckland",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value || "00";
  const hh = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${hh}:${get("minute")}`;
}

function normalizeWindguruResponse(d) {
  const f = d?.forecasts?.[0];
  if (!f?.time?.length) return null;
  const nzTimes = f.time.map(utcToNzIso);
  const nowMs = Date.now();
  let curIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < f.time.length; i++) {
    const diff = Math.abs(Date.parse(f.time[i]) - nowMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      curIdx = i;
    }
  }
  const dates = [...new Set(nzTimes.map((t) => t.slice(0, 10)))];
  const sr = d.spot?.sunrise || "06:00";
  const ss = d.spot?.sunset || "21:00";
  return {
    hourly: {
      time: nzTimes,
      temperature_2m: f.TMP || [],
      wind_speed_10m: f.WINDSPD || [],
      wind_gusts_10m: f.GUST || f.WINDSPD || [],
      wind_direction_10m: f.WINDDIR || []
    },
    daily: {
      time: dates,
      sunrise: dates.map((dt) => `${dt}T${sr}`),
      sunset: dates.map((dt) => `${dt}T${ss}`)
    },
    current: {
      time: nzTimes[curIdx],
      temperature_2m: f.TMP?.[curIdx] ?? 0,
      wind_speed_10m: f.WINDSPD?.[curIdx] ?? null,
      wind_gusts_10m: f.GUST?.[curIdx] ?? f.WINDSPD?.[curIdx] ?? null,
      wind_direction_10m: f.WINDDIR?.[curIdx] ?? null
    }
  };
}

// --- Fetching ---
async function fetchForecasts(forceRefresh = false) {
  const spotIds = state.selectedSpotIds;
  if (spotIds.length === 0) {
    renderAll();
    return;
  }

  try {
    const isFirebaseHost = /(?:web\.app|firebaseapp\.com)$/i.test(window.location.hostname);
    const wgModel = state.model.slice(3);
    let cachedStatic = null;
    if (!localStorage.getItem(STORAGE_WG_KEY)) {
      const fcUrl = isFirebaseHost ? "/api/forecasts" : `forecasts.json?t=${Date.now()}`;
      try {
        const cRes = await fetch(fcUrl);
        if (cRes.ok) cachedStatic = await cRes.json();
      } catch {}
    }

    const staticModelData = cachedStatic?.models?.[wgModel];
    if (staticModelData && spotIds.every((id) => staticModelData[id])) {
      for (const spotId of spotIds) {
        const norm = normalizeWindguruResponse(staticModelData[spotId]);
        if (norm) state.forecasts[`${spotId}:${state.model}`] = norm;
      }
    } else {
      await Promise.all(
        spotIds.map(async (spotId) => {
          const key = `${spotId}:${state.model}`;
          if (!forceRefresh && state.forecasts[key]) return;
          const spot = getSpot(spotId);
          const wgId = spot.wgSpotId || ((spot.city || "Christchurch") === "Christchurch" && !spot.wgUsePoint ? 6381 : null);
          const url = wgId
            ? wgModel === "mix"
              ? `https://api.windguru.cz/v1/forecast/spot/${wgId}/mix`
              : `https://api.windguru.cz/v1/forecast/spot/${wgId}?models=${encodeURIComponent(wgModel)}`
            : wgModel === "mix"
            ? `https://api.windguru.cz/v1/forecast/point/mix?lat=${spot.lat}&lon=${spot.lon}`
            : `https://api.windguru.cz/v1/forecast/point?lat=${spot.lat}&lon=${spot.lon}&models=${encodeURIComponent(wgModel)}`;
          const res = await fetch(url, { headers: { Authorization: `Bearer ${getWgKey()}` } });
          if (!res.ok) throw new Error(`${spot.name}: HTTP ${res.status}`);
          const norm = normalizeWindguruResponse(await res.json());
          if (norm) state.forecasts[key] = norm;
        })
      );
    }

    const savedLinz = loadSavedTides();
    if (savedLinz) {
      state.tideEventsByCity.Christchurch = savedLinz;
      state.tideEventsByCity.Auckland = savedLinz;
    } else if (cachedStatic?.tides?.Christchurch?.extremes?.length) {
      for (const [city, tData] of Object.entries(cachedStatic.tides)) {
        if (Array.isArray(tData?.extremes) && tData.extremes.length > 0) {
          state.tideEventsByCity[city] = tData.extremes.map((e) => ({
            ms: Date.parse(e.time),
            type: e.type === "high" ? "H" : "L"
          }));
        }
      }
    } else {
      const headers = { Authorization: `Bearer ${getWgKey()}` };
      await Promise.all(
        [
          { city: "Christchurch", spotId: 6381 },
          { city: "Auckland", spotId: 25739 }
        ].map(async ({ city, spotId }) => {
          try {
            const tRes = await fetch(`https://api.windguru.cz/v1/tides/spot/${spotId}`, { headers });
            if (tRes.ok) {
              const tData = await tRes.json();
              if (Array.isArray(tData.extremes) && tData.extremes.length > 0) {
                state.tideEventsByCity[city] = tData.extremes.map((e) => ({
                  ms: Date.parse(e.time),
                  type: e.type === "high" ? "H" : "L"
                }));
              }
            }
          } catch {}
        })
      );
    }

    // Apply live wind from Zephyr (all cities) or Scott Park (mpyc.nz) fallback
    let appliedZephyr = false;
    const liveUrl = isFirebaseHost ? "/api/live" : `live_wind.json?t=${Date.now()}`;
    try {
      const zRes = await fetch(liveUrl);
      if (zRes.ok) {
        const zData = await zRes.json();
        const ageMs = zData.updatedAt ? Date.now() - Date.parse(zData.updatedAt) : Infinity;
        if (ageMs >= -5 * 60 * 1000 && ageMs <= 2 * 3600 * 1000 && zData.spots) {
          for (const spotId of spotIds) {
            const entry = zData.spots[spotId];
            const cur = state.forecasts[`${spotId}:${state.model}`]?.current;
            if (!entry || !cur) continue;
            if (entry.tempC != null) cur.temperature_2m = entry.tempC;
            if (entry.windKn != null) cur.wind_speed_10m = entry.windKn;
            if (entry.gustKn != null) cur.wind_gusts_10m = entry.gustKn;
            if (entry.dirDeg != null) cur.wind_direction_10m = entry.dirDeg;
            appliedZephyr = true;
          }
        }
      }
    } catch {}

    if (!appliedZephyr) {
      try {
        const liveRes = await fetch(`chch_live.json?t=${Date.now()}`);
        if (liveRes.ok) {
          const live = await liveRes.json();
          const ageMs = live.updatedAt ? Date.now() - Date.parse(live.updatedAt) : Infinity;
          if (ageMs >= -5 * 60 * 1000 && ageMs <= 2 * 3600 * 1000) {
            for (const spotId of spotIds) {
              const spot = getSpot(spotId);
              if ((spot.city || "Christchurch") !== "Christchurch") continue;
              const cur = state.forecasts[`${spotId}:${state.model}`]?.current;
              if (!cur) continue;
              if (live.tempC != null) cur.temperature_2m = live.tempC;
              if (live.windKn != null) cur.wind_speed_10m = live.windKn;
              if (live.gustKn != null) cur.wind_gusts_10m = live.gustKn;
              if (live.dirDeg != null) cur.wind_direction_10m = live.dirDeg;
            }
          }
        }
      } catch {}
    }
  } catch (err) {
    els.sessionsSummary.textContent = `Error fetching forecast: ${err.message}`;
  } finally {
    renderAll();
  }
}

function isDaylightBySun(data, isoTime, ms) {
  const day = isoTime.slice(0, 10);
  const dates = data?.daily?.time || [];
  const idx = dates.indexOf(day);
  if (idx >= 0 && data.daily.sunrise?.[idx] && data.daily.sunset?.[idx]) {
    const sr = isoToLocalMs(data.daily.sunrise[idx]);
    const ss = isoToLocalMs(data.daily.sunset[idx]);
    return ms >= sr && ms <= ss;
  }
  const hr = Number(isoTime.slice(11, 13));
  return hr >= 6 && hr <= 21;
}

// --- Evaluation ---
function evaluateSpotHourly(spotId) {
  const data = state.forecasts[`${spotId}:${state.model}`];
  if (!data?.hourly?.time) return [];

  const spot = getSpot(spotId);
  const city = spot.city || "Christchurch";
  const rules = getRules(spotId);
  const { time, temperature_2m, wind_direction_10m, wind_speed_10m, wind_gusts_10m } = data.hourly;
  const nowMs = Date.now();
  const rows = [];

  for (let i = 0; i < time.length; i++) {
    const t = time[i];
    const ms = isoToLocalMs(t);
    if (ms < nowMs - 3600 * 1000) continue;

    const hr = Number(t.slice(11, 13));
    const inDaylight = isDaylightBySun(data, t, ms);
    const sp = wind_speed_10m[i];
    const gu = wind_gusts_10m[i] ?? sp;
    const dr = wind_direction_10m[i];
    const tmp = temperature_2m[i] ?? 0;

    if (sp == null || dr == null) continue;

    const dirOk = directionMatches(dr, rules.dirMin, rules.dirMax);
    const dirClose = !dirOk && directionMatchesMargin(dr, rules.dirMin, rules.dirMax, 15);
    const windOk = sp >= rules.minWind;
    const windBorder = !windOk && sp >= Math.max(8, rules.minWind - 2);
    const tide = getTideStatusForTime(ms, rules.tideRule, city);

    const isGood = inDaylight && dirOk && windOk && tide.ok;
    const isBorderline = !isGood && inDaylight && tide.ok && (dirOk || dirClose) && (windOk || windBorder);

    rows.push({ t, ms, hr, inDaylight, sp, gu, dr, tmp, dirOk, windOk, tide, isGood, isBorderline });
  }
  return rows;
}

// --- City Wind & Tide Graphs ---
function buildTideSvg(city, nowMs) {
  const hasTides = city !== "Lincoln";
  if (!hasTides) return null;

  const events = getCityTides(city);
  const startMs = nowMs - 3 * 3600 * 1000;
  const endMs = nowMs + 93 * 3600 * 1000;
  const spanMs = endMs - startMs;
  const W = 1140;
  const H = 60;
  const midY = 30;
  const amp = 14;
  const xFor = (ms) => ((ms - startMs) / spanMs) * W;

  function valAt(ms) {
    for (let i = 0; i < events.length - 1; i++) {
      const a = events[i];
      const b = events[i + 1];
      if (ms >= a.ms && ms <= b.ms) {
        const u = (ms - a.ms) / (b.ms - a.ms);
        const va = a.type === "H" ? 1 : -1;
        const vb = b.type === "H" ? 1 : -1;
        return va + (vb - va) * ((1 - Math.cos(Math.PI * u)) / 2);
      }
    }
    return 0;
  }

  const pts = [];
  for (let i = 0; i <= 384; i++) {
    const ms = startMs + (spanMs * i) / 384;
    pts.push({ x: xFor(ms), y: midY - valAt(ms) * amp });
  }

  const curveD = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaD = `${curveD} L${W},${midY} L0,${midY} Z`;
  const nowX = xFor(nowMs);
  const nowY = midY - valAt(nowMs) * amp;
  const nowTide = getTideStatusForTime(nowMs, "any", city);

  let tideState = "Med";
  for (let i = 0; i < events.length - 1; i++) {
    const a = events[i];
    const b = events[i + 1];
    if (nowMs >= a.ms && nowMs <= b.ms) {
      const u = (nowMs - a.ms) / (b.ms - a.ms);
      if (a.type === "L" && b.type === "H") {
        if (u < 0.2) tideState = "Low";
        else if (u < 0.55) tideState = "Med";
        else if (u < 0.85) tideState = "Pre-high";
        else tideState = "High";
      } else {
        if (u < 0.2) tideState = "High";
        else if (u < 0.55) tideState = "Med";
        else if (u < 0.85) tideState = "Pre-low";
        else tideState = "Low";
      }
      break;
    }
  }

  const nextTwo = events.filter((ev) => ev.ms >= nowMs - 10 * 60 * 1000).slice(0, 2);
  const nextSummary = nextTwo
    .map((ev) => `<span style="color:${ev.type === "H" ? "#86efac" : "#fca5a5"}">${ev.type === "H" ? "H:" : "L:"} ${formatTimeHHMM(ev.ms)}</span>`)
    .join(" ");
  const dirColor = nowTide.incoming ? "#38bdf8" : "#f59e0b";
  const tideLine = `<span style="color:var(--muted)">Tide:</span> <span style="color:${dirColor}">${tideState} ${nowTide.incoming ? "↑" : "↓"}</span> ${nextSummary || "—"}`;

  const labelsHtml = events
    .filter((ev) => ev.ms >= startMs + 20 * 60 * 1000 && ev.ms <= endMs - 20 * 60 * 1000)
    .map((ev) => {
      const x = Math.min(W - 18, Math.max(18, xFor(ev.ms)));
      const isH = ev.type === "H";
      const y = isH ? midY - amp - 4 : midY + amp + 11;
      const color = isH ? "#86efac" : "#fca5a5";
      return `<text x="${x.toFixed(1)}" y="${y}" text-anchor="middle" fill="${color}" font-size="10" font-weight="700" font-family="-apple-system, sans-serif">${formatTimeHHMM(ev.ms)}</text>`;
    })
    .join("");

  const svgHtml = `
    <svg class="tide-svg" viewBox="0 0 ${W} ${H}" aria-label="Tide graph">
      <defs>
        <linearGradient id="tideGreen-${city}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#22c55e" stop-opacity="0.65"/>
          <stop offset="100%" stop-color="#22c55e" stop-opacity="0.06"/>
        </linearGradient>
        <linearGradient id="tideRed-${city}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ef4444" stop-opacity="0.06"/>
          <stop offset="100%" stop-color="#ef4444" stop-opacity="0.65"/>
        </linearGradient>
        <clipPath id="aboveMid-${city}"><rect x="0" y="0" width="${W}" height="${midY}"/></clipPath>
        <clipPath id="belowMid-${city}"><rect x="0" y="${midY}" width="${W}" height="${H - midY}"/></clipPath>
      </defs>
      <line x1="0" y1="${midY}" x2="${W}" y2="${midY}" stroke="rgba(148,184,218,0.2)" stroke-width="1"/>
      <path d="${areaD}" fill="url(#tideGreen-${city})" clip-path="url(#aboveMid-${city})"/>
      <path d="${areaD}" fill="url(#tideRed-${city})" clip-path="url(#belowMid-${city})"/>
      <path d="${curveD}" fill="none" stroke="#e8f1fa" stroke-width="1.6" stroke-linecap="round"/>
      <line x1="${nowX.toFixed(1)}" y1="2" x2="${nowX.toFixed(1)}" y2="${H - 2}" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="3 2"/>
      <circle cx="${nowX.toFixed(1)}" cy="${nowY.toFixed(1)}" r="3.4" fill="#38bdf8" stroke="#0d1b2a" stroke-width="1.2"/>
      ${labelsHtml}
    </svg>
  `;
  return { tideLine, svgHtml };
}

function buildWindSvg(city, data, spotId, nowMs) {
  if (!data?.hourly?.time) return "";
  const startMs = nowMs - 3 * 3600 * 1000;
  const endMs = nowMs + 93 * 3600 * 1000;
  const spanMs = endMs - startMs;
  const pts = [];

  for (let i = 0; i < data.hourly.time.length; i++) {
    const t = data.hourly.time[i];
    const ms = isoToLocalMs(t);
    if (ms >= startMs - 3600 * 1000 && ms <= endMs + 3600 * 1000) {
      const sp = data.hourly.wind_speed_10m[i];
      const gu = data.hourly.wind_gusts_10m[i] ?? sp;
      const dr = data.hourly.wind_direction_10m[i] ?? 0;
      if (sp != null) pts.push({ ms, t, hr: Number(t.slice(11, 13)), sp, gu, dr });
    }
  }
  if (pts.length < 2) return "";

  const W = 1140;
  const H = 104;
  const topPad = 15;
  const botPad = 30;
  const plotH = H - topPad - botPad;
  const maxY = Math.max(25, ...pts.map((p) => p.gu)) * 1.1;
  const xFor = (ms) => ((ms - startMs) / spanMs) * W;
  const yFor = (kn) => topPad + plotH - (kn / maxY) * plotH;

  const avgPath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${xFor(p.ms).toFixed(1)},${yFor(p.sp).toFixed(1)}`).join(" ");
  const gustPath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${xFor(p.ms).toFixed(1)},${yFor(p.gu).toFixed(1)}`).join(" ");
  const avgArea = `${avgPath} L${xFor(pts[pts.length - 1].ms).toFixed(1)},${topPad + plotH} L${xFor(pts[0].ms).toFixed(1)},${topPad + plotH} Z`;

  const gradStops = [0, 5, 10, 15, 20, 25, 30, 35, 45].filter((k) => k <= maxY + 5);
  const fillStopsHtml = gradStops
    .map((k) => `<stop offset="${Math.min(100, (k / maxY) * 100).toFixed(1)}%" stop-color="${wgWindColor(k)}" stop-opacity="0.45"/>`)
    .join("");
  const strokeStopsHtml = gradStops
    .map((k) => `<stop offset="${Math.min(100, (k / maxY) * 100).toFixed(1)}%" stop-color="${wgWindColor(k)}"/>`)
    .join("");

  const nowX = xFor(nowMs);
  const nowLine =
    nowX >= 0 && nowX <= W
      ? `<line x1="${nowX.toFixed(1)}" y1="2" x2="${nowX.toFixed(1)}" y2="${topPad + plotH}" stroke="#38bdf8" stroke-width="1.4" stroke-dasharray="3 2"/>`
      : "";

  const ticksHtml = pts
    .filter((_, idx) => idx % 3 === 0)
    .map((p) => {
      const x = xFor(p.ms);
      if (x < 14 || x > W - 14) return "";
      const rot = (p.dr + 180) % 360;
      const isMidnight = p.hr < 3;
      const lbl = isMidnight
        ? new Date(`${p.t.slice(0, 10)}T12:00:00`).toLocaleDateString("en-NZ", { weekday: "short" })
        : `${String(p.hr).padStart(2, "0")}h`;
      const lblColor = isMidnight ? "#7dd3fc" : "#8ea7bf";
      return `
        <text x="${x.toFixed(1)}" y="${yFor(p.sp) - 5}" text-anchor="middle" fill="${wgWindColor(p.sp)}" font-size="10.5" font-weight="750" font-family="-apple-system, sans-serif">${convertWind(p.sp)}</text>
        <g transform="translate(${x.toFixed(1)}, ${H - 18}) rotate(${rot})">
          <path d="M0 5V-5M-3 -2L0 -5L3 -2" fill="none" stroke="#93acc4" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <text x="${x.toFixed(1)}" y="${H - 3}" text-anchor="middle" fill="${lblColor}" font-size="10" font-weight="650" font-family="-apple-system, sans-serif">${lbl}</text>
      `;
    })
    .join("");

  return `
    <svg class="wind-svg" viewBox="0 0 ${W} ${H}" aria-label="Wind timeline">
      <defs>
        <linearGradient id="windFill-${city}-${spotId}" gradientUnits="userSpaceOnUse" x1="0" y1="${topPad + plotH}" x2="0" y2="${topPad}">${fillStopsHtml}</linearGradient>
        <linearGradient id="windStroke-${city}-${spotId}" gradientUnits="userSpaceOnUse" x1="0" y1="${topPad + plotH}" x2="0" y2="${topPad}">${strokeStopsHtml}</linearGradient>
      </defs>
      <line x1="0" y1="${topPad + plotH}" x2="${W}" y2="${topPad + plotH}" stroke="rgba(148,184,218,0.18)" stroke-width="1"/>
      <path d="${avgArea}" fill="url(#windFill-${city}-${spotId})"/>
      <path d="${gustPath}" fill="none" stroke="url(#windStroke-${city}-${spotId})" stroke-width="1.35" stroke-dasharray="3 2" opacity="0.8"/>
      <path d="${avgPath}" fill="none" stroke="url(#windStroke-${city}-${spotId})" stroke-width="2.2" stroke-linecap="round"/>
      ${nowLine}
      ${ticksHtml}
    </svg>
  `;
}

function buildCityGraphHtml(city, spot, nowMs) {
  const data = state.forecasts[`${spot.id}:${state.model}`];
  const cur = data?.current;
  const tempText = cur?.temperature_2m != null ? `${cur.temperature_2m.toFixed(1)}°C` : "—";
  const sr = data?.daily?.sunrise?.[0]?.slice(11, 16) || "";
  const ss = data?.daily?.sunset?.[0]?.slice(11, 16) || "";
  const sunText = sr && ss ? `${sr}–${ss}` : "";
  const tideObj = buildTideSvg(city, nowMs);
  const windSvg = buildWindSvg(city, data, spot.id, nowMs);

  let windLine = "—";
  if (cur?.wind_speed_10m != null) {
    const avgKn = cur.wind_speed_10m;
    const gustKn = cur.wind_gusts_10m ?? avgKn;
    const rot = (cur.wind_direction_10m + 180) % 360;
    windLine = `<span class="wind-nums"><strong style="color:${wgWindColor(avgKn)}">${convertWind(avgKn)}</strong><span style="color:var(--muted)">-</span><strong style="color:${wgWindColor(gustKn)}">${convertWind(gustKn)}</strong><span>${unitLabel()}</span></span>${windCompassSvg(cur.wind_direction_10m, 16)}`;
  }

  return `
    <article class="card city-graph-card">
      <div class="city-graph-head">
        <div class="city-graph-title">
          <span>${city}</span>
          <span class="muted small">${tempText}</span>
        </div>
        <span class="muted small">${sunText}</span>
      </div>
      <div class="city-graph-meta">
        <span>${tideObj ? tideObj.tideLine : `<span class="muted">Freshwater lake</span>`}</span>
        <span>${windLine}</span>
      </div>
      ${windSvg}
      ${tideObj?.svgHtml || ""}
    </article>
  `;
}

// --- Rendering ---
function renderSpotCheckboxes() {
  els.allSpotsCheckbox.checked = state.selectedSpotIds.length === SPOTS.length;
  els.spotCheckboxes.innerHTML = SPOTS.map((spot) => {
    const checked = state.selectedSpotIds.includes(spot.id) ? "checked" : "";
    return `
      <label class="spot-check">
        <input type="checkbox" data-spot-id="${spot.id}" ${checked} />
        <span>${spot.name}</span>
      </label>
    `;
  }).join("");

  els.spotCheckboxes.querySelectorAll("input[type='checkbox']").forEach((cb) => {
    cb.addEventListener("change", () => {
      const id = cb.dataset.spotId;
      if (cb.checked && !state.selectedSpotIds.includes(id)) {
        state.selectedSpotIds.push(id);
      } else if (!cb.checked) {
        state.selectedSpotIds = state.selectedSpotIds.filter((x) => x !== id);
      }
      if (state.selectedSpotIds.length > 0 && !state.selectedSpotIds.includes(state.hourlySpotId)) {
        state.hourlySpotId = state.selectedSpotIds[0];
      }
      saveSelectedSpots();
      renderSpotCheckboxes();
      fetchForecasts();
    });
  });
}

function getSpotNextWindows(spotId, limit = 4) {
  const evaluated = evaluateSpotHourly(spotId);
  const windows = [];
  let current = null;

  for (const row of evaluated) {
    if (row.isGood || row.isBorderline) {
      const sameDay = current && current.items[0].t.slice(0, 10) === row.t.slice(0, 10);
      const contiguous = current && row.hr === current.endHr + 1;
      if (sameDay && contiguous) {
        current.items.push(row);
        current.endHr = row.hr;
        if (row.isGood) current.hasFullOn = true;
      } else {
        if (current) windows.push(current);
        current = {
          startHr: row.hr,
          endHr: row.hr,
          hasFullOn: row.isGood,
          items: [row]
        };
      }
    } else if (current) {
      windows.push(current);
      current = null;
    }
  }
  if (current) windows.push(current);
  return windows.slice(0, limit);
}

function renderSelectedSpotCards() {
  if (state.selectedSpotIds.length === 0) {
    els.selectedSpotsGrid.innerHTML = `
      <div class="card empty-state">Select at least one spot above to view conditions and suitable windows.</div>
    `;
    return;
  }

  const cityOrder = [];
  const byCity = {};
  for (const spotId of state.selectedSpotIds) {
    const spot = getSpot(spotId);
    const city = spot.city || "Christchurch";
    if (!byCity[city]) {
      byCity[city] = [];
      cityOrder.push(city);
    }
    byCity[city].push(spot);
  }

  els.selectedSpotsGrid.innerHTML = cityOrder
    .map((city) => {
      const cardsHtml = byCity[city]
        .map((spot) => {
          const rules = getRules(spot.id);
          const data = state.forecasts[`${spot.id}:${state.model}`];
          const cur = data?.current;

          let statusHtml = `<span class="pill">Loading…</span>`;
          let windHtml = `<p class="muted small">Fetching forecast…</p>`;

          if (cur && cur.wind_speed_10m != null && cur.wind_direction_10m != null) {
            const ms = isoToLocalMs(cur.time);
            const isDay = isDaylightBySun(data, cur.time, ms);
            const dirOk = directionMatches(cur.wind_direction_10m, rules.dirMin, rules.dirMax);
            const speedOk = cur.wind_speed_10m >= rules.minWind;
            const tide = getTideStatusForTime(ms, rules.tideRule, city);
            const allGo = isDay && dirOk && speedOk && tide.ok;
            const isAmber =
              !allGo &&
              isDay &&
              tide.ok &&
              cur.wind_speed_10m >= Math.max(8, rules.minWind - 2) &&
              directionMatchesMargin(cur.wind_direction_10m, rules.dirMin, rules.dirMax, 15);
            const arrowRot = (cur.wind_direction_10m + 180) % 360;

            statusHtml = `<span class="pill ${allGo ? "good" : isAmber ? "amber" : "bad"}">${
              allGo ? "GO NOW" : isAmber ? "Close" : "Skip"
            }</span>`;

            const avgKn = cur.wind_speed_10m;
            const gustKn = cur.wind_gusts_10m ?? avgKn;
            const uLbl = unitLabel();
            windHtml = `
              <div class="current-main">
                <div class="current-speed" style="font-size:1.5rem">
                  <span class="wind-nums">
                    <strong style="color:${wgWindColor(avgKn)}">${convertWind(avgKn)}</strong>
                    <span class="fc-gust-sm" style="color:${wgWindColor(gustKn)}">${convertWind(gustKn)}</span>
                  </span>
                  <span style="font-size:0.85rem;font-weight:500;">${uLbl}</span>
                </div>
                <div class="dir-cell small">
                  ${windCompassSvg(cur.wind_direction_10m, 16)}
                  <strong>${degToCardinal(cur.wind_direction_10m)}</strong> (${Math.round(cur.wind_direction_10m)}°)
                </div>
              </div>
              <div class="muted small">Tide: <strong>${tide.label}</strong>${tide.countdown ? ` · ${tide.countdown}` : ""}</div>
            `;
          }

          const tideLabel =
            rules.tideRule === "any"
              ? "Any tide"
              : rules.tideRule === "2h_around_high"
              ? "±2h High"
              : rules.tideRule === "3h_before_high"
              ? "3h pre-High"
              : "3h pre-High/Low";

          const next4 = getSpotNextWindows(spot.id, 4);
          const next4Html =
            next4.length === 0
              ? `<p class="muted small" style="margin:0;">No matching windows in the next 10 days.</p>`
              : `
                <div class="spot-windows-grid">
                  ${next4
                    .map((w) => {
                      const first = w.items[0];
                      const { dayName } = formatDayHour(first.t);
                      const startStr = `${String(w.startHr).padStart(2, "0")}:00`;
                      const endStr = `${String(w.endHr + 1).padStart(2, "0")}:00`;
                      const avgWind = w.items.reduce((acc, x) => acc + x.sp, 0) / w.items.length;
                      const maxGust = Math.max(...w.items.map((x) => x.gu));
                      const midDir = w.items[Math.floor(w.items.length / 2)].dr;
                      const wRot = (midDir + 180) % 360;
                      return `
                        <div class="session-card ${w.hasFullOn ? "good" : "borderline"}">
                          <div class="session-top">
                            <span class="session-day">${dayName} · ${startStr}–${endStr}</span>
                            <span class="pill ${w.hasFullOn ? "good" : "warn"}">${w.hasFullOn ? "GO" : "Close"}</span>
                          </div>
                          <div class="session-meta">
                            <span class="wind-nums">
                              <strong style="color:${wgWindColor(avgWind)}">${convertWind(avgWind)}</strong><span style="color:var(--muted)">-</span><strong style="color:${wgWindColor(maxGust)}">${convertWind(maxGust)}</strong><span>${unitLabel()}</span>
                            </span>${windCompassSvg(midDir, 15)}
                            · ${first.tide.label}
                          </div>
                        </div>
                      `;
                    })
                    .join("")}
                </div>
              `;

          return `
            <div class="spot-row-pair">
              <article class="card spot-overview-card">
                <div class="card-header" style="margin-bottom:0">
                  <h2>${spot.name}</h2>
                  ${statusHtml}
                </div>
                ${windHtml}
                <div class="spot-overview-rules">
                  Rule: ${convertWind(rules.minWind)}+ ${unitLabel()} · ${rules.dirMin}°–${rules.dirMax}° · Sunrise–Sunset · ${tideLabel}
                </div>
              </article>
              <article class="card spot-windows-card">
                <div class="spot-win-title">Next 4 Windows</div>
                ${next4Html}
              </article>
            </div>
          `;
        })
        .join("");

      const cityGraphHtml = buildCityGraphHtml(city, byCity[city][0], Date.now());
      return `
        <div>
          <h3 class="city-spots-heading">${city}</h3>
          ${cityGraphHtml}
          <div class="selected-spots-grid">${cardsHtml}</div>
        </div>
      `;
    })
    .join("");
}

function renderSessions() {
  if (state.selectedSpotIds.length === 0) {
    els.sessionsSummary.textContent = "No spots selected.";
    els.sessionsGrid.innerHTML = `<div class="empty-state">Select one or more spots above.</div>`;
    return;
  }

  const showBorderline = els.includeBorderlineToggle.checked;
  const allWindows = [];

  for (const spotId of state.selectedSpotIds) {
    const spot = getSpot(spotId);
    const evaluated = evaluateSpotHourly(spotId);
    let current = null;

    for (const row of evaluated) {
      const matches = row.isGood || (showBorderline && row.isBorderline);
      if (matches) {
        const sameDay = current && current.items[0].t.slice(0, 10) === row.t.slice(0, 10);
        const contiguous = current && row.hr === current.endHr + 1;
        if (sameDay && contiguous) {
          current.items.push(row);
          current.endHr = row.hr;
          if (row.isGood) current.hasFullOn = true;
        } else {
          if (current) allWindows.push(current);
          current = {
            spotId,
            spotName: spot.name,
            city: spot.city || "Christchurch",
            startMs: row.ms,
            startHr: row.hr,
            endHr: row.hr,
            hasFullOn: row.isGood,
            items: [row]
          };
        }
      } else if (current) {
        allWindows.push(current);
        current = null;
      }
    }
    if (current) allWindows.push(current);
  }

  allWindows.sort((a, b) => a.startMs - b.startMs);

  const idealCount = allWindows.filter((w) => w.hasFullOn).length;
  els.sessionsSummary.textContent =
    allWindows.length === 0
      ? "No matching windows found for the selected spots in the forecast."
      : `${idealCount} ideal window${idealCount === 1 ? "" : "s"} found across ${state.selectedSpotIds.length} selected spot${state.selectedSpotIds.length === 1 ? "" : "s"}.`;

  if (allWindows.length === 0) {
    els.sessionsGrid.innerHTML = `<div class="empty-state">No suitable windows found for the selected spots.</div>`;
    return;
  }

  els.sessionsGrid.innerHTML = allWindows
    .map((w) => {
      const first = w.items[0];
      const { dayName } = formatDayHour(first.t);
      const startStr = `${String(w.startHr).padStart(2, "0")}:00`;
      const endStr = `${String(w.endHr + 1).padStart(2, "0")}:00`;
      const avgWind = w.items.reduce((acc, x) => acc + x.sp, 0) / w.items.length;
      const maxGust = Math.max(...w.items.map((x) => x.gu));
      const midDir = w.items[Math.floor(w.items.length / 2)].dr;

      return `
        <div class="session-card ${w.hasFullOn ? "good" : "borderline"}">
          <div class="session-top">
            <span class="session-day">${w.spotName} · ${dayName}</span>
            <span class="pill ${w.hasFullOn ? "good" : "warn"}">${w.hasFullOn ? "GO" : "Close"}</span>
          </div>
          <div class="session-time">${startStr} – ${endStr}</div>
          <div class="session-meta">
            Avg <strong style="color:${wgWindColor(avgWind)}">${convertWind(avgWind, 1)} ${unitLabel()}</strong> · Gusts <strong style="color:${wgWindColor(maxGust)}">${convertWind(maxGust, 1)} ${unitLabel()}</strong> · ${degToCardinal(midDir)} (${Math.round(midDir)}°)<br />
            Tide: ${first.tide.label}
          </div>
        </div>
      `;
    })
    .join("");
}

function renderHourlySection() {
  if (state.selectedSpotIds.length === 0) {
    els.hourlySpotTabs.innerHTML = "";
    els.forecastBody.innerHTML = `<tr><td colspan="7" class="muted">Select a spot above to view hourly data.</td></tr>`;
    return;
  }

  if (!state.selectedSpotIds.includes(state.hourlySpotId)) {
    state.hourlySpotId = state.selectedSpotIds[0];
  }

  els.hourlySpotTabs.innerHTML = state.selectedSpotIds
    .map((id) => {
      const active = id === state.hourlySpotId ? "active" : "";
      return `<button type="button" class="hourly-tab ${active}" data-spot-id="${id}">${getSpot(id).name}</button>`;
    })
    .join("");

  els.hourlySpotTabs.querySelectorAll(".hourly-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.hourlySpotId = btn.dataset.spotId;
      renderHourlySection();
    });
  });

  const evaluated = evaluateSpotHourly(state.hourlySpotId);
  const daylightOnly = els.daylightOnlyToggle.checked;
  const rows = daylightOnly ? evaluated.filter((e) => e.inDaylight) : evaluated;

  if (rows.length === 0) {
    els.forecastBody.innerHTML = `<tr><td colspan="7" class="muted">Loading forecast rows…</td></tr>`;
    return;
  }

  els.forecastBody.innerHTML = rows
    .map((e) => {
      const { dayName, time } = formatDayHour(e.t);
      const arrowRot = (e.dr + 180) % 360;
      const rowClass = e.isGood ? "row-good" : e.isBorderline ? "row-borderline" : "";
      const dirChipClass = e.dirOk ? "chip-good" : "chip-muted";
      const tideChipClass = e.tide.ok ? "chip-good" : "chip-muted";
      const matchBadge = e.isGood
        ? `<span class="pill good">GO</span>`
        : e.isBorderline
        ? `<span class="pill warn">Close</span>`
        : `<span class="muted">—</span>`;

      return `
        <tr class="${rowClass}">
          <td><strong>${dayName}</strong> ${time}</td>
          <td><span class="wind-chip ${windChipClass(e.sp)}">${convertWind(e.sp, 1)} ${unitLabel()}</span></td>
          <td>${convertWind(e.gu, 1)} ${unitLabel()}</td>
          <td>
            <span class="status-chip ${dirChipClass}">
              ${windCompassSvg(e.dr, 15)}
              ${degToCardinal(e.dr)} (${Math.round(e.dr)}°)
            </span>
          </td>
          <td>${e.tmp.toFixed(1)}°C</td>
          <td><span class="status-chip ${tideChipClass}">${e.tide.label}</span></td>
          <td>${matchBadge}</td>
        </tr>
      `;
    })
    .join("");
}

function renderAll() {
  renderSelectedSpotCards();
  renderSessions();
  renderHourlySection();
}

// --- Init ---
async function init() {
  try {
    const res = await fetch("spots.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    SPOTS = await res.json();
  } catch (err) {
    els.sessionsSummary.textContent = `Failed to load spots.json: ${err.message}`;
    return;
  }

  state.rulesBySpot = loadInitialRulesBySpot();
  state.selectedSpotIds = loadInitialSelectedSpots();
  state.hourlySpotId = state.selectedSpotIds[0] || SPOTS[0]?.id || "";

  els.modelSelect.value = state.model;
  els.unitSelect.value = state.unit;
  renderSpotCheckboxes();

  els.allSpotsCheckbox.addEventListener("change", () => {
    state.selectedSpotIds = els.allSpotsCheckbox.checked ? SPOTS.map((s) => s.id) : [];
    if (state.selectedSpotIds.length > 0 && !state.selectedSpotIds.includes(state.hourlySpotId)) {
      state.hourlySpotId = state.selectedSpotIds[0];
    }
    saveSelectedSpots();
    renderSpotCheckboxes();
    fetchForecasts();
  });

  els.modelSelect.addEventListener("change", () => {
    state.model = els.modelSelect.value;
    localStorage.setItem(STORAGE_MODEL_KEY, state.model);
    fetchForecasts();
  });

  els.unitSelect.addEventListener("change", () => {
    state.unit = els.unitSelect.value;
    localStorage.setItem(STORAGE_UNIT_KEY, state.unit);
    renderAll();
  });

  els.includeBorderlineToggle.addEventListener("change", renderSessions);
  els.daylightOnlyToggle.addEventListener("change", renderHourlySection);

  await fetchForecasts();
}

init();
