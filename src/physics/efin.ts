import { assetUrl } from "../assetUrl";
import { G, clamp } from "./constants";
import type { BoardHydro, BoardShape } from "./board";

export type FinLayoutId = "centre" | "twin" | "thruster" | "quad";
export type ProductId = "t200" | "bixpyK1";

export type FinUnit = {
  id: string;
  along: number;
  offset: number;
};

export type ThrustCurvePoint = {
  throttle: number;
  pwmUs?: number;
  thrustKgf: number;
  powerW: number;
};

export type UnitDefaults = {
  maxThrustKgf: number;
  maxThrustN: number;
  electricalPowerW: number;
  efficiency: number;
  unpoweredDrag: number;
  weightKg: number;
};

export type ProductPreset = UnitDefaults & {
  id: ProductId;
  name: string;
  source: string;
  estimate: boolean;
  voltageV: number;
  priceUsd?: number;
  maxThrust12VKgf?: number;
  maxThrust20VKgf?: number;
  maxThrustPp384Kgf?: number;
  thrustCurve: ThrustCurvePoint[];
};

export type BatterySpec = {
  capacityWh: number;
  weightKg: number;
  placementAlong: number;
  placementOffset: number;
  note?: string;
};

export type AllUpSpec = {
  riderKg: number;
  suitGearKg: number;
  boardKg: number;
  driveAndBatteryKg: number;
  hardwareKg: number;
  totalKg: number;
  note: string;
};

export type TargetSpec = {
  cruiseSpeedKmh: [number, number];
  cruiseThrustKgf: [number, number];
  cruiseThrustN: [number, number];
  cruisePowerW: [number, number];
  burstThrustKgf: [number, number];
  burstPowerW: number;
  catchSpeedKmh: [number, number];
  batteryWh: [number, number];
  runtimeMin: [number, number];
  note: string;
};

export type TrackingFin = FinUnit & {
  unpoweredDrag: number;
  note?: string;
};

export type EfinRanges = {
  maxThrustKgf: [number, number];
  electricalPowerW: [number, number];
  efficiency: [number, number];
  unpoweredDrag: [number, number];
  unitWeightKg: [number, number];
  batteryWh: [number, number];
  batteryKg: [number, number];
  along: [number, number];
  offset: [number, number];
};

export type EfinPresetFile = {
  note: string;
  allUp: AllUpSpec;
  targets: TargetSpec;
  lakeSup: BoardShape;
  defaultProduct: ProductId;
  defaultLayout: FinLayoutId;
  trackingFin: TrackingFin;
  products: Record<ProductId, ProductPreset>;
  unitDefaults: UnitDefaults;
  battery: BatterySpec;
  productBatteries: Record<ProductId, BatterySpec>;
  layouts: Record<FinLayoutId, FinUnit[]>;
  layoutTrackingFin: Record<FinLayoutId, boolean>;
  compareLayouts: Array<FinLayoutId | "unpowered">;
  ranges: EfinRanges;
};

export type EfinConfig = {
  enabled: boolean;
  productId: ProductId;
  layout: FinLayoutId;
  units: FinUnit[];
  trackingFin: boolean;
  maxThrustKgf: number;
  electricalPowerW: number;
  efficiency: number;
  unpoweredDrag: number;
  unitWeightKg: number;
  thrustCurve: ThrustCurvePoint[];
  battery: BatterySpec;
  differential: boolean;
};

export type BatteryState = {
  remainingWh: number;
};

export type PropulsionSample = {
  thrustN: number;
  thrustKgf: number;
  powerW: number;
  yawNm: number;
  runtimeMin: number;
  remainingWh: number;
  remainingFrac: number;
  extraMassKg: number;
  extraDrag: number;
  trim: number;
};

export const KGF = G;

const T200_CURVE: ThrustCurvePoint[] = [
  { throttle: 0, pwmUs: 1500, thrustKgf: 0, powerW: 0 },
  { throttle: 0.2, pwmUs: 1580, thrustKgf: 0.399, powerW: 6.4 },
  { throttle: 0.4, pwmUs: 1660, thrustKgf: 1.279, powerW: 41.6 },
  { throttle: 0.6, pwmUs: 1740, thrustKgf: 2.431, powerW: 112 },
  { throttle: 0.8, pwmUs: 1820, thrustKgf: 3.819, powerW: 223.8 },
  { throttle: 1, pwmUs: 1900, thrustKgf: 5.245, powerW: 381.3 },
];

const K1_CURVE: ThrustCurvePoint[] = [
  { throttle: 0, thrustKgf: 0, powerW: 0 },
  { throttle: 0.25, thrustKgf: 3.4, powerW: 90 },
  { throttle: 0.5, thrustKgf: 7.6, powerW: 240 },
  { throttle: 0.75, thrustKgf: 12.4, powerW: 450 },
  { throttle: 1, thrustKgf: 17.2, powerW: 700 },
];

export const FALLBACK_PRESETS: EfinPresetFile = {
  note: "Adjustable estimates only. Product peaks from seller pages and the T200 public table; cruise, burst, and all-up mass are design-study estimates.",
  allUp: {
    riderKg: 90,
    suitGearKg: 10,
    boardKg: 15,
    driveAndBatteryKg: 10,
    hardwareKg: 3.4,
    totalKg: 125,
    note: "Estimate: rider 90 kg, winter suit and gear 10 kg, board 15 kg, drive and battery 10 kg.",
  },
  targets: {
    cruiseSpeedKmh: [8, 9],
    cruiseThrustKgf: [6, 8],
    cruiseThrustN: [60, 80],
    cruisePowerW: [400, 600],
    burstThrustKgf: [10, 17],
    burstPowerW: 1000,
    catchSpeedKmh: [8, 10],
    batteryWh: [400, 650],
    runtimeMin: [30, 60],
    note: "Estimates: cruise 6-8 kgf at 8-9 km/h, bursts 10-17 kgf, 400-650 Wh for 30-60 min.",
  },
  lakeSup: {
    name: "Lake SUP fish 10'3\"",
    lengthIn: 123,
    widthIn: 32,
    thicknessIn: 5.5,
    volumeL: 198,
    rockerNoseIn: 3.6,
    rockerTailIn: 1.2,
    railFullness: 0.9,
    bottom: "flat",
    tail: "round",
    fins: "twin",
    construction: "eps",
    glassWeightKg: 9.46,
  },
  defaultProduct: "t200",
  defaultLayout: "twin",
  trackingFin: { id: "track", along: 0.12, offset: 0, unpoweredDrag: 0.0018 },
  products: {
    t200: {
      id: "t200",
      name: "Blue Robotics T200-class",
      source: "Blue Robotics T200 16 V public performance data.",
      estimate: true,
      voltageV: 16,
      maxThrustKgf: 5.25,
      maxThrustN: 51.48,
      maxThrust12VKgf: 3.71,
      maxThrust20VKgf: 6.7,
      electricalPowerW: 390,
      efficiency: 0.35,
      unpoweredDrag: 0.0042,
      weightKg: 0.427,
      priceUsd: 240,
      thrustCurve: T200_CURVE,
    },
    bixpyK1: {
      id: "bixpyK1",
      name: "Bixpy K-1-class",
      source: "Bixpy K-1: up to 38 lb (17.2 kgf), motor 1.3 kg. Power curve is an estimate.",
      estimate: true,
      voltageV: 25.6,
      maxThrustKgf: 17.2,
      maxThrustN: 168.67,
      maxThrustPp384Kgf: 14.97,
      electricalPowerW: 700,
      efficiency: 0.35,
      unpoweredDrag: 0.005,
      weightKg: 1.3,
      priceUsd: 749,
      thrustCurve: K1_CURVE,
    },
  },
  unitDefaults: {
    maxThrustKgf: 5.25,
    maxThrustN: 51.48,
    electricalPowerW: 390,
    efficiency: 0.35,
    unpoweredDrag: 0.0042,
    weightKg: 0.427,
  },
  battery: { capacityWh: 520, weightKg: 5.8, placementAlong: 0.42, placementOffset: 0 },
  productBatteries: {
    t200: { capacityWh: 520, weightKg: 5.8, placementAlong: 0.42, placementOffset: 0 },
    bixpyK1: { capacityWh: 384, weightKg: 3.63, placementAlong: 0.42, placementOffset: 0 },
  },
  layouts: {
    centre: [{ id: "c1", along: 0.16, offset: 0 }],
    twin: [
      { id: "tL", along: 0.15, offset: -0.28 },
      { id: "tR", along: 0.15, offset: 0.28 },
    ],
    thruster: [
      { id: "thL", along: 0.16, offset: -0.26 },
      { id: "thC", along: 0.12, offset: 0 },
      { id: "thR", along: 0.16, offset: 0.26 },
    ],
    quad: [
      { id: "qFL", along: 0.24, offset: -0.3 },
      { id: "qFR", along: 0.24, offset: 0.3 },
      { id: "qAL", along: 0.13, offset: -0.22 },
      { id: "qAR", along: 0.13, offset: 0.22 },
    ],
  },
  layoutTrackingFin: { centre: false, twin: true, thruster: false, quad: false },
  compareLayouts: ["unpowered", "centre", "twin", "quad"],
  ranges: {
    maxThrustKgf: [1, 20],
    electricalPowerW: [80, 1600],
    efficiency: [0.25, 0.8],
    unpoweredDrag: [0.001, 0.012],
    unitWeightKg: [0.3, 4],
    batteryWh: [200, 800],
    batteryKg: [1.2, 12],
    along: [0.05, 0.55],
    offset: [-0.45, 0.45],
  },
};

export function kgfToN(kgf: number): number {
  return kgf * KGF;
}

export function nToKgf(n: number): number {
  return n / KGF;
}

export function cloneConfig(cfg: EfinConfig): EfinConfig {
  return {
    ...cfg,
    units: cfg.units.map((u) => ({ ...u })),
    thrustCurve: cfg.thrustCurve.map((p) => ({ ...p })),
    battery: { ...cfg.battery },
  };
}

export function interpolateCurve(curve: ThrustCurvePoint[], throttle: number): { thrustKgf: number; powerW: number } {
  const t = clamp(throttle, 0, 1);
  if (!curve.length) return { thrustKgf: 0, powerW: 0 };
  if (t <= curve[0].throttle) return { thrustKgf: curve[0].thrustKgf, powerW: curve[0].powerW };
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1];
    const b = curve[i];
    if (t <= b.throttle) {
      const u = (t - a.throttle) / Math.max(1e-6, b.throttle - a.throttle);
      return {
        thrustKgf: a.thrustKgf + (b.thrustKgf - a.thrustKgf) * u,
        powerW: a.powerW + (b.powerW - a.powerW) * u,
      };
    }
  }
  const last = curve[curve.length - 1];
  return { thrustKgf: last.thrustKgf, powerW: last.powerW };
}

export function configFromPresets(
  file: EfinPresetFile,
  layout: FinLayoutId = file.defaultLayout,
  productId: ProductId = file.defaultProduct,
): EfinConfig {
  const product = file.products[productId] ?? file.products[file.defaultProduct];
  const battery = file.productBatteries[product.id] ?? file.battery;
  return {
    enabled: true,
    productId: product.id,
    layout,
    units: file.layouts[layout].map((u) => ({ ...u })),
    trackingFin: Boolean(file.layoutTrackingFin[layout]),
    maxThrustKgf: product.maxThrustKgf,
    electricalPowerW: product.electricalPowerW,
    efficiency: product.efficiency,
    unpoweredDrag: product.unpoweredDrag,
    unitWeightKg: product.weightKg,
    thrustCurve: product.thrustCurve.map((p) => ({ ...p })),
    battery: { ...battery },
    differential: layout === "twin" || layout === "quad",
  };
}

export function applyProduct(cfg: EfinConfig, file: EfinPresetFile, productId: ProductId): EfinConfig {
  const next = configFromPresets(file, cfg.layout, productId);
  next.enabled = cfg.enabled;
  next.differential = cfg.layout === "twin" || cfg.layout === "quad" ? cfg.differential : false;
  return next;
}

export async function loadEfinPresets(): Promise<EfinPresetFile> {
  try {
    const res = await fetch(assetUrl("data/efin-presets.json"));
    if (!res.ok) throw new Error(String(res.status));
    const file = (await res.json()) as EfinPresetFile;
    return { ...FALLBACK_PRESETS, ...file, products: { ...FALLBACK_PRESETS.products, ...file.products } };
  } catch {
    return FALLBACK_PRESETS;
  }
}

export function applyLayout(cfg: EfinConfig, file: EfinPresetFile, layout: FinLayoutId): EfinConfig {
  const next = cloneConfig(cfg);
  next.layout = layout;
  next.units = file.layouts[layout].map((u) => ({ ...u }));
  next.trackingFin = Boolean(file.layoutTrackingFin[layout]);
  next.differential = layout === "twin" || layout === "quad" ? next.differential : false;
  return next;
}

export function extraMassKg(cfg: EfinConfig, file: EfinPresetFile = FALLBACK_PRESETS): number {
  if (!cfg.enabled) return 0;
  return cfg.units.length * cfg.unitWeightKg + cfg.battery.weightKg + (file.allUp.hardwareKg ?? 0);
}

export function extraDrag(cfg: EfinConfig, throttle: number, file: EfinPresetFile = FALLBACK_PRESETS): number {
  if (!cfg.enabled) return 0;
  const poweredRelief = throttle > 0.05 ? 0.45 : 1;
  const driveDrag = cfg.units.length * cfg.unpoweredDrag * poweredRelief;
  const trackDrag = cfg.trackingFin ? file.trackingFin.unpoweredDrag : 0;
  return driveDrag + trackDrag;
}

export function trimFromMass(cfg: EfinConfig, board: BoardShape): number {
  if (!cfg.enabled) return 0;
  const finMass = cfg.units.length * cfg.unitWeightKg;
  const finAlong = cfg.units.reduce((s, u) => s + u.along, 0) / Math.max(1, cfg.units.length);
  const total = finMass + cfg.battery.weightKg;
  const cg = (finAlong * finMass + cfg.battery.placementAlong * cfg.battery.weightKg) / Math.max(0.1, total);
  void board;
  return clamp((cg - 0.38) * 1.6, -0.45, 0.45);
}

function unitOutput(cfg: EfinConfig, unitThrottle: number): { thrustN: number; powerW: number } {
  const curvePeak = cfg.thrustCurve[cfg.thrustCurve.length - 1];
  if (curvePeak && curvePeak.thrustKgf > 0) {
    const sample = interpolateCurve(cfg.thrustCurve, unitThrottle);
    const thrustScale = cfg.maxThrustKgf / curvePeak.thrustKgf;
    const powerScale = cfg.electricalPowerW / Math.max(1, curvePeak.powerW);
    return { thrustN: kgfToN(sample.thrustKgf * thrustScale), powerW: sample.powerW * powerScale };
  }
  return {
    thrustN: unitThrottle * kgfToN(cfg.maxThrustKgf),
    powerW: unitThrottle * cfg.electricalPowerW,
  };
}

export function stepPropulsion(
  cfg: EfinConfig,
  battery: BatteryState,
  throttle: number,
  steer: number,
  boardWidthM: number,
  dt: number,
  file: EfinPresetFile = FALLBACK_PRESETS,
): { sample: PropulsionSample; battery: BatteryState } {
  const remaining = { remainingWh: battery.remainingWh };
  if (!cfg.enabled || remaining.remainingWh <= 0.05) {
    return {
      battery: remaining,
      sample: {
        thrustN: 0,
        thrustKgf: 0,
        powerW: 0,
        yawNm: 0,
        runtimeMin: 0,
        remainingWh: remaining.remainingWh,
        remainingFrac: remaining.remainingWh / Math.max(1, cfg.battery.capacityWh),
        extraMassKg: extraMassKg(cfg),
        extraDrag: extraDrag(cfg, 0, file),
        trim: 0,
      },
    };
  }

  const t = clamp(throttle, 0, 1);
  let thrustN = 0;
  let powerW = 0;
  let yawNm = 0;
  const canDiff = cfg.differential && (cfg.layout === "twin" || cfg.layout === "quad");
  for (const unit of cfg.units) {
    let unitThrottle = t;
    if (canDiff && Math.abs(steer) > 0.01) {
      const side = Math.sign(unit.offset) || 0;
      unitThrottle = clamp(t * (1 - side * steer * 0.7), 0, 1);
    }
    const out = unitOutput(cfg, unitThrottle);
    thrustN += out.thrustN;
    powerW += out.powerW;
    yawNm += out.thrustN * unit.offset * boardWidthM;
  }

  remaining.remainingWh = Math.max(0, remaining.remainingWh - (powerW * dt) / 3600);
  const runtimeMin = powerW > 8 ? (remaining.remainingWh / powerW) * 60 : (remaining.remainingWh / Math.max(8, cfg.electricalPowerW * 0.2)) * 60;

  return {
    battery: remaining,
    sample: {
      thrustN,
      thrustKgf: nToKgf(thrustN),
      powerW,
      yawNm,
      runtimeMin,
      remainingWh: remaining.remainingWh,
      remainingFrac: remaining.remainingWh / Math.max(1, cfg.battery.capacityWh),
      extraMassKg: extraMassKg(cfg),
      extraDrag: extraDrag(cfg, t, file),
      trim: 0,
    },
  };
}

export function waveCelerity(periodS: number, depthM: number): number {
  const T = Math.max(1.4, periodS);
  const omega = (2 * Math.PI) / T;
  const h = Math.max(0.25, depthM);
  let k = (omega * omega) / G;
  for (let i = 0; i < 8; i++) {
    const th = Math.tanh(k * h);
    const f = G * k * th - omega * omega;
    const df = G * th + G * k * h * (1 - th * th);
    k -= f / Math.max(1e-6, df);
    if (k < 1e-5) k = 1e-5;
  }
  return omega / k;
}

export function catchSpeedNeeded(periodS: number, depthM: number, targetKmh = 9): number {
  const celerity = waveCelerity(periodS, depthM);
  const targetMs = targetKmh / 3.6;
  return Math.min(celerity, Math.max(8 / 3.6, targetMs));
}

export function applyHydroExtras(hydro: BoardHydro, extraMass: number, extraDragValue: number, trim: number): BoardHydro {
  const massKg = hydro.massKg + extraMass;
  const sinkPaddleM = clamp(hydro.sinkPaddleM + extraMass * 0.004, 0.02, 0.32);
  const drag = hydro.drag + extraDragValue;
  const pearlRisk = clamp(hydro.pearlRisk + Math.max(0, -trim) * 0.25 - Math.max(0, trim) * 0.08, 0.08, 0.95);
  const catchEase = clamp(hydro.catchEase - extraMass * 0.012 + Math.max(0, trim) * 0.05, 0.3, 1.7);
  return { ...hydro, massKg, sinkPaddleM, drag, pearlRisk, catchEase };
}

export function allUpMassKg(boardMassKg: number, riderKg: number, suitGearKg: number, extraKg: number): number {
  return riderKg + suitGearKg + boardMassKg + extraKg;
}
