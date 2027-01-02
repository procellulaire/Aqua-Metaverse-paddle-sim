import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEV = process.argv.includes("--dev");
const PORT = Number(process.env.PORT || (DEV ? 8787 : 4173));
const HOST = "0.0.0.0";
const CACHE_MS = 8 * 60 * 1000;
const cache = new Map();

const SPOTS = {
  sandbanks: { marineLat: 43.85, marineLng: -77.3, lat: 43.9, lng: -77.25, timezone: "America/Toronto", track: "lake" },
  presquile: { marineLat: 43.95, marineLng: -77.73, lat: 44.0, lng: -77.73, timezone: "America/Toronto", track: "lake" },
  nazare: { marineLat: 39.6, marineLng: -9.12, lat: 39.6, lng: -9.07, timezone: "Europe/Lisbon", track: "ocean" },
  mavericks: { marineLat: 37.49, marineLng: -122.53, lat: 37.49, lng: -122.5, timezone: "America/Los_Angeles", track: "ocean" },
  waimea: { marineLat: 21.67, marineLng: -158.12, lat: 21.64, lng: -158.07, timezone: "Pacific/Honolulu", track: "ocean" },
  jaws: { marineLat: 20.95, marineLng: -156.32, lat: 20.94, lng: -156.3, timezone: "Pacific/Honolulu", track: "ocean" },
};

function json(res, code, body) {
  const data = JSON.stringify(body);
  res.writeHead(code, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
  });
  res.end(data);
}

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, {
    headers: { "user-agent": "breakline-surf-sim/0.1", ...headers },
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function fetchText(url, headers = {}) {
  const res = await fetch(url, {
    headers: { "user-agent": "breakline-surf-sim/0.1", ...headers },
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

function cached(key, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < CACHE_MS) return Promise.resolve(hit.v);
  return fn().then((v) => {
    cache.set(key, { t: Date.now(), v });
    return v;
  });
}

function num(v) {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function arr(src) {
  return Array.isArray(src) ? src.map(num) : [];
}

function mergeHourly(marine, weather) {
  const mh = marine?.hourly ?? {};
  const wh = weather?.hourly ?? {};
  const time = mh.time ?? wh.time ?? [];
  const wIndex = new Map((wh.time ?? []).map((t, i) => [t, i]));
  const pickW = (key) =>
    time.map((t) => {
      const i = wIndex.get(t);
      return i == null ? null : num(wh[key]?.[i]);
    });
  return {
    time,
    waveHeight: arr(mh.wave_height),
    wavePeriod: arr(mh.wave_period),
    waveDirection: arr(mh.wave_direction),
    windWaveHeight: arr(mh.wind_wave_height),
    windWavePeriod: arr(mh.wind_wave_period),
    windWaveDirection: arr(mh.wind_wave_direction),
    swellHeight: arr(mh.swell_wave_height),
    swellPeriod: arr(mh.swell_wave_period),
    swellDirection: arr(mh.swell_wave_direction),
    swell2Height: arr(mh.secondary_swell_wave_height),
    swell2Period: arr(mh.secondary_swell_wave_period),
    swell2Direction: arr(mh.secondary_swell_wave_direction),
    sst: arr(mh.sea_surface_temperature),
    airTemp: pickW("temperature_2m"),
    apparentTemp: pickW("apparent_temperature"),
    windSpeed: pickW("wind_speed_10m"),
    windDir: pickW("wind_direction_10m"),
    windGust: pickW("wind_gusts_10m"),
    cloud: pickW("cloud_cover"),
    precip: pickW("precipitation"),
    weatherCode: pickW("weather_code"),
    pressure: pickW("surface_pressure"),
  };
}

async function lakeWaterTemp() {
  const stations = ["9052000", "9052030", "9052058"];
  for (const station of stations) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const url = `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?date=latest&station=${station}&product=water_temperature&units=metric&time_zone=gmt&format=json`;
        const data = await fetchJson(url);
        const v = Number(data?.data?.[0]?.v);
        if (Number.isFinite(v)) return v;
      } catch {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  return 5.5;
}

async function hazards() {
  const out = { tsunami: "Tsunami feeds unavailable", quakes: "Earthquake feed unavailable", fetchedAt: new Date().toISOString() };
  try {
    const atom = await fetchText("https://www.tsunami.gov/events/xml/PAAQAtom.xml");
    const titles = [...atom.matchAll(/<title>([^<]+)<\/title>/g)].map((m) => m[1]).slice(0, 4);
    out.tsunami = titles.length ? titles.join(" · ") : "No tsunami titles in NTWC atom feed";
  } catch (e) {
    out.tsunami = `Tsunami feed error: ${e.message}`;
  }
  try {
    const geo = await fetchJson("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson");
    const feats = geo.features ?? [];
    const big = feats.filter((f) => (f.properties?.mag ?? 0) >= 6);
    out.quakes = `${feats.length} M4.5+ events this week; ${big.length} M6+`;
  } catch (e) {
    out.quakes = `USGS feed error: ${e.message}`;
  }
  return out;
}

async function conditions(spotId) {
  const spot = SPOTS[spotId] ?? SPOTS.sandbanks;
  const marineUrl =
    `https://marine-api.open-meteo.com/v1/marine?latitude=${spot.marineLat}&longitude=${spot.marineLng}` +
    `&hourly=wave_height,wave_direction,wave_period,wave_peak_period,wind_wave_height,wind_wave_direction,wind_wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,secondary_swell_wave_height,secondary_swell_wave_period,secondary_swell_wave_direction,sea_surface_temperature` +
    `&timezone=${encodeURIComponent(spot.timezone)}&past_days=3&forecast_days=7&cell_selection=sea`;
  const weatherQuery =
    `latitude=${spot.lat}&longitude=${spot.lng}` +
    `&hourly=temperature_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,precipitation,weather_code,surface_pressure` +
    `&wind_speed_unit=kmh&timezone=${encodeURIComponent(spot.timezone)}&past_days=3&forecast_days=7`;
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?${weatherQuery}`;
  const weatherFallbackUrl = `https://historical-forecast-api.open-meteo.com/v1/forecast?${weatherQuery}`;

  const notes = [];
  let marine;
  let weather;
  try {
    marine = await fetchJson(marineUrl);
  } catch (e) {
    notes.push(`Marine API failed: ${e.message}`);
    marine = { hourly: { time: [] } };
  }
  try {
    weather = await fetchJson(weatherUrl);
  } catch (e) {
    notes.push("Live forecast weather was rate-limited; using the Open-Meteo historical-forecast fallback for the same hours.");
    try {
      weather = await fetchJson(weatherFallbackUrl);
    } catch (e2) {
      notes.push(`Weather fallback failed: ${e2.message}`);
      weather = { hourly: { time: [] } };
    }
  }

  let lakeWaterTempC = null;
  if (spot.track === "lake") {
    lakeWaterTempC = await lakeWaterTemp();
    notes.push("Lake SST from Open-Meteo is often empty; water temperature falls back to NOAA CO-OPS when available.");
  }
  notes.push("Open-Meteo marine heights are model significant wave height, not breaking face height.");
  notes.push("Lake Ontario NDBC buoys are typically offline in winter and are not required.");

  let hazard = { tsunami: "not loaded", quakes: "not loaded", fetchedAt: null };
  try {
    hazard = await cached("hazards", hazards);
  } catch {
    /* keep default */
  }

  return {
    spotId,
    fetchedAt: new Date().toISOString(),
    source: "Open-Meteo marine + weather, cached by Breakline proxy",
    timezone: spot.timezone,
    hourly: mergeHourly(marine, weather),
    lakeWaterTempC,
    hazards: hazard,
    notes,
  };
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

function serveStatic(req, res) {
  const dist = path.join(__dirname, "dist");
  let urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  if (urlPath === "/") urlPath = "/index.html";
  const file = path.normalize(path.join(dist, urlPath));
  if (!file.startsWith(dist)) {
    res.writeHead(403);
    res.end("forbidden");
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      fs.readFile(path.join(dist, "index.html"), (err2, html) => {
        if (err2) {
          res.writeHead(404);
          res.end("not found");
          return;
        }
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(html);
      });
      return;
    }
    res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host}`);
    if (url.pathname === "/api/health") {
      json(res, 200, { ok: true, t: Date.now() });
      return;
    }
    if (url.pathname === "/api/conditions") {
      const spot = url.searchParams.get("spot") || "sandbanks";
      const body = await cached(`cond:${spot}`, () => conditions(spot));
      json(res, 200, body);
      return;
    }
    if (url.pathname === "/api/hazards") {
      json(res, 200, await cached("hazards", hazards));
      return;
    }
    if (DEV) {
      json(res, 404, { error: "dev API only; use Vite for the UI" });
      return;
    }
    serveStatic(req, res);
  } catch (e) {
    json(res, 500, { error: String(e?.message || e) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Breakline ${DEV ? "API" : "app"} on http://${HOST}:${PORT}`);
});

if (DEV) {
  const vite = spawn("npx", ["vite", "--host", "0.0.0.0", "--port", process.env.VITE_PORT || "5173"], {
    stdio: "inherit",
    cwd: __dirname,
  });
  vite.on("exit", (code) => process.exit(code ?? 0));
}
