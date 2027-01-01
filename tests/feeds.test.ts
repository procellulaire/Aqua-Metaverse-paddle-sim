import test from "node:test";
import assert from "node:assert/strict";
import { mergeHazardSources, parseMarineWeather } from "../src/data/feeds";
import { assetUrl } from "../src/assetUrl";

test("marine and weather hours merge onto one timeline", () => {
  const hourly = parseMarineWeather(
    {
      hourly: {
        time: ["2026-12-30T16:00", "2026-12-30T17:00"],
        wave_height: [0.8, 1.1],
        wave_period: [4.2, 5.1],
        wave_direction: [220, 225],
      },
    },
    {
      hourly: {
        time: ["2026-12-30T16:00", "2026-12-30T17:00"],
        temperature_2m: [1.2, 0.8],
        wind_speed_10m: [18, 21],
      },
    },
  );
  assert.equal(hourly.time.length, 2);
  assert.equal(hourly.waveHeight[1], 1.1);
  assert.equal(hourly.airTemp[0], 1.2);
  assert.equal(hourly.windSpeed[1], 21);
});

test("asset URLs stay relative to the Vite base path", () => {
  assert.equal(assetUrl("/data/bathy-sandbanks.json").endsWith("data/bathy-sandbanks.json"), true);
});

test("a live USGS refresh keeps the cached tsunami timestamp", () => {
  const merged = mergeHazardSources(
    {
      tsunami: "Tsunami Information Statement Number 1",
      quakes: "87 M4.5+ events this week; 1 M6+",
      fetchedAt: "2026-12-31T00:37:01.628Z",
    },
    "79 M4.5+ events this week; 2 M6+",
    "2026-12-31T18:23:06.317Z",
  );
  assert.equal(merged.tsunami, "Tsunami Information Statement Number 1");
  assert.equal(merged.quakes, "79 M4.5+ events this week; 2 M6+");
  assert.equal(merged.tsunamiFetchedAt, "2026-12-31T00:37:01.628Z");
  assert.equal(merged.quakesFetchedAt, "2026-12-31T18:23:06.317Z");
  assert.equal(merged.fetchedAt, "2026-12-31T00:37:01.628Z");
});

test("cached per-source hazard timestamps stay independent", () => {
  const merged = mergeHazardSources(
    {
      tsunami: "No tsunami titles in NTWC atom feed",
      quakes: "Earthquake feed unavailable",
      fetchedAt: "2026-12-30T12:00:00.000Z",
      tsunamiFetchedAt: "2026-12-30T12:00:00.000Z",
      quakesFetchedAt: "2026-12-30T11:00:00.000Z",
    },
    null,
    null,
  );
  assert.equal(merged.tsunamiFetchedAt, "2026-12-30T12:00:00.000Z");
  assert.equal(merged.quakesFetchedAt, "2026-12-30T11:00:00.000Z");
  assert.equal(merged.fetchedAt, "2026-12-30T11:00:00.000Z");
});
