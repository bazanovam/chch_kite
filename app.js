let SPOTS = [];

const DIR_PRESETS = {
  eastish: [60, 120],
  northish: [315, 45],
  nw: [285, 345],
  swish: [195, 260],
  westish: [240, 300],
  ne_e: [30, 100],
  any: [0, 360]
};

const STORAGE_TIDES_KEY = "chch_kite_linz_tides_v1";
const STORAGE_RULES_KEY = "chch_kite_rules_v1";
const STORAGE_SELECTED_KEY = "chch_kite_selected_spots_v1";
const STORAGE_WG_HIDDEN_KEY = "chch_kite_wg_hidden_v1";
const STORAGE_WG_KEY = "chch_kite_wg_api_key_v1";
const DEFAULT_WG_KEY = "wg_test_R0j3Q1nmemFn5qVqKAZjZO5bdwDSVzJw";

function loadInitialRulesBySpot() {
  const base = {};
  for (const s of SPOTS) base[s.id] = { ...s.defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_RULES_KEY) || "{}");
    for (const s of SPOTS) {
      if (saved[s.id]) base[s.id] = { ...s.defaults, ...saved[s.id] };
    }
  } catch {
    // Ignore invalid storage
  }
  return base;
}

function loadInitialSelectedSpots() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_SELECTED_KEY) || "null");
    if (Array.isArray(saved)) {
      const valid = saved.filter((id) => SPOTS.some((s) => s.id === id));
      if (valid.length > 0) return valid;
    }
  } catch {
    // Ignore invalid storage
  }
  return ["estuary"];
}

const state = {
  activeView: "windows",
  selectedSpotIds: [],
  hourlySpotId: "estuary",
  settingsSpotId: "estuary",
  model: "wg:mix",
  rulesBySpot: {},
  forecasts: {}, // key `${spotId}:${model}` -> Open-Meteo JSON
  tideEvents: null,
  tideSourceLabel: ""
};

const els = {
  navWindowsBtn: document.getElementById("navWindowsBtn"),
  navSettingsBtn: document.getElementById("navSettingsBtn"),
  windowsView: document.getElementById("windowsView"),
  settingsView: document.getElementById("settingsView"),
  modelSelect: document.getElementById("modelSelect"),
  refreshBtn: document.getElementById("refreshBtn"),
  allSpotsCheckbox: document.getElementById("allSpotsCheckbox"),
  spotCheckboxes: document.getElementById("spotCheckboxes"),
  selectedSpotsGrid: document.getElementById("selectedSpotsGrid"),
  includeBorderlineToggle: document.getElementById("includeBorderlineToggle"),
  sessionsSummary: document.getElementById("sessionsSummary"),
  sessionsGrid: document.getElementById("sessionsGrid"),
  hourlySpotTabs: document.getElementById("hourlySpotTabs"),
  daylightOnlyToggle: document.getElementById("daylightOnlyToggle"),
  forecastBody: document.getElementById("forecastBody"),
  settingsSpotSelect: document.getElementById("settingsSpotSelect"),
  resetRulesBtn: document.getElementById("resetRulesBtn"),
  minWindInput: document.getElementById("minWindInput"),
  dirPresetSelect: document.getElementById("dirPresetSelect"),
  dirMinInput: document.getElementById("dirMinInput"),
  dirMaxInput: document.getElementById("dirMaxInput"),
  hourStartInput: document.getElementById("hourStartInput"),
  hourEndInput: document.getElementById("hourEndInput"),
  tideRuleSelect: document.getElementById("tideRuleSelect"),
  tideSourceInfo: document.getElementById("tideSourceInfo"),
  linzCsvInput: document.getElementById("linzCsvInput"),
  clearTideBtn: document.getElementById("clearTideBtn"),
  wgApiKeyInput: document.getElementById("wgApiKeyInput"),
  saveWgKeyBtn: document.getElementById("saveWgKeyBtn"),
  toggleWindguruBtn: document.getElementById("toggleWindguruBtn"),
  windguruBody: document.getElementById("windguruBody"),
  windguruHeader: document.getElementById("windguruHeader"),
  wgMount: document.getElementById("wgMount")
};

function getSpot(id) {
  return SPOTS.find((s) => s.id === id) || SPOTS[0];
}

function getRules(spotId) {
  return state.rulesBySpot[spotId] || getSpot(spotId).defaults;
}

function saveRules() {
  localStorage.setItem(STORAGE_RULES_KEY, JSON.stringify(state.rulesBySpot));
}

function saveSelectedSpots() {
  localStorage.setItem(STORAGE_SELECTED_KEY, JSON.stringify(state.selectedSpotIds));
}

function degToCardinal(deg) {
  const dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  return dirs[Math.round(deg / 22.5) % 16];
}

function directionMatches(deg, minDeg, maxDeg) {
  if (minDeg === 0 && maxDeg === 360) return true;
  if (minDeg <= maxDeg) return deg >= minDeg && deg <= maxDeg;
  return deg >= minDeg || deg <= maxDeg;
}

function windChipClass(knots) {
  if (knots < 12) return "w-light";
  if (knots < 18) return "w-mod";
  if (knots < 25) return "w-strong";
  return "w-nuclear";
}

function formatDayHour(isoStr) {
  const [datePart, timePart] = isoStr.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayName = dt.toLocaleDateString("en-NZ", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  return { dayName, time: timePart.slice(0, 5), datePart };
}

function isoToLocalMs(isoStr) {
  return Date.parse(isoStr + ":00+13:00");
}

function formatTimeHHMM(ms) {
  return new Date(ms).toLocaleTimeString("en-NZ", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Pacific/Auckland"
  });
}

// --- Tide Logic ---
function generateApproxTides(startMs, days = 12) {
  const anchorHighMs = Date.parse("2026-12-09T17:45:00+13:00");
  const halfCycleMs = 6.21028 * 3600 * 1000;
  const endMs = startMs + days * 24 * 3600 * 1000;
  const events = [];

  let idx = Math.floor((startMs - anchorHighMs) / halfCycleMs) - 2;
  while (true) {
    const ms = anchorHighMs + idx * halfCycleMs;
    if (ms > endMs + halfCycleMs) break;
    if (ms >= startMs - halfCycleMs) {
      events.push({ ms, type: Math.abs(idx) % 2 === 0 ? "H" : "L" });
    }
    idx++;
  }
  return events;
}

function parseLinzCsv(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const rawEvents = [];

  for (const line of lines) {
    if (/^(day|date|month|year|station)/i.test(line)) continue;
    const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    if (cols.length < 3) continue;

    let year, month, day, startIdx;
    if (/^\d{1,2}$/.test(cols[0]) && /^\d{1,2}$/.test(cols[1]) && /^\d{4}$/.test(cols[2])) {
      day = Number(cols[0]);
      month = Number(cols[1]);
      year = Number(cols[2]);
      startIdx = 3;
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(cols[0])) {
      const parts = cols[0].split("-").map(Number);
      year = parts[0];
      month = parts[1];
      day = parts[2];
      startIdx = 1;
    } else {
      continue;
    }

    const mm = String(month).padStart(2, "0");
    const dd = String(day).padStart(2, "0");

    for (let i = startIdx; i + 1 < cols.length; i += 2) {
      const timeStr = cols[i];
      const heightStr = cols[i + 1];
      if (!/^\d{1,2}:\d{2}$/.test(timeStr)) continue;
      const hhmm = timeStr.padStart(5, "0");
      const height = parseFloat(heightStr);
      const ms = Date.parse(`${year}-${mm}-${dd}T${hhmm}:00+13:00`);
      if (!Number.isNaN(ms) && !Number.isNaN(height)) {
        rawEvents.push({ ms, height });
      }
    }
  }

  rawEvents.sort((a, b) => a.ms - b.ms);
  return rawEvents.map((ev, i) => {
    const prev = rawEvents[i - 1];
    const next = rawEvents[i + 1];
    let type = "H";
    if (prev && next) {
      type = ev.height >= prev.height && ev.height >= next.height ? "H" : "L";
    } else if (prev) {
      type = ev.height >= prev.height ? "H" : "L";
    } else if (next) {
      type = ev.height >= next.height ? "H" : "L";
    }
    return { ms: ev.ms, type, height: ev.height };
  });
}

function loadSavedTides() {
  try {
    const raw = localStorage.getItem(STORAGE_TIDES_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.events) && parsed.events.length > 0) {
      state.tideEvents = parsed.events;
      state.tideSourceLabel = `LINZ CSV loaded (${parsed.events.length} tide events)`;
      els.clearTideBtn.hidden = false;
      return true;
    }
  } catch {
    // Ignore invalid storage
  }
  return false;
}

function fmtDuration(ms) {
  const mins = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function getTideStatusForTime(ms, rule) {
  const events = state.tideEvents || [];
  const threeHrsMs = 3 * 3600 * 1000;
  const twoHrsMs = 2 * 3600 * 1000;
  let nextHigh = null;
  let nextLow = null;
  let aroundHigh = null;

  for (const ev of events) {
    if (ev.type === "H" && Math.abs(ev.ms - ms) <= twoHrsMs && !aroundHigh) {
      aroundHigh = ev;
    }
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

  return { ok, label, countdown };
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

  els.refreshBtn.disabled = true;
  els.refreshBtn.textContent = "Loading…";

  const isWg = state.model.startsWith("wg:");
  const modelParam = state.model !== "best_match" ? `&models=${encodeURIComponent(state.model)}` : "";

  try {
    await Promise.all(
      spotIds.map(async (spotId) => {
        const key = `${spotId}:${state.model}`;
        if (!forceRefresh && state.forecasts[key]) return;
        const spot = getSpot(spotId);
        if (isWg) {
          const wgModel = state.model.slice(3);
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
        } else {
          const url =
            `https://api.open-meteo.com/v1/forecast?latitude=${spot.lat}&longitude=${spot.lon}` +
            `&hourly=temperature_2m,wind_direction_10m,wind_speed_10m,wind_gusts_10m` +
            `&daily=sunrise,sunset` +
            `&current=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
            `&wind_speed_unit=kn&timezone=Pacific%2FAuckland&forecast_days=10${modelParam}`;
          const res = await fetch(url);
          if (!res.ok) throw new Error(`${spot.name}: HTTP ${res.status}`);
          state.forecasts[key] = await res.json();
        }
      })
    );

    if (!loadSavedTides()) {
      let loadedWgTides = false;
      try {
        const tRes = await fetch("https://api.windguru.cz/v1/tides/spot/6381", {
          headers: { Authorization: `Bearer ${getWgKey()}` }
        });
        if (tRes.ok) {
          const tData = await tRes.json();
          if (Array.isArray(tData.extremes) && tData.extremes.length > 0) {
            state.tideEvents = tData.extremes.map((e) => ({
              ms: Date.parse(e.time),
              type: e.type === "high" ? "H" : "L"
            }));
            state.tideSourceLabel = `Windguru Spot 6381 tides (${state.tideEvents.length} events)`;
            loadedWgTides = true;
          }
        }
      } catch {
        // Fallback to estimated tides
      }
      if (!loadedWgTides) {
        const firstForecast = state.forecasts[`${spotIds[0]}:${state.model}`];
        const startMs = firstForecast?.hourly?.time?.[0]
          ? isoToLocalMs(firstForecast.hourly.time[0])
          : Date.now();
        state.tideEvents = generateApproxTides(startMs, 12);
        state.tideSourceLabel = "Estimated Lyttelton/Estuary tide cycle (load official LINZ CSV in Settings for exact times)";
      }
      els.clearTideBtn.hidden = true;
    }
  } catch (err) {
    els.sessionsSummary.textContent = `Error fetching forecast: ${err.message}`;
  } finally {
    els.refreshBtn.disabled = false;
    els.refreshBtn.textContent = "↻ Refresh";
    renderAll();
  }
}

function isDaylightBySun(data, isoTime, ms) {
  const srList = data?.daily?.sunrise;
  const ssList = data?.daily?.sunset;
  if (!srList?.length || !ssList?.length) {
    const hr = Number(isoTime.slice(11, 13));
    return hr >= 6 && hr <= 21;
  }
  const datePart = isoTime.slice(0, 10);
  const idx = data.daily.time?.indexOf(datePart) ?? -1;
  if (idx < 0) {
    const hr = Number(isoTime.slice(11, 13));
    return hr >= 6 && hr <= 21;
  }
  return ms >= isoToLocalMs(srList[idx]) && ms <= isoToLocalMs(ssList[idx]);
}

function evaluateSpotHourly(spotId) {
  const data = state.forecasts[`${spotId}:${state.model}`];
  if (!data?.hourly) return [];
  const r = getRules(spotId);
  const h = data.hourly;

  return h.time
    .map((t, i) => {
      const sp = h.wind_speed_10m[i];
      const dr = h.wind_direction_10m[i];
      if (sp == null || dr == null) return null;
      const gu = h.wind_gusts_10m[i] ?? sp;
      const tmp = h.temperature_2m[i] ?? 0;
      const hr = Number(t.slice(11, 13));
      const ms = isoToLocalMs(t);
      const inDaylight = isDaylightBySun(data, t, ms);
      const dirOk = directionMatches(dr, r.dirMin, r.dirMax);
      const tide = getTideStatusForTime(ms, r.tideRule);
      const speedOk = sp >= r.minWind;
      const borderlineSpeed = sp >= Math.max(8, r.minWind - 2) && sp < r.minWind;

      const isGood = inDaylight && dirOk && tide.ok && speedOk;
      const isBorderline = !isGood && inDaylight && dirOk && tide.ok && borderlineSpeed;

      return { spotId, t, hr, ms, sp, gu, dr, tmp, inDaylight, dirOk, tide, isGood, isBorderline };
    })
    .filter(Boolean);
}

// --- Rendering ---
function renderSpotCheckboxes() {
  els.allSpotsCheckbox.checked = state.selectedSpotIds.length === SPOTS.length;
  els.spotCheckboxes.innerHTML = SPOTS.map((s) => {
    const checked = state.selectedSpotIds.includes(s.id) ? "checked" : "";
    return `
      <label class="spot-check">
        <input type="checkbox" value="${s.id}" ${checked} />
        <span>${s.name}</span>
      </label>
    `;
  }).join("");

  els.spotCheckboxes.querySelectorAll("input[type='checkbox']").forEach((cb) => {
    cb.addEventListener("change", () => {
      const id = cb.value;
      if (cb.checked) {
        if (!state.selectedSpotIds.includes(id)) state.selectedSpotIds.push(id);
      } else {
        state.selectedSpotIds = state.selectedSpotIds.filter((x) => x !== id);
      }
      if (!state.selectedSpotIds.includes(state.hourlySpotId) && state.selectedSpotIds.length > 0) {
        state.hourlySpotId = state.selectedSpotIds[0];
      }
      saveSelectedSpots();
      renderSpotCheckboxes();
      fetchForecasts();
    });
  });
}

function renderSelectedSpotCards() {
  if (state.selectedSpotIds.length === 0) {
    els.selectedSpotsGrid.innerHTML = `
      <div class="card empty-state">Select at least one spot above to view conditions and suitable windows.</div>
    `;
    return;
  }

  els.selectedSpotsGrid.innerHTML = state.selectedSpotIds
    .map((spotId) => {
      const spot = getSpot(spotId);
      const rules = getRules(spotId);
      const cur = state.forecasts[`${spotId}:${state.model}`]?.current;

      let statusHtml = `<span class="pill">Loading…</span>`;
      let windHtml = `<p class="muted small">Fetching current model wind…</p>`;

      if (cur && cur.wind_speed_10m != null && cur.wind_direction_10m != null) {
        const ms = isoToLocalMs(cur.time);
        const dirOk = directionMatches(cur.wind_direction_10m, rules.dirMin, rules.dirMax);
        const speedOk = cur.wind_speed_10m >= rules.minWind;
        const tide = getTideStatusForTime(ms, rules.tideRule);
        const allGo = dirOk && speedOk && tide.ok;
        const arrowRot = (cur.wind_direction_10m + 180) % 360;

        statusHtml = `<span class="pill ${allGo ? "good" : dirOk && speedOk ? "warn" : "bad"}">${
          allGo ? "GO NOW" : dirOk && speedOk ? "Wind OK · Tide" : "Skip"
        }</span>`;

        windHtml = `
          <div class="current-main">
            <div class="current-speed" style="font-size:1.5rem">${cur.wind_speed_10m.toFixed(1)} <span style="font-size:0.85rem;font-weight:500;">kn</span></div>
            <div class="muted small">G <strong>${(cur.wind_gusts_10m ?? cur.wind_speed_10m).toFixed(1)} kn</strong></div>
            <div class="dir-cell small">
              <span class="arrow" style="transform: rotate(${arrowRot}deg)">↑</span>
              <strong>${degToCardinal(cur.wind_direction_10m)}</strong> (${cur.wind_direction_10m}°)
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

      return `
        <article class="card spot-overview-card">
          <div class="card-header" style="margin-bottom:0">
            <h2>${spot.name}</h2>
            ${statusHtml}
          </div>
          ${windHtml}
          <div class="spot-overview-rules">
            Rule: ${rules.minWind}+ kn · ${rules.dirMin}°–${rules.dirMax}° · Sunrise–Sunset · ${tideLabel}
          </div>
        </article>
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
  const nowMs = Date.now();
  const allSessions = [];

  for (const spotId of state.selectedSpotIds) {
    const evaluated = evaluateSpotHourly(spotId);
    const matching = evaluated.filter(
      (e) => e.ms >= nowMs - 3600 * 1000 && (e.isGood || (showBorderline && e.isBorderline))
    );

    const spotSessions = [];
    for (const item of matching) {
      const tier = item.isGood ? "good" : "borderline";
      const datePart = item.t.slice(0, 10);
      const prev = spotSessions[spotSessions.length - 1];
      if (prev && prev.tier === tier && prev.datePart === datePart && item.hr - prev.endHr <= 1) {
        prev.endHr = item.hr;
        prev.items.push(item);
      } else {
        spotSessions.push({
          spotId,
          tier,
          datePart,
          startHr: item.hr,
          endHr: item.hr,
          startMs: item.ms,
          items: [item]
        });
      }
    }
    allSessions.push(...spotSessions);
  }

  allSessions.sort((a, b) => a.startMs - b.startMs);

  if (allSessions.length === 0) {
    els.sessionsSummary.textContent = "No matching windows in the next 10 days for selected spots.";
    els.sessionsGrid.innerHTML = `
      <div class="empty-state">
        No windows match your selected spots right now. Try toggling <strong>Show borderline (-2 kn)</strong> or adjusting rules in <strong>Settings</strong>.
      </div>
    `;
    return;
  }

  const goodCount = allSessions.filter((s) => s.tier === "good").length;
  els.sessionsSummary.textContent = `${goodCount} ideal window${goodCount === 1 ? "" : "s"} across ${state.selectedSpotIds.length} selected spot${state.selectedSpotIds.length === 1 ? "" : "s"}.`;

  els.sessionsGrid.innerHTML = allSessions
    .map((s) => {
      const spot = getSpot(s.spotId);
      const { dayName } = formatDayHour(s.items[0].t);
      const startStr = `${String(s.startHr).padStart(2, "0")}:00`;
      const endStr = `${String(s.endHr + 1).padStart(2, "0")}:00`;
      const avgWind = (s.items.reduce((a, b) => a + b.sp, 0) / s.items.length).toFixed(1);
      const maxGust = Math.max(...s.items.map((i) => i.gu)).toFixed(1);
      const midDir = s.items[Math.floor(s.items.length / 2)].dr;
      const tideNote = s.items[0].tide.label;

      return `
        <div class="session-card ${s.tier === "borderline" ? "borderline" : ""}">
          <div class="session-top">
            <span class="spot-badge">${spot.name}</span>
            <span class="pill ${s.tier === "good" ? "good" : "warn"}">${s.tier === "good" ? "GO" : "Borderline"}</span>
          </div>
          <div class="session-date">${dayName} · <span class="session-time">${startStr} – ${endStr}</span></div>
          <div class="session-meta">
            Avg <strong>${avgWind} kn</strong> · Gusts <strong>${maxGust} kn</strong> · ${degToCardinal(midDir)} (${midDir}°)
          </div>
          <div class="session-meta">Tide: ${tideNote}</div>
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
          <td><span class="wind-chip ${windChipClass(e.sp)}">${e.sp.toFixed(1)} kn</span></td>
          <td>${e.gu.toFixed(1)} kn</td>
          <td>
            <span class="status-chip ${dirChipClass}">
              <span class="arrow" style="transform: rotate(${arrowRot}deg)">↑</span>
              ${degToCardinal(e.dr)} (${e.dr}°)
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

function syncSettingsInputs() {
  const r = getRules(state.settingsSpotId);
  els.settingsSpotSelect.value = state.settingsSpotId;
  els.minWindInput.value = r.minWind;
  els.dirPresetSelect.value = r.dirPreset;
  els.dirMinInput.value = r.dirMin;
  els.dirMaxInput.value = r.dirMax;
  els.tideRuleSelect.value = r.tideRule;
}

function renderAll() {
  els.tideSourceInfo.textContent = state.tideSourceLabel;
  renderSelectedSpotCards();
  renderSessions();
  renderHourlySection();
}

function switchView(view) {
  state.activeView = view;
  const isWindows = view === "windows";
  els.windowsView.hidden = !isWindows;
  els.settingsView.hidden = isWindows;
  els.navWindowsBtn.classList.toggle("active", isWindows);
  els.navSettingsBtn.classList.toggle("active", !isWindows);
}

let wgLoaded = false;

function loadWindguruWidget() {
  if (wgLoaded) return;
  wgLoaded = true;
  const uid = "wg_fwdg_6381_100";
  const placeholder = document.createElement("script");
  placeholder.id = uid;
  els.wgMount.appendChild(placeholder);

  const args = [
    "s=6381",
    "m=100",
    "mw=84",
    `uid=${uid}`,
    "wj=knots",
    "tj=c",
    "waj=m",
    "fhours=240",
    "vt=forecasts",
    "lng=en",
    "p=WINDSPD,GUST,SMER,HTSGW,PERPW,DIRPW,TMP,CDC,APCP1s"
  ];
  const loader = document.createElement("script");
  loader.src = "https://www.windguru.cz/js/widget.php?" + args.join("&");
  els.wgMount.appendChild(loader);
}

function setWindguruHidden(hidden) {
  els.windguruBody.hidden = hidden;
  els.toggleWindguruBtn.textContent = hidden ? "Show" : "Hide";
  els.windguruHeader.style.marginBottom = hidden ? "0" : "12px";
  localStorage.setItem(STORAGE_WG_HIDDEN_KEY, hidden ? "1" : "0");
  if (!hidden) loadWindguruWidget();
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
  state.settingsSpotId = SPOTS[0]?.id || "";

  const wgHidden = localStorage.getItem(STORAGE_WG_HIDDEN_KEY) === "1";
  setWindguruHidden(wgHidden);
  els.toggleWindguruBtn.addEventListener("click", () => {
    setWindguruHidden(!els.windguruBody.hidden);
  });

  els.modelSelect.value = state.model;
  els.wgApiKeyInput.value = getWgKey();
  els.saveWgKeyBtn.addEventListener("click", () => {
    const val = els.wgApiKeyInput.value.trim();
    if (val) localStorage.setItem(STORAGE_WG_KEY, val);
    else localStorage.removeItem(STORAGE_WG_KEY);
    if (state.model.startsWith("wg:")) fetchForecasts(true);
  });
  els.settingsSpotSelect.innerHTML = SPOTS.map((s) => `<option value="${s.id}">${s.name}</option>`).join("");
  syncSettingsInputs();
  renderSpotCheckboxes();

  els.navWindowsBtn.addEventListener("click", () => switchView("windows"));
  els.navSettingsBtn.addEventListener("click", () => switchView("settings"));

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
    fetchForecasts();
  });

  els.refreshBtn.addEventListener("click", () => fetchForecasts(true));
  els.includeBorderlineToggle.addEventListener("change", renderSessions);
  els.daylightOnlyToggle.addEventListener("change", renderHourlySection);

  // Settings events
  els.settingsSpotSelect.addEventListener("change", () => {
    state.settingsSpotId = els.settingsSpotSelect.value;
    syncSettingsInputs();
  });

  els.resetRulesBtn.addEventListener("click", () => {
    state.rulesBySpot[state.settingsSpotId] = { ...getSpot(state.settingsSpotId).defaults };
    saveRules();
    syncSettingsInputs();
    renderAll();
  });

  els.dirPresetSelect.addEventListener("change", () => {
    const r = state.rulesBySpot[state.settingsSpotId];
    const preset = els.dirPresetSelect.value;
    r.dirPreset = preset;
    if (DIR_PRESETS[preset]) {
      r.dirMin = DIR_PRESETS[preset][0];
      r.dirMax = DIR_PRESETS[preset][1];
      els.dirMinInput.value = r.dirMin;
      els.dirMaxInput.value = r.dirMax;
    }
    saveRules();
    renderAll();
  });

  const onRuleEdit = () => {
    const r = state.rulesBySpot[state.settingsSpotId];
    r.minWind = Number(els.minWindInput.value) || 12;
    r.dirMin = Number(els.dirMinInput.value) || 0;
    r.dirMax = Number(els.dirMaxInput.value) || 360;
    r.tideRule = els.tideRuleSelect.value;
    saveRules();
    renderAll();
  };

  [els.minWindInput, els.tideRuleSelect].forEach((el) =>
    el.addEventListener("change", onRuleEdit)
  );
  [els.dirMinInput, els.dirMaxInput].forEach((el) =>
    el.addEventListener("change", () => {
      state.rulesBySpot[state.settingsSpotId].dirPreset = "custom";
      els.dirPresetSelect.value = "custom";
      onRuleEdit();
    })
  );

  els.linzCsvInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const events = parseLinzCsv(text);
    if (events.length === 0) {
      alert("Could not parse any tide rows from that CSV. Make sure it is a LINZ tide predictions CSV.");
      return;
    }
    localStorage.setItem(STORAGE_TIDES_KEY, JSON.stringify({ events }));
    state.tideEvents = events;
    state.tideSourceLabel = `LINZ CSV loaded (${events.length} tide events from ${file.name})`;
    els.clearTideBtn.hidden = false;
    renderAll();
  });

  els.clearTideBtn.addEventListener("click", () => {
    localStorage.removeItem(STORAGE_TIDES_KEY);
    const firstForecast = Object.values(state.forecasts)[0];
    const startMs = firstForecast?.hourly?.time?.[0]
      ? isoToLocalMs(firstForecast.hourly.time[0])
      : Date.now();
    state.tideEvents = generateApproxTides(startMs, 12);
    state.tideSourceLabel = "Estimated Lyttelton/Estuary tide cycle (load official LINZ CSV in Settings for exact times)";
    els.clearTideBtn.hidden = true;
    renderAll();
  });

  fetchForecasts();
}

init();
