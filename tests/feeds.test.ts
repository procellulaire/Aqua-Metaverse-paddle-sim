import test from "node:test";
import assert from "node:assert/strict";
import { parseMarineWeather } from "../src/data/feeds";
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
