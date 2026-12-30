import { clamp, lerp } from "./constants";

export type BottomContour = "flat" | "single" | "double" | "vee" | "channels";
export type TailShape = "squash" | "swallow" | "pin" | "round" | "square";
export type FinSetup = "single" | "twin" | "thruster" | "quad" | "five";
export type Construction = "pu" | "eps" | "xps";

export type BoardShape = {
  name: string;
  lengthIn: number;
  widthIn: number;
  thicknessIn: number;
  volumeL: number;
  rockerNoseIn: number;
  rockerTailIn: number;
  railFullness: number;
  bottom: BottomContour;
  tail: TailShape;
  fins: FinSetup;
  construction: Construction;
  glassWeightKg: number;
};

export type BoardHydro = {
  lengthM: number;
  widthM: number;
  thicknessM: number;
  volumeM3: number;
  massKg: number;
  areaM2: number;
  buoyancyN: number;
  sinkPaddleM: number;
  paddleSpeed: number;
  planingSpeed: number;
  glide: number;
  drag: number;
  turnRate: number;
  hold: number;
  chop: number;
  pearlRisk: number;
  catchEase: number;
};

export const PRESETS: Record<string, BoardShape> = {
  lakeEgg: {
    name: "Lake egg / mid-length",
    lengthIn: 94,
    widthIn: 22.5,
    thicknessIn: 3.125,
    volumeL: 54,
    rockerNoseIn: 4.4,
    rockerTailIn: 1.6,
    railFullness: 0.78,
    bottom: "flat",
    tail: "squash",
    fins: "five",
    construction: "eps",
    glassWeightKg: 3.4,
  },
  lakeFish: {
    name: "Lake fish / groveler",
    lengthIn: 76,
    widthIn: 21.75,
    thicknessIn: 2.85,
    volumeL: 38,
    rockerNoseIn: 4.8,
    rockerTailIn: 1.8,
    railFullness: 0.7,
    bottom: "single",
    tail: "swallow",
    fins: "quad",
    construction: "eps",
    glassWeightKg: 3.1,
  },
  shortboard: {
    name: "Everyday shortboard",
    lengthIn: 73,
    widthIn: 19.25,
    thicknessIn: 2.5,
    volumeL: 29,
    rockerNoseIn: 5.6,
    rockerTailIn: 2.3,
    railFullness: 0.38,
    bottom: "double",
    tail: "squash",
    fins: "thruster",
    construction: "pu",
    glassWeightKg: 3.0,
  },
  longboard: {
    name: "Longboard",
    lengthIn: 110,
    widthIn: 22.75,
    thicknessIn: 3.0,
    volumeL: 72,
    rockerNoseIn: 4.0,
    rockerTailIn: 1.4,
    railFullness: 0.82,
    bottom: "flat",
    tail: "round",
    fins: "single",
    construction: "pu",
    glassWeightKg: 4.6,
  },
  gun: {
    name: "Big-wave gun",
    lengthIn: 114,
    widthIn: 19.5,
    thicknessIn: 2.9,
    volumeL: 42,
    rockerNoseIn: 6.4,
    rockerTailIn: 2.6,
    railFullness: 0.32,
    bottom: "vee",
    tail: "pin",
    fins: "quad",
    construction: "pu",
    glassWeightKg: 5.2,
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
};

export const PARAM_RANGES = {
  lengthIn: [68, 120],
  widthIn: [18, 24],
  thicknessIn: [2.2, 3.5],
  volumeL: [24, 90],
  rockerNoseIn: [3.2, 7.2],
  rockerTailIn: [1.1, 3.2],
  railFullness: [0.2, 0.95],
  glassWeightKg: [2.2, 6.5],
} as const;

function inches(n: number): number {
  return n * 0.0254;
}

function bottomLift(bottom: BottomContour): number {
  switch (bottom) {
    case "flat":
      return 1.0;
    case "single":
      return 1.08;
    case "double":
      return 1.1;
    case "vee":
      return 0.94;
    case "channels":
      return 1.04;
  }
}

function bottomDrag(bottom: BottomContour, chop: number): number {
  switch (bottom) {
    case "flat":
      return 1.0;
    case "single":
      return 0.97;
    case "double":
      return 0.96;
    case "vee":
      return 1.05;
    case "channels":
      return 1.0 + chop * 0.12;
  }
}

function tailLift(tail: TailShape): number {
  switch (tail) {
    case "squash":
      return 1.08;
    case "swallow":
      return 1.1;
    case "square":
      return 1.06;
    case "round":
      return 1.0;
    case "pin":
      return 0.86;
  }
}

function tailHold(tail: TailShape): number {
  switch (tail) {
    case "pin":
      return 1.18;
    case "round":
      return 1.06;
    case "squash":
      return 0.96;
    case "swallow":
      return 0.94;
    case "square":
      return 0.9;
  }
}

function finSpeed(fins: FinSetup): number {
  switch (fins) {
    case "quad":
      return 1.1;
    case "twin":
      return 1.08;
    case "five":
      return 1.02;
    case "thruster":
      return 1.0;
    case "single":
      return 0.92;
  }
}

function finTurn(fins: FinSetup): number {
  switch (fins) {
    case "thruster":
      return 1.12;
    case "five":
      return 1.06;
    case "single":
      return 0.9;
    case "quad":
      return 0.96;
    case "twin":
      return 1.04;
  }
}

export function estimateVolumeL(shape: Pick<BoardShape, "lengthIn" | "widthIn" | "thicknessIn">): number {
  return shape.lengthIn * shape.widthIn * shape.thicknessIn * 0.58 * 0.016387064;
}

export function boardMassKg(shape: BoardShape): number {
  const foamDensity = shape.construction === "pu" ? 48 : shape.construction === "xps" ? 32 : 28;
  const foam = (shape.volumeL / 1000) * foamDensity;
  return foam + shape.glassWeightKg;
}

export function deriveHydro(
  shape: BoardShape,
  rho: number,
  riderKg: number,
  suitKg: number,
  chop: number,
  extraMassKg = 0,
): BoardHydro {
  const lengthM = inches(shape.lengthIn);
  const widthM = inches(shape.widthIn);
  const thicknessM = inches(shape.thicknessIn);
  const volumeM3 = shape.volumeL / 1000;
  const massKg = boardMassKg(shape) + extraMassKg;
  const areaM2 = lengthM * widthM * 0.72;
  const totalKg = riderKg + suitKg + massKg;
  const buoyancyN = volumeM3 * rho * 9.80665;
  const displacedNeeded = totalKg / rho;
  const sinkPaddleM = clamp((displacedNeeded - volumeM3 * 0.55) / Math.max(0.2, areaM2), 0.02, 0.28);

  const rocker = (shape.rockerNoseIn + shape.rockerTailIn) / 2;
  const flat = clamp(1.25 - rocker / 8, 0.55, 1.2);
  const areaFactor = clamp(areaM2 / 0.95, 0.7, 2.1);
  const lift = bottomLift(shape.bottom) * tailLift(shape.tail) * lerp(0.92, 1.08, shape.railFullness);
  const glide = clamp(flat * areaFactor * lift * finSpeed(shape.fins) * (rho / 1000), 0.55, 1.55);
  const drag =
    (0.018 + (1 - shape.railFullness) * 0.006 + rocker * 0.002) *
    bottomDrag(shape.bottom, chop) *
    (1 + massKg * 0.03) *
    (1 + chop * 0.25);
  const turnRate = clamp(
    (0.55 + shape.rockerTailIn * 0.18 + (1 - shape.railFullness) * 0.35) *
      finTurn(shape.fins) *
      tailHold(shape.tail) *
      (80 / shape.lengthIn),
    0.35,
    1.6,
  );
  const hold = clamp(tailHold(shape.tail) * (shape.fins === "quad" || shape.fins === "thruster" ? 1.08 : 0.95), 0.7, 1.3);
  const chopScore = clamp(0.45 + massKg * 0.08 + shape.railFullness * 0.2 - (shape.bottom === "channels" ? chop * 0.25 : 0), 0.3, 1.3);
  const planingSpeed = clamp(3.4 / glide, 2.1, 5.4);
  const paddleSpeed = clamp(1.15 * areaFactor * (volumeM3 / Math.max(0.03, displacedNeeded)) * (1000 / rho) * 1.15, 0.55, 1.7);
  const catchEase = clamp(paddleSpeed * areaFactor * (1.15 - sinkPaddleM), 0.4, 1.6);
  const pearlRisk = clamp(0.25 + (1.1 - shape.rockerNoseIn / 5) * 0.4 + (shape.tail === "pin" ? -0.05 : 0.05), 0.1, 0.9);

  return {
    lengthM,
    widthM,
    thicknessM,
    volumeM3,
    massKg,
    areaM2,
    buoyancyN,
    sinkPaddleM,
    paddleSpeed,
    planingSpeed,
    glide,
    drag,
    turnRate,
    hold,
    chop: chopScore,
    pearlRisk,
    catchEase,
  };
}

export function cloneBoard(shape: BoardShape): BoardShape {
  return { ...shape };
}
