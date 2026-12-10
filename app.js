const SPOTS = [
  {
    id: "estuary",
    name: "Christchurch Estuary",
    lat: -43.55,
    lon: 172.73,
    notes:
      "Ferrymead, Humphries Dr. Heart of Chch kite/wing/windsurf; waist-deep (deeper channel on Sumner side). Wind often a few kn stronger than beach. Water 2h before to 3h after Estuary High Tide (or Lyttelton High + 4–6h).",
    defaults: {
      minWind: 12,
      dirPreset: "eastish",
      dirMin: 60,
      dirMax: 120,
      hourStart: 10,
      hourEnd: 21,
      tideRule: "3h_before_high_or_low"
    },
    links: [
      { label: "Groundswell Guide ↗", url: "https://groundswell.co.nz/blogs/locations/christchurch-estuary" },
      { label: "Windguru 6381 ↗", url: "https://www.windguru.cz/6381" },
      { label: "Zephyr Live ↗", url: "https://www.zephyrapp.nz/" },
      { label: "WindWatch ↗", url: "https://windwatch.co.nz/christchurch" }
    ]
  },
  {
    id: "new_brighton",
    name: "New Brighton Pier",
    lat: -43.506,
    lon: 172.735,
    notes:
      "South Shore to North Beach. Good for intermediate kiters in tidal flats and more experienced when swell is up. E–SE works well; if wind swings North, head to North Brighton.",
    defaults: {
      minWind: 14,
      dirPreset: "northish",
      dirMin: 315,
      dirMax: 45,
      hourStart: 10,
      hourEnd: 21,
      tideRule: "any"
    },
    links: [
      { label: "Groundswell Guide ↗", url: "https://groundswell.co.nz/blogs/locations/new-brighton-beaches" },
      { label: "Windguru 6381 ↗", url: "https://www.windguru.cz/6381" },
      { label: "Zephyr Live ↗", url: "https://www.zephyrapp.nz/" },
      { label: "WindWatch ↗", url: "https://windwatch.co.nz/christchurch" }
    ]
  },
  {
    id: "sumner",
    name: "Sumner Beach",
    lat: -43.57,
    lon: 172.76,
    notes:
      "Very busy beach — be considerate. Works in N, NE–SE (onshore + incoming tide, 15+ kn), or NW (cross-offshore, experienced only, wave riding). Strong tidal current near Estuary mouth; South Shore (Rocking Horse Rd) is an alternative.",
    defaults: {
      minWind: 12,
      dirPreset: "nw",
      dirMin: 285,
      dirMax: 345,
      hourStart: 10,
      hourEnd: 21,
      tideRule: "any"
    },
    links: [
      { label: "Groundswell Guide ↗", url: "https://groundswell.co.nz/blogs/locations/sumner" },
      { label: "Windguru 6381 ↗", url: "https://www.windguru.cz/6381" },
      { label: "Zephyr Live ↗", url: "https://www.zephyrapp.nz/" }
    ]
  },
  {
    id: "ellesmere",
    name: "Lake Ellesmere",
    lat: -43.78,
    lon: 172.45,
    notes:
      "Lakeside Domain / Timber Yard Point (via Leeston). Shallow flatwater lake with no tide — accelerates wind (E, NE, S, or SW). Muddy bottom (bring booties), no rescue service (kite with a buddy).",
    defaults: {
      minWind: 12,
      dirPreset: "swish",
      dirMin: 195,
      dirMax: 260,
      hourStart: 10,
      hourEnd: 21,
      tideRule: "any"
    },
    links: [
      { label: "Groundswell Guide ↗", url: "https://groundswell.co.nz/blogs/locations/lake-ellesmere-te-waihora" },
      { label: "Zephyr Live ↗", url: "https://www.zephyrapp.nz/" },
      { label: "WindWatch ↗", url: "https://windwatch.co.nz/christchurch" }
    ]
  },
  {
    id: "lyttelton",
    name: "Lyttelton Harbour",
    lat: -43.61,
    lon: 172.72,
    notes:
      "Naval Point & Charteris Bay. Great bump & jump with outgoing tide; wind is normally 4–5 kn stronger than the Estuary. Intermediates (waterstarting) to advanced. Launch from windsurf ramp next to Public Boat Ramp.",
    defaults: {
      minWind: 12,
      dirPreset: "ne_e",
      dirMin: 30,
      dirMax: 100,
      hourStart: 10,
      hourEnd: 21,
      tideRule: "any"
    },
    links: [
      { label: "Groundswell Guide ↗", url: "https://groundswell.co.nz/blogs/locations/lyttelton-harbour" },
      { label: "Zephyr Live ↗", url: "https://www.zephyrapp.nz/" },
      { label: "WindWatch ↗", url: "https://windwatch.co.nz/christchurch" }
    ]
  }
];

const DIR_PRESETS = {
  eastish: [60, 120],
  northish: [315, 45],
  nw: [285, 345],
  swish: [195, 260],
  ne_e: [30, 100],
  any: [0, 360]
};

const STORAGE_TIDES_KEY = "chch_kite_linz_tides_v1";
const STORAGE_RULES_KEY = "chch_kite_rules_v1";
const STORAGE_SELECTED_KEY = "chch_kite_selected_spots_v1";
const STORAGE_WG_HIDDEN_KEY = "chch_kite_wg_hidden_v1";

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
  selectedSpotIds: loadInitialSelectedSpots(),
  hourlySpotId: "estuary",
  settingsSpotId: "estuary",
  model: "gfs_seamless",
  rulesBySpot: loadInitialRulesBySpot(),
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

function getTideStatusForTime(ms, rule) {
  const events = state.tideEvents || [];
  const threeHrsMs = 3 * 3600 * 1000;
  let nextHigh = null;
  let nextLow = null;

  for (const ev of events) {
    if (ev.ms >= ms - 15 * 60 * 1000) {
      if (ev.type === "H" && !nextHigh) nextHigh = ev;
      if (ev.type === "L" && !nextLow) nextLow = ev;
      if (nextHigh && nextLow) break;
    }
  }

  const inPreHigh = nextHigh && nextHigh.ms - ms <= threeHrsMs && nextHigh.ms - ms >= -15 * 60 * 1000;
  const inPreLow = nextLow && nextLow.ms - ms <= threeHrsMs && nextLow.ms - ms >= -15 * 60 * 1000;

  let label = "—";
  if (inPreHigh) {
    label = `Pre-High (${formatTimeHHMM(nextHigh.ms)})`;
  } else if (inPreLow) {
    label = `Pre-Low (${formatTimeHHMM(nextLow.ms)})`;
  } else if (nextHigh && nextLow) {
    const next = nextHigh.ms < nextLow.ms ? nextHigh : nextLow;
    label = `Next ${next.type === "H" ? "High" : "Low"} ${formatTimeHHMM(next.ms)}`;
  }

  let ok = true;
  if (rule === "3h_before_high_or_low") ok = Boolean(inPreHigh || inPreLow);
  if (rule === "3h_before_high") ok = Boolean(inPreHigh);

  return { ok, label };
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

  const modelParam = state.model !== "best_match" ? `&models=${encodeURIComponent(state.model)}` : "";

  try {
    await Promise.all(
      spotIds.map(async (spotId) => {
        const key = `${spotId}:${state.model}`;
        if (!forceRefresh && state.forecasts[key]) return;
        const spot = getSpot(spotId);
        const url =
          `https://api.open-meteo.com/v1/forecast?latitude=${spot.lat}&longitude=${spot.lon}` +
          `&hourly=temperature_2m,wind_direction_10m,wind_speed_10m,wind_gusts_10m` +
          `&current=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
          `&wind_speed_unit=kn&timezone=Pacific%2FAuckland&forecast_days=10${modelParam}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${spot.name}: HTTP ${res.status}`);
        state.forecasts[key] = await res.json();
      })
    );

    if (!loadSavedTides()) {
      const firstForecast = state.forecasts[`${spotIds[0]}:${state.model}`];
      const startMs = firstForecast?.hourly?.time?.[0]
        ? isoToLocalMs(firstForecast.hourly.time[0])
        : Date.now();
      state.tideEvents = generateApproxTides(startMs, 12);
      state.tideSourceLabel = "Estimated Lyttelton/Estuary tide cycle (load official LINZ CSV in Settings for exact times)";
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
      const inDaylight = hr >= r.hourStart && hr <= r.hourEnd;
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
          <div class="muted small">Tide: <strong>${tide.label}</strong></div>
        `;
      }

      const tideLabel =
        rules.tideRule === "any"
          ? "Any tide"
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
            Rule: ${rules.minWind}+ kn · ${rules.dirMin}°–${rules.dirMax}° · ${String(rules.hourStart).padStart(2, "0")}:00–${String(rules.hourEnd).padStart(2, "0")}:00 · ${tideLabel}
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
  els.hourStartInput.value = r.hourStart;
  els.hourEndInput.value = r.hourEnd;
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
function init() {
  const wgHidden = localStorage.getItem(STORAGE_WG_HIDDEN_KEY) === "1";
  setWindguruHidden(wgHidden);
  els.toggleWindguruBtn.addEventListener("click", () => {
    setWindguruHidden(!els.windguruBody.hidden);
  });

  els.modelSelect.value = state.model;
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
    r.hourStart = Number(els.hourStartInput.value) || 0;
    r.hourEnd = Number(els.hourEndInput.value) || 23;
    r.tideRule = els.tideRuleSelect.value;
    saveRules();
    renderAll();
  };

  [els.minWindInput, els.hourStartInput, els.hourEndInput, els.tideRuleSelect].forEach((el) =>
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
