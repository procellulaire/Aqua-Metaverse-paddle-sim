import { clamp, fromDirToTravel, lerp } from "../physics/constants";
import type { BoardHydro } from "../physics/board";
import { sampleSurface, type DepthField, type SurfaceSample, type WaveField } from "../physics/waves";

export type RideMode = "paddle" | "ride" | "wipeout";
export type RideMove =
  | "idle"
  | "paddle"
  | "pop-up"
  | "trim"
  | "bottom turn"
  | "cutback"
  | "pump"
  | "stall"
  | "duck dive"
  | "wipeout";

export type RiderState = {
  x: number;
  z: number;
  heading: number;
  speed: number;
  mode: RideMode;
  wipeTimer: number;
  lastScore: number;
  move: RideMove;
  duckTimer: number;
};

export type InputState = {
  paddle: boolean;
  left: boolean;
  right: boolean;
  takeoff: boolean;
  brake: boolean;
  throttle: number;
  steer: number;
  pump?: boolean;
  duck?: boolean;
  cutback?: boolean;
  assist?: boolean;
  strokePulse?: number;
};

export type DriveAssist = {
  thrustN: number;
  yawNm: number;
  massKg: number;
  catchNeed?: number;
};

export function createRider(x: number, z: number, heading: number): RiderState {
  return { x, z, heading, speed: 0.4, mode: "paddle", wipeTimer: 0, lastScore: 0, move: "idle", duckTimer: 0 };
}

function headingVector(heading: number): { x: number; z: number } {
  return { x: Math.sin(heading), z: -Math.cos(heading) };
}

function faceAlign(heading: number, surf: SurfaceSample): number {
  const slope = Math.hypot(surf.dx, surf.dz);
  if (slope < 0.012) return 0;
  const h = headingVector(heading);
  return (h.x * -surf.dx + h.z * -surf.dz) / slope;
}

function nudgeHeading(heading: number, targetX: number, targetZ: number, amount: number): number {
  const target = Math.atan2(targetX, -targetZ);
  let delta = target - heading;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return heading + delta * amount;
}

export function coachHint(rider: RiderState, surf: SurfaceSample, assist: boolean, touch = false): string {
  if (rider.mode === "wipeout") return "Wipeout. You come back up paddling.";
  if (rider.mode === "ride") {
    if (surf.foam > 0.55) {
      return touch ? "Whitewater ahead. Trim with Left and Right, or Stall." : "Whitewater ahead. Trim with A and D, or stall with S.";
    }
    return touch
      ? "Ride the face. Left/Right turn, Pump, Cutback, Stall."
      : "Ride the face. A and D turn, Shift pumps, Q cuts back, S stalls.";
  }
  if (surf.foam > 0.45) return touch ? "Hold Duck to pass under the whitewater." : "Hold Ctrl to duck dive under the whitewater.";
  const slope = Math.hypot(surf.dx, surf.dz);
  if (slope > 0.025) {
    return touch
      ? "Wave is lifting. Tap Paddle, then Pop up."
      : "Wave is lifting. Space, click, or W to paddle, then pop up.";
  }
  if (touch) return assist ? "Tap Paddle to stroke. Drag the water to look." : "Tap Paddle to stroke, then Pop up when the face stands up.";
  return assist ? "Space or click to paddle. Mouse looks around. V changes the view." : "Paddle with Space, click, or W. Pop up when the face stands up.";
}

export function stepRider(
  rider: RiderState,
  input: InputState,
  hydro: BoardHydro,
  waves: WaveField,
  depth: DepthField,
  t: number,
  dt: number,
  swellFromDeg: number,
  assistDrive: DriveAssist = { thrustN: 0, yawNm: 0, massKg: 90 },
): RiderState {
  const next = { ...rider };
  const assist = input.assist !== false;
  const surf = sampleSurface(waves, depth, next.x, next.z, t);
  next.duckTimer = Math.max(0, next.duckTimer - dt);
  if (input.duck) next.duckTimer = 0.7;

  if (surf.depth < 0.15) {
    next.speed *= 0.8;
    next.mode = "paddle";
    next.move = "idle";
  }

  if (next.mode === "wipeout") {
    next.wipeTimer -= dt;
    next.speed = lerp(next.speed, 0.3, 0.08);
    next.move = "wipeout";
    if (next.wipeTimer <= 0) {
      next.mode = "paddle";
      next.move = "idle";
    }
    const travel = fromDirToTravel(swellFromDeg);
    next.x += travel.x * 1.2 * dt;
    next.z += travel.z * 1.2 * dt;
    return next;
  }

  const turn = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  const slope = Math.hypot(surf.dx, surf.dz);

  if (next.mode === "paddle") {
    const turnRate = input.duck ? 0.7 : 1.7;
    next.heading += turn * turnRate * dt + (assistDrive.yawNm / Math.max(40, assistDrive.massKg)) * 0.08 * dt;
    if (assist && slope > 0.02) {
      next.heading = nudgeHeading(next.heading, -surf.dx, -surf.dz, 0.045);
    }
    const pulse = input.strokePulse ?? (input.paddle ? 1 : 0);
    const paddle = pulse > 0 ? hydro.paddleSpeed * pulse * (input.duck ? 0.7 : assist ? 2.15 : 1.7) : 0.28;
    const thrustAccel = assistDrive.thrustN / Math.max(40, assistDrive.massKg);
    const drag = hydro.drag * next.speed * next.speed;
    next.speed += (thrustAccel - drag * 0.35) * dt;
    next.speed = lerp(next.speed, Math.max(paddle, next.speed), pulse > 0.4 ? 0.18 : 0.08);
    next.speed = clamp(next.speed, 0.2, 9);
    const h = headingVector(next.heading);
    next.x += h.x * next.speed * dt + surf.vx * 0.25 * dt;
    next.z += h.z * next.speed * dt + surf.vz * 0.25 * dt;

    const align = faceAlign(next.heading, surf);
    const need = assistDrive.catchNeed ?? 0.9;
    const speedGate = assist ? Math.max(0.7, need * 0.52) : Math.max(0.9, need * 0.9);
    const speedReady = next.speed >= speedGate;
    const faceNeed = assist ? 0.016 : 0.03;
    const alignNeed = assist ? -0.2 : 0.02;
    const driveCatch = input.throttle > 0.2 && speedReady && slope > 0.02;
    const stroking = input.paddle || (input.strokePulse ?? 0) > 0.2;
    const paddleCatch = stroking && align > alignNeed && speedReady && surf.height > 0.01 && slope > faceNeed;
    const popup = input.takeoff && slope > (assist ? 0.012 : 0.02) && (assist || speedReady);
    const autoCatch = assist && paddleCatch && align > 0.15 && next.speed >= need * 0.85;
    const canCatch = popup || driveCatch || paddleCatch || autoCatch;
    next.move = input.duck ? "duck dive" : stroking ? "paddle" : "idle";
    if (canCatch && hydro.catchEase > 0.28) {
      next.mode = "ride";
      next.move = "pop-up";
      next.speed = Math.max(next.speed, hydro.planingSpeed * (assist ? 0.8 : 0.85));
    } else if (!assist && surf.foam > 0.78 && !input.duck && next.duckTimer <= 0) {
      next.mode = "wipeout";
      next.wipeTimer = 1.2;
      next.move = "wipeout";
    }
    return next;
  }

  const cut = input.cutback ? (turn === 0 ? 1 : turn) : turn;
  const turnBoost = input.cutback ? 1.7 : slope > 0.12 ? 1.25 : 1;
  next.heading += cut * hydro.turnRate * 2.1 * turnBoost * dt * clamp(next.speed / 4, 0.4, 1.4);
  next.heading += (assistDrive.yawNm / Math.max(40, assistDrive.massKg)) * 0.1 * dt;
  if (assist) {
    const align = faceAlign(next.heading, surf);
    if (align < 0.05 && slope > 0.04) next.heading = nudgeHeading(next.heading, -surf.dx, -surf.dz, 0.03);
  }

  const gDown = 9.81 * slope * 0.55 * (1.05 - hydro.pearlRisk * 0.15);
  const drag = hydro.drag * next.speed * next.speed * (1.1 - hydro.chop * 0.15);
  const thrustAccel = assistDrive.thrustN / Math.max(40, assistDrive.massKg);
  const pumping = Boolean(input.pump) && slope > 0.03;
  const pumpDrive = pumping ? 1.8 + slope * 4 : 0;
  const drive = gDown + surf.vy * 0.15 + thrustAccel + pumpDrive;
  next.speed += (drive - drag) * dt;
  if (input.brake) next.speed *= assist ? 0.97 : 0.955;
  next.speed = clamp(next.speed, 0.4, 8 + hydro.glide * 6);

  const ride = headingVector(next.heading);
  next.x += ride.x * next.speed * dt + surf.vx * 0.4 * dt;
  next.z += ride.z * next.speed * dt + surf.vz * 0.4 * dt;

  const align = faceAlign(next.heading, surf);
  const foamLimit = assist ? 0.9 : 0.82;
  if (surf.foam > foamLimit && next.speed < hydro.planingSpeed * 0.7 && next.duckTimer <= 0) {
    next.mode = "wipeout";
    next.wipeTimer = 1.6;
    next.move = "wipeout";
  } else if (slope > 0.55 && hydro.pearlRisk > 0.55 && align > 0.7 && next.speed > 6 && !assist) {
    next.mode = "wipeout";
    next.wipeTimer = 1.8;
    next.move = "wipeout";
  } else if (next.speed < 1.3 && slope < 0.05) {
    next.mode = "paddle";
    next.move = "idle";
  } else if (input.cutback) next.move = "cutback";
  else if (pumping) next.move = "pump";
  else if (input.brake) next.move = "stall";
  else if (turn !== 0 && slope > 0.1) next.move = "bottom turn";
  else if (turn !== 0) next.move = "trim";
  else next.move = "trim";

  next.lastScore = next.speed * hydro.glide;
  return next;
}
