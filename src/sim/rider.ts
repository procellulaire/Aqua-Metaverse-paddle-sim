import { clamp, fromDirToTravel, lerp } from "../physics/constants";
import type { BoardHydro } from "../physics/board";
import { sampleSurface, type DepthField, type WaveField } from "../physics/waves";

export type RideMode = "paddle" | "ride" | "wipeout";

export type RiderState = {
  x: number;
  z: number;
  heading: number;
  speed: number;
  mode: RideMode;
  wipeTimer: number;
  lastScore: number;
};

export type InputState = {
  paddle: boolean;
  left: boolean;
  right: boolean;
  takeoff: boolean;
  brake: boolean;
  throttle: number;
  steer: number;
};

export type DriveAssist = {
  thrustN: number;
  yawNm: number;
  massKg: number;
  catchNeed?: number;
};

export function createRider(x: number, z: number, heading: number): RiderState {
  return { x, z, heading, speed: 0.4, mode: "paddle", wipeTimer: 0, lastScore: 0 };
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
  assist: DriveAssist = { thrustN: 0, yawNm: 0, massKg: 90 },
): RiderState {
  const next = { ...rider };
  const surf = sampleSurface(waves, depth, next.x, next.z, t);
  if (surf.depth < 0.15) {
    next.speed *= 0.8;
    next.mode = "paddle";
  }

  if (next.mode === "wipeout") {
    next.wipeTimer -= dt;
    next.speed = lerp(next.speed, 0.3, 0.08);
    if (next.wipeTimer <= 0) next.mode = "paddle";
    const travel = fromDirToTravel(swellFromDeg);
    next.x += travel.x * 1.2 * dt;
    next.z += travel.z * 1.2 * dt;
    return next;
  }

  const turn = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  const hx = Math.sin(next.heading);
  const hz = -Math.cos(next.heading);

  if (next.mode === "paddle") {
    next.heading += turn * 1.6 * dt + (assist.yawNm / Math.max(40, assist.massKg)) * 0.08 * dt;
    const paddle = input.paddle ? hydro.paddleSpeed * 1.7 : 0.35;
    const thrustAccel = assist.thrustN / Math.max(40, assist.massKg);
    const drag = hydro.drag * next.speed * next.speed;
    next.speed += (thrustAccel - drag * 0.35) * dt;
    next.speed = lerp(next.speed, Math.max(paddle, next.speed), 0.12);
    next.speed = clamp(next.speed, 0.2, 9);
    next.x += Math.sin(next.heading) * next.speed * dt + surf.vx * 0.25 * dt;
    next.z += -Math.cos(next.heading) * next.speed * dt + surf.vz * 0.25 * dt;

    const face = Math.hypot(surf.dx, surf.dz);
    const downX = -surf.dx;
    const downZ = -surf.dz;
    const align = (Math.sin(next.heading) * downX + -Math.cos(next.heading) * downZ) / Math.max(0.001, face);
    const need = assist.catchNeed ?? 0.9;
    const speedReady = next.speed >= Math.max(0.9, need * 0.9);
    const driveCatch = input.throttle > 0.2 && speedReady && face > 0.02;
    const paddleCatch = input.paddle && align > 0.02 && speedReady && surf.height > 0.015 && face > 0.03;
    const canCatch = input.takeoff ? face > 0.02 : driveCatch || paddleCatch;
    if (canCatch && hydro.catchEase > 0.32) {
      next.mode = "ride";
      next.speed = Math.max(next.speed, hydro.planingSpeed * 0.85);
    }
    return next;
  }

  // Riding
  next.heading += turn * hydro.turnRate * 2.1 * dt * clamp(next.speed / 4, 0.4, 1.4);
  next.heading += (assist.yawNm / Math.max(40, assist.massKg)) * 0.1 * dt;
  const slope = Math.hypot(surf.dx, surf.dz);
  const gDown = 9.81 * slope * 0.55 * (1.05 - hydro.pearlRisk * 0.15);
  const drag = hydro.drag * next.speed * next.speed * (1.1 - hydro.chop * 0.15);
  const thrustAccel = assist.thrustN / Math.max(40, assist.massKg);
  const drive = gDown + surf.vy * 0.15 + thrustAccel;
  next.speed += (drive - drag) * dt;
  if (input.brake) next.speed *= 0.96;
  next.speed = clamp(next.speed, 0.4, 8 + hydro.glide * 6);

  const rideHx = Math.sin(next.heading);
  const rideHz = -Math.cos(next.heading);
  next.x += rideHx * next.speed * dt + surf.vx * 0.4 * dt;
  next.z += rideHz * next.speed * dt + surf.vz * 0.4 * dt;

  const faceAlign = slope > 0.02 ? (rideHx * -surf.dx + rideHz * -surf.dz) / slope : 0;
  if (surf.foam > 0.82 && next.speed < hydro.planingSpeed * 0.7) {
    next.mode = "wipeout";
    next.wipeTimer = 1.6;
  } else if (slope > 0.55 && hydro.pearlRisk > 0.55 && faceAlign > 0.7 && next.speed > 6) {
    next.mode = "wipeout";
    next.wipeTimer = 1.8;
  } else if (next.speed < 1.3 && slope < 0.05) {
    next.mode = "paddle";
  }

  next.lastScore = next.speed * hydro.glide;
  void hx;
  void hz;
  return next;
}
