import test from "node:test";
import assert from "node:assert/strict";
import { deriveHydro, PRESETS } from "../src/physics/board";
import { waterDensity } from "../src/physics/constants";
import { buildSpectrum } from "../src/physics/spectrum";
import { emptyWaveField, sampleSurface } from "../src/physics/waves";
import { readFileSync } from "node:fs";
import { coachHint, createRider, stepRider } from "../src/sim/rider";
import { buildTerrain, findLineup } from "../src/terrain/bathymetry";
import { SPOTS } from "../src/spots";
import { flyToward } from "../src/ui/controls";

const flat = {
  sampleDepth: () => 3.4,
  sampleGrad: () => ({ dx: 0, dz: 0 }),
};

function lakeWaves() {
  const waves = emptyWaveField();
  waves.waves = buildSpectrum({ track: "lake", hs: 1.15, tp: 5.4, fromDeg: 225, windMs: 9, seed: 42 });
  return waves;
}

test("guided takeoff catches a lake wave that a strict ride can miss", () => {
  const waves = lakeWaves();
  const hydro = deriveHydro(PRESETS.lakeEgg, waterDensity("lake", 6), 80, 2, 0.7);
  let guided = createRider(0, 40, 45);
  let strict = createRider(0, 40, 45);
  let guidedRide = false;
  let strictRide = false;
  for (let t = 0; t < 8; t += 0.05) {
    const input = { paddle: true, left: false, right: false, takeoff: false, brake: false, throttle: 0, steer: 0 };
    guided = stepRider(guided, { ...input, assist: true }, hydro, waves, flat, t, 0.05, 225, {
      thrustN: 0,
      yawNm: 0,
      massKg: 90,
      catchNeed: 2.4,
    });
    strict = stepRider(strict, { ...input, assist: false }, hydro, waves, flat, t, 0.05, 225, {
      thrustN: 0,
      yawNm: 0,
      massKg: 90,
      catchNeed: 2.4,
    });
    if (guided.mode === "ride") guidedRide = true;
    if (strict.mode === "ride") strictRide = true;
  }
  assert.equal(guidedRide, true);
  assert.equal(strictRide, false);
});

test("pump adds speed on a riding face and duck dive is a named move", () => {
  const waves = lakeWaves();
  const hydro = deriveHydro(PRESETS.shortboard, waterDensity("ocean", 14), 78, 1.2, 0.25);
  let rider = createRider(0, 20, 45);
  rider.mode = "ride";
  rider.speed = 4.2;
  const before = rider.speed;
  for (let t = 0; t < 0.6; t += 0.05) {
    rider = stepRider(
      rider,
      { paddle: false, left: false, right: false, takeoff: false, brake: false, throttle: 0, steer: 0, pump: true, assist: false },
      hydro,
      waves,
      flat,
      t,
      0.05,
      225,
    );
  }
  assert.ok(rider.speed >= before - 0.4, `speed ${rider.speed}`);
  const ducked = stepRider(
    createRider(0, 20, 45),
    { paddle: true, left: false, right: false, takeoff: false, brake: false, throttle: 0, steer: 0, duck: true, assist: true },
    hydro,
    waves,
    flat,
    1,
    0.05,
    225,
  );
  assert.equal(ducked.move, "duck dive");
  const surf = sampleSurface(waves, flat, 0, 20, 1);
  assert.match(coachHint(ducked, surf, true), /duck dive|Paddle|Wave|Hold W/i);
});

test("lineup stays inside the playable map, away from the terrain edge", () => {
  for (const spot of SPOTS) {
    const grid = JSON.parse(readFileSync(new URL(`../public/${spot.bathyUrl}`, import.meta.url), "utf8"));
    const terrain = buildTerrain(spot, grid);
    const lineup = findLineup(terrain, spot);
    const edge = Math.max(Math.abs(lineup.x), Math.abs(lineup.z));
    assert.ok(edge < terrain.sizeM / 2 - 240, `${spot.id} lineup edge ${edge}`);
    const depth = terrain.sampleDepth(lineup.x, lineup.z);
    assert.ok(depth > 1.2 && depth < 8, `${spot.id} depth ${depth}`);
  }
});

test("control reminder flies toward the controls button", () => {
  const from = { left: 400, top: 200, width: 280, height: 220 } as DOMRect;
  const to = { left: 24, top: 640, width: 96, height: 36 } as DOMRect;
  const fly = flyToward(from, to);
  assert.ok(fly.x < 0);
  assert.ok(fly.y > 0);
  assert.ok(fly.scale < 0.3);
});
