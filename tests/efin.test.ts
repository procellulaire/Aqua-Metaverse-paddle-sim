import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PRESETS, deriveHydro, boardMassKg } from "../src/physics/board";
import { waterDensity } from "../src/physics/constants";
import {
  applyHydroExtras,
  applyProduct,
  catchSpeedNeeded,
  configFromPresets,
  extraMassKg,
  FALLBACK_PRESETS,
  interpolateCurve,
  kgfToN,
  stepPropulsion,
  trimFromMass,
  waveCelerity,
} from "../src/physics/efin";
import { buildSpectrum } from "../src/physics/spectrum";
import { emptyWaveField } from "../src/physics/waves";
import { createRider, stepRider } from "../src/sim/rider";
import { buildTerrain, findLineup } from "../src/terrain/bathymetry";
import { SPOTS } from "../src/spots";

test("SUP preset is a 10'3\" wide fish with a round tail", () => {
  const sup = PRESETS.lakeSup;
  assert.equal(sup.lengthIn, 123);
  assert.equal(sup.widthIn, 32);
  assert.equal(sup.tail, "round");
  assert.ok(Math.abs(boardMassKg(sup) - 15) < 0.2);
});

test("default twin uses T200-class thrust from the published 16 V curve", () => {
  const cfg = configFromPresets(FALLBACK_PRESETS, "twin", "t200");
  assert.equal(cfg.units.length, 2);
  assert.equal(cfg.trackingFin, true);
  assert.ok(Math.abs(cfg.maxThrustKgf - 5.25) < 1e-6);
  const full = interpolateCurve(cfg.thrustCurve, 1);
  assert.ok(Math.abs(full.thrustKgf - 5.245) < 0.01);
  assert.ok(Math.abs(kgfToN(1) - 9.80665) < 1e-6);
});

test("Bixpy K-1-class preset uses the page thrust and motor weight", () => {
  const cfg = configFromPresets(FALLBACK_PRESETS, "centre", "bixpyK1");
  assert.equal(cfg.units.length, 1);
  assert.ok(Math.abs(cfg.maxThrustKgf - 17.2) < 1e-6);
  assert.ok(Math.abs(cfg.unitWeightKg - 1.3) < 1e-6);
  assert.equal(cfg.battery.capacityWh, 384);
});

test("throttle drains the battery and reports runtime", () => {
  const cfg = configFromPresets(FALLBACK_PRESETS, "quad");
  let battery = { remainingWh: cfg.battery.capacityWh };
  const start = battery.remainingWh;
  for (let i = 0; i < 40; i++) {
    const stepped = stepPropulsion(cfg, battery, 1, 0, 0.8, 0.25);
    battery = stepped.battery;
    assert.ok(stepped.sample.thrustN > 0);
    assert.ok(stepped.sample.powerW > 0);
  }
  assert.ok(battery.remainingWh < start);
});

test("lake catch target uses the 8-10 km/h estimate and stays below celerity", () => {
  const deep = waveCelerity(5.4, 40);
  const shallow = waveCelerity(5.4, 2.2);
  assert.ok(shallow < deep);
  const need = catchSpeedNeeded(5.4, 2.2, 9);
  assert.ok(need <= shallow);
  assert.ok(need >= 8 / 3.6 - 1e-6);
  assert.ok(need <= 10 / 3.6 + 1e-6);
});

test("enabled e-fins add mass from units, battery, and hardware", () => {
  const cfg = configFromPresets(FALLBACK_PRESETS, "twin");
  assert.ok(extraMassKg(cfg) > cfg.battery.weightKg);
  cfg.enabled = false;
  assert.equal(extraMassKg(cfg), 0);
});

test("JSON preset file is the editable source for research estimates", () => {
  const file = JSON.parse(readFileSync(new URL("../public/data/efin-presets.json", import.meta.url), "utf8"));
  assert.match(file.note, /estimate/i);
  assert.equal(file.lakeSup.lengthIn, 123);
  assert.equal(file.lakeSup.widthIn, 32);
  assert.equal(file.allUp.totalKg, 125);
  assert.equal(file.defaultLayout, "twin");
  assert.equal(file.defaultProduct, "t200");
  assert.equal(file.layoutTrackingFin.twin, true);
  assert.deepEqual(file.compareLayouts, ["unpowered", "centre", "twin", "quad"]);
  assert.equal(file.products.t200.maxThrustKgf, 5.25);
  assert.equal(file.products.bixpyK1.maxThrustKgf, 17.2);
  assert.ok(file.targets.cruiseThrustKgf[0] === 6 && file.targets.burstThrustKgf[1] === 17);
  assert.ok(file.battery.capacityWh >= 400 && file.battery.capacityWh <= 650);
});

test("switching to the K-1 product keeps the current layout", () => {
  const twin = configFromPresets(FALLBACK_PRESETS, "twin", "t200");
  const next = applyProduct(twin, FALLBACK_PRESETS, "bixpyK1");
  assert.equal(next.layout, "twin");
  assert.equal(next.productId, "bixpyK1");
  assert.equal(next.units.length, 2);
});

test("twin T200 e-fins can bring the 125 kg lake SUP up to the catch target", () => {
  const grid = JSON.parse(readFileSync(new URL("../public/data/bathy-sandbanks.json", import.meta.url), "utf8"));
  const spot = SPOTS[0];
  const terrain = buildTerrain(spot, grid);
  const lineup = findLineup(terrain, spot);
  const board = PRESETS.lakeSup;
  const cfg = configFromPresets(FALLBACK_PRESETS, "twin", "t200");
  const rho = waterDensity("lake", 5.5);
  const waves = emptyWaveField();
  waves.waves = buildSpectrum({ track: "lake", hs: 1.15, tp: 5.4, fromDeg: 225, windMs: 9, windFromDeg: 20, seed: 42 });
  let rider = createRider(lineup.x, lineup.z, (spot.beachFacingDeg + 180) % 360);
  let battery = { remainingWh: cfg.battery.capacityWh };
  let matched = false;
  const riderKg = FALLBACK_PRESETS.allUp.riderKg;
  const suitKg = FALLBACK_PRESETS.allUp.suitGearKg;
  for (let t = 0; t < 12; t += 0.05) {
    const hydro0 = deriveHydro(board, rho, riderKg, suitKg, 0.7, extraMassKg(cfg));
    const prop = stepPropulsion(cfg, battery, 1, 0, hydro0.widthM, 0.05);
    battery = prop.battery;
    const hydro = applyHydroExtras(hydro0, 0, prop.sample.extraDrag, trimFromMass(cfg, board));
    const need = catchSpeedNeeded(5.4, terrain.sampleDepth(rider.x, rider.z), 9);
    rider = stepRider(
      rider,
      { paddle: true, left: false, right: false, takeoff: false, brake: false, throttle: 1, steer: 0 },
      hydro,
      waves,
      terrain,
      t,
      0.05,
      225,
      { thrustN: prop.sample.thrustN, yawNm: prop.sample.yawNm, massKg: riderKg + suitKg + hydro.massKg, catchNeed: need },
    );
    if (rider.mode === "ride" && rider.speed >= need) matched = true;
  }
  assert.equal(matched, true);
  assert.ok(battery.remainingWh < cfg.battery.capacityWh);
});
