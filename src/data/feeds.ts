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

export async function fetchConditions(spot: Spot): Promise<ConditionsBundle> {
  const res = await fetch(`/api/conditions?spot=${encodeURIComponent(spot.id)}`);
  if (!res.ok) throw new Error(`conditions ${res.status}`);
  return (await res.json()) as ConditionsBundle;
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
