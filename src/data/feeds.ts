import { assetUrl } from "../assetUrl";
import type { Spot } from "../spots";

export type HourlyConditions = {
  time: string[];
  waveHeight: Array<number | null>;
  wavePeriod: Array<number | null>;
  waveDirection: Array<number | null>;
  windWaveHeight: Array<number | null>;
  windWavePeriod: Array<number | null>;
  windWaveDirection: Array<number | null>;
  swellHeight: Array<number | null>;
  swellPeriod: Array<number | null>;
  swellDirection: Array<number | null>;
  swell2Height: Array<number | null>;
  swell2Period: Array<number | null>;
  swell2Direction: Array<number | null>;
  sst: Array<number | null>;
  airTemp: Array<number | null>;
  apparentTemp: Array<number | null>;
  windSpeed: Array<number | null>;
  windDir: Array<number | null>;
  windGust: Array<number | null>;
  cloud: Array<number | null>;
  precip: Array<number | null>;
  weatherCode: Array<number | null>;
  pressure: Array<number | null>;
};

export type ConditionsBundle = {
  spotId: string;
  fetchedAt: string;
  source: string;
  timezone: string;
  hourly: HourlyConditions;
  lakeWaterTempC: number | null;
  hazards: HazardSummary;
  notes: string[];
};

export type HazardSummary = {
  tsunami: string;
  quakes: string;
  fetchedAt: string | null;
  tsunamiFetchedAt?: string | null;
  quakesFetchedAt?: string | null;
};

export type HourSample = {
  index: number;
  time: string;
  hs: number;
  tp: number;
  fromDeg: number;
  windWaveHs: number | null;
  windWaveTp: number | null;
  windWaveFrom: number | null;
  swellHs: number | null;
  swellTp: number | null;
  swellFrom: number | null;
  swell2Hs: number | null;
  swell2Tp: number | null;
  swell2From: number | null;
  sst: number | null;
  airTemp: number | null;
  apparentTemp: number | null;
  windKmh: number | null;
  windFrom: number | null;
  gustKmh: number | null;
  cloud: number | null;
  precip: number | null;
  weatherCode: number | null;
  pressure: number | null;
  kind: "past" | "now" | "forecast";
};

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function arr(src: unknown): Array<number | null> {
  if (!Array.isArray(src)) return [];
  return src.map((v) => num(v));
}

async function fetchJson(url: string): Promise<any> {
  const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function lakeWaterTemp(): Promise<number> {
  const stations = ["9052058", "9052000", "9052030"];
  for (const station of stations) {
    try {
      const data = await fetchJson(
        `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?date=latest&station=${station}&product=water_temperature&units=metric&time_zone=gmt&format=json`,
      );
      const v = Number(data?.data?.[0]?.v);
      if (Number.isFinite(v)) return v;
    } catch {
      /* try the next Lake Ontario station */
    }
  }
  return 5.5;
}

async function loadCachedHazards(): Promise<HazardSummary | null> {
  try {
    const cached = await fetchJson(assetUrl("data/hazards.json"));
    if (cached?.tsunami || cached?.quakes) return cached as HazardSummary;
  } catch {
    /* no cached hazard file */
  }
  return null;
}

function sourceFetchedAt(
  cached: HazardSummary | null,
  key: "tsunamiFetchedAt" | "quakesFetchedAt",
): string | null {
  if (!cached) return null;
  return cached[key] ?? cached.fetchedAt ?? null;
}

function oldestStamp(stamps: Array<string | null | undefined>): string | null {
  const present = stamps.filter((stamp): stamp is string => Boolean(stamp)).sort();
  return present[0] ?? null;
}

export function mergeHazardSources(
  cached: HazardSummary | null,
  liveQuakes: string | null,
  liveQuakesAt: string | null,
  quakeError?: string,
): HazardSummary {
  const tsunamiFetchedAt = sourceFetchedAt(cached, "tsunamiFetchedAt");
  const quakesFetchedAt = liveQuakes && liveQuakesAt ? liveQuakesAt : sourceFetchedAt(cached, "quakesFetchedAt");
  return {
    tsunami: cached?.tsunami ?? "Tsunami feed unavailable in this browser; using the last cached summary when present.",
    quakes: liveQuakes ?? (cached ? cached.quakes : quakeError ? `USGS feed error: ${quakeError}` : "Earthquake feed unavailable"),
    tsunamiFetchedAt,
    quakesFetchedAt,
    fetchedAt: oldestStamp([tsunamiFetchedAt, quakesFetchedAt]),
  };
}

async function loadHazards(): Promise<HazardSummary> {
  const cached = await loadCachedHazards();
  try {
    const geo = await fetchJson("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson");
    const feats = geo.features ?? [];
    const big = feats.filter((f: { properties?: { mag?: number } }) => (f.properties?.mag ?? 0) >= 6);
    return mergeHazardSources(
      cached,
      `${feats.length} M4.5+ events this week; ${big.length} M6+`,
      new Date().toISOString(),
    );
  } catch (e) {
    return mergeHazardSources(cached, null, null, String(e));
  }
}

async function fetchDirectConditions(spot: Spot): Promise<ConditionsBundle> {
  const marineUrl =
    `https://marine-api.open-meteo.com/v1/marine?latitude=${spot.marineLat}&longitude=${spot.marineLng}` +
    `&hourly=wave_height,wave_direction,wave_period,wave_peak_period,wind_wave_height,wind_wave_direction,wind_wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,secondary_swell_wave_height,secondary_swell_wave_period,secondary_swell_wave_direction,sea_surface_temperature` +
    `&timezone=${encodeURIComponent(spot.timezone)}&past_days=3&forecast_days=7&cell_selection=sea`;
  const weatherQuery =
    `latitude=${spot.lat}&longitude=${spot.lng}` +
    `&hourly=temperature_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,precipitation,weather_code,surface_pressure` +
    `&wind_speed_unit=kmh&timezone=${encodeURIComponent(spot.timezone)}&past_days=3&forecast_days=7`;
  const notes: string[] = [];
  let marine: any;
  let weather: any;
  try {
    marine = await fetchJson(marineUrl);
  } catch (e) {
    notes.push(`Marine API failed: ${String(e)}`);
    marine = { hourly: { time: [] } };
  }
  try {
    weather = await fetchJson(`https://api.open-meteo.com/v1/forecast?${weatherQuery}`);
  } catch {
    notes.push("Live forecast weather was rate-limited; using the Open-Meteo historical-forecast fallback for the same hours.");
    try {
      weather = await fetchJson(`https://historical-forecast-api.open-meteo.com/v1/forecast?${weatherQuery}`);
    } catch (e2) {
      notes.push(`Weather fallback failed: ${String(e2)}`);
      weather = { hourly: { time: [] } };
    }
  }

  let lakeWaterTempC: number | null = null;
  if (spot.track === "lake") {
    lakeWaterTempC = await lakeWaterTemp();
    notes.push("Lake SST from Open-Meteo is often empty; water temperature falls back to NOAA CO-OPS when available.");
  }
  notes.push("Open-Meteo marine heights are model significant wave height, not breaking face height.");
  notes.push("Live conditions are fetched in the browser. The NTWC tsunami line uses the cached summary because that feed has no CORS headers.");

  return {
    spotId: spot.id,
    fetchedAt: new Date().toISOString(),
    source: "Open-Meteo marine + weather, fetched client-side",
    timezone: spot.timezone,
    hourly: parseMarineWeather(marine, weather),
    lakeWaterTempC,
    hazards: await loadHazards(),
    notes,
  };
}

async function fetchCachedConditions(spot: Spot): Promise<ConditionsBundle | null> {
  try {
    const cached = await fetchJson(assetUrl(`data/conditions-${spot.id}.json`));
    if (cached?.hourly?.time?.length) return cached as ConditionsBundle;
  } catch {
    /* no cached snapshot */
  }
  return null;
}

function pagesBuild(): boolean {
  const base = typeof import.meta !== "undefined" && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : "/";
  return base !== "/";
}

export async function fetchConditions(spot: Spot): Promise<ConditionsBundle> {
  if (!pagesBuild()) {
    try {
      const res = await fetch(`/api/conditions?spot=${encodeURIComponent(spot.id)}`, {
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) return (await res.json()) as ConditionsBundle;
    } catch {
      /* local proxy is optional */
    }
  }
  try {
    const live = await fetchDirectConditions(spot);
    if (live.hourly.time.length) return live;
    throw new Error("empty hourly series");
  } catch (e) {
    const cached = await fetchCachedConditions(spot);
    if (cached) {
      cached.notes = [...(cached.notes ?? []), `Live feeds failed (${String(e)}); using the last cached snapshot.`];
      return cached;
    }
    throw e;
  }
}

export function nearestIndex(times: string[], timeZone = "America/Toronto", when = new Date()): number {
  const stamp = zonedHourStamp(timeZone, when);
  let best = 0;
  let bestDt = Infinity;
  const target = Date.parse(`${stamp}:00Z`);
  for (let i = 0; i < times.length; i++) {
    const dt = Math.abs(Date.parse(`${times[i]}:00Z`) - target);
    if (dt < bestDt) {
      bestDt = dt;
      best = i;
    }
  }
  return best;
}

function zonedHourStamp(timeZone: string, when: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(when);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:00`;
}

export function sampleHour(bundle: ConditionsBundle, index: number, nowIndex: number): HourSample {
  const h = bundle.hourly;
  const i = Math.max(0, Math.min(h.time.length - 1, index));
  const hs = h.waveHeight[i] ?? 0.2;
  const tp = h.wavePeriod[i] ?? 4;
  const fromDeg = h.waveDirection[i] ?? 270;
  let sst = h.sst[i];
  if (sst == null) sst = bundle.lakeWaterTempC;
  return {
    index: i,
    time: h.time[i],
    hs,
    tp,
    fromDeg,
    windWaveHs: h.windWaveHeight[i],
    windWaveTp: h.windWavePeriod[i],
    windWaveFrom: h.windWaveDirection[i],
    swellHs: h.swellHeight[i],
    swellTp: h.swellPeriod[i],
    swellFrom: h.swellDirection[i],
    swell2Hs: h.swell2Height[i],
    swell2Tp: h.swell2Period[i],
    swell2From: h.swell2Direction[i],
    sst,
    airTemp: h.airTemp[i],
    apparentTemp: h.apparentTemp[i],
    windKmh: h.windSpeed[i],
    windFrom: h.windDir[i],
    gustKmh: h.windGust[i],
    cloud: h.cloud[i],
    precip: h.precip[i],
    weatherCode: h.weatherCode[i],
    pressure: h.pressure[i],
    kind: i < nowIndex ? "past" : i > nowIndex ? "forecast" : "now",
  };
}

export function parseMarineWeather(marine: any, weather: any): HourlyConditions {
  const mh = marine?.hourly ?? {};
  const wh = weather?.hourly ?? {};
  const time: string[] = mh.time ?? wh.time ?? [];
  const wIndex = new Map<string, number>();
  (wh.time ?? []).forEach((t: string, i: number) => wIndex.set(t, i));
  const pickW = (key: string) =>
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
