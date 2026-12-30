import test from "node:test";
import assert from "node:assert/strict";
import { deriveHydro, PRESETS } from "../src/physics/board";
import { waterDensity } from "../src/physics/constants";
import { buildSpectrum, significantHeight } from "../src/physics/spectrum";

test("lake and ocean densities stay on separate tracks", () => {
  const fresh = waterDensity("lake", 4);
  const salt = waterDensity("ocean", 14);
  assert.ok(fresh < 1005);
  assert.ok(salt > 1020);
  assert.ok(salt - fresh > 20);
});

test("JONSWAP lake spectrum rebuilds the requested Hs", () => {
  const waves = buildSpectrum({ track: "lake", hs: 1.1, tp: 5.2, fromDeg: 225, windMs: 8, seed: 1 });
  const hs = significantHeight(waves);
  assert.ok(waves.length >= 8);
  assert.ok(Math.abs(hs - 1.1) < 0.08, `hs ${hs}`);
});

test("ocean spectrum keeps a long-period partition", () => {
  const waves = buildSpectrum({
    track: "ocean",
    hs: 3.2,
    tp: 15,
    fromDeg: 315,
    swellHs: 2.8,
    swellTp: 16,
    swellFrom: 315,
    windSeaHs: 1.0,
    windSeaTp: 7,
    seed: 2,
  });
  const longest = Math.max(...waves.map((w) => (2 * Math.PI) / w.omega));
  assert.ok(longest > 12, `longest period ${longest}`);
});

test("fresh water makes the same board sit lower while paddling", () => {
  const board = PRESETS.lakeEgg;
  const lake = deriveHydro(board, waterDensity("lake", 4), 80, 4, 0.7);
  const ocean = deriveHydro(board, waterDensity("ocean", 14), 80, 1.2, 0.2);
  assert.ok(lake.sinkPaddleM > ocean.sinkPaddleM);
});

test("lake egg glides more easily than a narrow gun in weak surf", () => {
  const rho = waterDensity("lake", 5);
  const egg = deriveHydro(PRESETS.lakeEgg, rho, 80, 4, 0.7);
  const gun = deriveHydro(PRESETS.gun, rho, 80, 4, 0.7);
  assert.ok(egg.glide > gun.glide);
  assert.ok(egg.catchEase > gun.catchEase);
});
