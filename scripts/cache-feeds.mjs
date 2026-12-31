import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "public", "data");

const SPOTS = {
  sandbanks: { marineLat: 43.85, marineLng: -77.3, lat: 43.9, lng: -77.25, timezone: "America/Toronto", track: "lake" },
  presquile: { marineLat: 43.95, marineLng: -77.73, lat: 44.0, lng: -77.73, timezone: "America/Toronto", track: "lake" },
  nazare: { marineLat: 39.6, marineLng: -9.12, lat: 39.6, lng: -9.07, timezone: "Europe/Lisbon", track: "ocean" },
  mavericks: { marineLat: 37.49, marineLng: -122.53, lat: 37.49, lng: -122.5, timezone: "America/Los_Angeles", track: "ocean" },
  waimea: { marineLat: 21.67, marineLng: -158.12, lat: 21.64, lng: -158.07, timezone: "Pacific/Honolulu", track: "ocean" },
  jaws: { marineLat: 20.95, marineLng: -156.32, lat: 20.94, lng: -156.3, timezone: "Pacific/Honolulu", track: "ocean" },
};

async function fetchJson(url) {
  const res = await fetch(url, { headers: { "user-agent": "breakline-surf-sim/0.1" } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { "user-agent": "breakline-surf-sim/0.1" } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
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
  for (const station of ["9052058", "9052000", "9052030"]) {
    try {
      const data = await fetchJson(
        `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?date=latest&station=${station}&product=water_temperature&units=metric&time_zone=gmt&format=json`,
      );
      const v = Number(data?.data?.[0]?.v);
      if (Number.isFinite(v)) return v;
    } catch {
      /* next station */
    }
  }
  return 5.5;
}

async function hazards() {
  const out = {
    tsunami: "Tsunami feeds unavailable",
    quakes: "Earthquake feed unavailable",
    fetchedAt: null,
    tsunamiFetchedAt: null,
    quakesFetchedAt: null,
  };
  try {
    const atom = await fetchText("https://www.tsunami.gov/events/xml/PAAQAtom.xml");
    const titles = [...atom.matchAll(/<title>([^<]+)<\/title>/g)].map((m) => m[1]).slice(0, 4);
    out.tsunami = titles.length ? titles.join(" · ") : "No tsunami titles in NTWC atom feed";
    out.tsunamiFetchedAt = new Date().toISOString();
  } catch (e) {
    out.tsunami = `Tsunami feed error: ${e.message}`;
  }
  try {
    const geo = await fetchJson("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson");
    const feats = geo.features ?? [];
    const big = feats.filter((f) => (f.properties?.mag ?? 0) >= 6);
    out.quakes = `${feats.length} M4.5+ events this week; ${big.length} M6+`;
    out.quakesFetchedAt = new Date().toISOString();
  } catch (e) {
    out.quakes = `USGS feed error: ${e.message}`;
  }
  const stamps = [out.tsunamiFetchedAt, out.quakesFetchedAt].filter(Boolean).sort();
  out.fetchedAt = stamps[0] ?? new Date().toISOString();
  return out;
}

async function conditions(spotId) {
  const spot = SPOTS[spotId];
  const marineUrl =
    `https://marine-api.open-meteo.com/v1/marine?latitude=${spot.marineLat}&longitude=${spot.marineLng}` +
    `&hourly=wave_height,wave_direction,wave_period,wave_peak_period,wind_wave_height,wind_wave_direction,wind_wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,secondary_swell_wave_height,secondary_swell_wave_period,secondary_swell_wave_direction,sea_surface_temperature` +
    `&timezone=${encodeURIComponent(spot.timezone)}&past_days=3&forecast_days=7&cell_selection=sea`;
  const weatherQuery =
    `latitude=${spot.lat}&longitude=${spot.lng}` +
    `&hourly=temperature_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,precipitation,weather_code,surface_pressure` +
    `&wind_speed_unit=kmh&timezone=${encodeURIComponent(spot.timezone)}&past_days=3&forecast_days=7`;
  const notes = ["Cached snapshot for the static GitHub Pages build."];
  let marine;
  let weather;
  try {
    marine = await fetchJson(marineUrl);
  } catch (e) {
    notes.push(`Marine API failed: ${e.message}`);
    marine = { hourly: { time: [] } };
  }
  try {
    weather = await fetchJson(`https://api.open-meteo.com/v1/forecast?${weatherQuery}`);
  } catch {
    notes.push("Live forecast weather was rate-limited; using the Open-Meteo historical-forecast fallback.");
    weather = await fetchJson(`https://historical-forecast-api.open-meteo.com/v1/forecast?${weatherQuery}`);
  }
  return {
    spotId,
    fetchedAt: new Date().toISOString(),
    source: "Open-Meteo marine + weather, cached by GitHub Actions",
    timezone: spot.timezone,
    hourly: mergeHourly(marine, weather),
    lakeWaterTempC: spot.track === "lake" ? await lakeWaterTemp() : null,
    hazards: await hazards(),
    notes,
  };
}

fs.mkdirSync(outDir, { recursive: true });
const hazard = await hazards();
fs.writeFileSync(path.join(outDir, "hazards.json"), JSON.stringify(hazard, null, 2));
for (const id of Object.keys(SPOTS)) {
  try {
    const bundle = await conditions(id);
    fs.writeFileSync(path.join(outDir, `conditions-${id}.json`), JSON.stringify(bundle));
    console.log(`cached ${id} hours=${bundle.hourly.time.length}`);
  } catch (e) {
    console.error(`cache ${id} failed: ${e.message}`);
  }
}
