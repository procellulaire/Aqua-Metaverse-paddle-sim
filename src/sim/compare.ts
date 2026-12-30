import { deriveHydro, type BoardShape } from "../physics/board";
import { waterDensity } from "../physics/constants";
import {
  applyHydroExtras,
  catchSpeedNeeded,
  extraMassKg,
  FALLBACK_PRESETS,
  stepPropulsion,
  trimFromMass,
  type EfinConfig,
  type EfinPresetFile,
  type FinLayoutId,
} from "../physics/efin";
import { buildSpectrum } from "../physics/spectrum";
import { emptyWaveField, type WaveField } from "../physics/waves";
import type { TerrainModel } from "../terrain/bathymetry";
import { createRider, stepRider, type InputState } from "./rider";

export type LayoutTrial = {
  layout: FinLayoutId | "unpowered";
  timeToCatchS: number | null;
  topSpeed: number;
  runtimeMin: number;
  remainingWh: number;
  stability: number;
  caught: boolean;
  catchNeed: number;
};

function lakeScenario(): WaveField {
  const field = emptyWaveField();
  field.waves = buildSpectrum({
    track: "lake",
    hs: 1.15,
    tp: 5.4,
    fromDeg: 225,
    windMs: 9,
    windFromDeg: 20,
    seed: 42,
  });
  return field;
}

export function runLayoutTrial(
  board: BoardShape,
  cfg: EfinConfig,
  terrain: TerrainModel,
  start: { x: number; z: number; heading: number },
  layoutLabel: FinLayoutId | "unpowered",
  file: EfinPresetFile = FALLBACK_PRESETS,
): LayoutTrial {
  const waves = lakeScenario();
  const rho = waterDensity("lake", 5.5);
  const riderKg = file.allUp.riderKg;
  const suitKg = file.allUp.suitGearKg;
  let rider = createRider(start.x, start.z, start.heading);
  let battery = { remainingWh: cfg.battery.capacityWh };
  let t = 0;
  let topSpeed = 0;
  let catchAt: number | null = null;
  let headingJitter = 0;
  let prevHeading = rider.heading;
  const dt = 0.05;
  const throttle = layoutLabel === "unpowered" ? 0 : 1;
  const trialCfg = {
    ...cfg,
    enabled: layoutLabel !== "unpowered",
    trackingFin: layoutLabel === "twin" ? true : layoutLabel === "unpowered" ? false : cfg.trackingFin && layoutLabel === cfg.layout,
  };

  while (t < 22) {
    const hydro0 = deriveHydro(board, rho, riderKg, suitKg, 0.7, extraMassKg(trialCfg, file));
    const trim = trimFromMass(trialCfg, board);
    const prop = stepPropulsion(trialCfg, battery, throttle, 0, hydro0.widthM, dt, file);
    battery = prop.battery;
    const hydro = applyHydroExtras(hydro0, 0, prop.sample.extraDrag, trim);
    const need = catchSpeedNeeded(5.4, terrain.sampleDepth(rider.x, rider.z), file.targets.catchSpeedKmh[1] - 1);
    const input: InputState = {
      paddle: true,
      left: false,
      right: false,
      takeoff: rider.speed > need * 0.92,
      brake: false,
      throttle,
      steer: 0,
    };
    rider = stepRider(rider, input, hydro, waves, terrain, t, dt, 225, {
      thrustN: prop.sample.thrustN,
      yawNm: prop.sample.yawNm,
      massKg: riderKg + suitKg + hydro.massKg,
      catchNeed: need,
    });
    topSpeed = Math.max(topSpeed, rider.speed);
    headingJitter += Math.abs(rider.heading - prevHeading);
    prevHeading = rider.heading;
    if (rider.mode === "ride" && rider.speed >= need && catchAt == null) catchAt = t;
    if (catchAt != null && t > catchAt + 3) break;
    t += dt;
  }

  const depth = terrain.sampleDepth(start.x, start.z);
  const layoutHold =
    layoutLabel === "quad" ? 1.08 : layoutLabel === "twin" ? 1.02 : layoutLabel === "thruster" ? 0.96 : layoutLabel === "centre" ? 0.84 : 0.9;
  const stability = Math.max(
    0,
    layoutHold * (0.7 + board.widthIn / 80) - headingJitter * 0.35 - (rider.mode === "wipeout" ? 0.5 : 0),
  );
  const fullPowerW = Math.max(40, cfg.electricalPowerW * Math.max(1, trialCfg.units.length));
  const runtimeMin = throttle > 0 ? (battery.remainingWh / fullPowerW) * 60 : 0;
  return {
    layout: layoutLabel,
    timeToCatchS: catchAt,
    topSpeed,
    runtimeMin,
    remainingWh: battery.remainingWh,
    stability,
    caught: catchAt != null,
    catchNeed: catchSpeedNeeded(5.4, depth),
  };
}

export function compareLayouts(
  board: BoardShape,
  base: EfinConfig,
  layouts: Record<FinLayoutId, EfinConfig["units"]>,
  terrain: TerrainModel,
  start: { x: number; z: number; heading: number },
  file: EfinPresetFile = FALLBACK_PRESETS,
): LayoutTrial[] {
  const ids = file.compareLayouts;
  return ids.map((id) => {
    const cfg = {
      ...base,
      enabled: id !== "unpowered",
      layout: id === "unpowered" ? base.layout : id,
      units: id === "unpowered" ? base.units : layouts[id].map((u) => ({ ...u })),
      trackingFin: id === "twin",
    };
    return runLayoutTrial(board, cfg, terrain, start, id, file);
  });
}
