export const G = 9.80665;
export const RHO_FRESH = 1000;
export const RHO_SALT = 1025;
export const RHO_COLD_FRESH = 999.8;

export function waterDensity(track: "lake" | "ocean", waterTempC: number | null): number {
  if (track === "ocean") {
    const t = waterTempC ?? 14;
    return RHO_SALT - 0.15 * (t - 10);
  }
  const t = waterTempC ?? 4;
  // Fresh water density peaks near 4 C.
  return 999.84 + 0.067 * (4 - t) - 0.008 * (t - 4) * (t - 4);
}

export function degToRad(d: number): number {
  return (d * Math.PI) / 180;
}

export function radToDeg(r: number): number {
  return (r * 180) / Math.PI;
}

export function wrapDeg(d: number): number {
  return ((d % 360) + 360) % 360;
}

export function angDiffDeg(a: number, b: number): number {
  let d = wrapDeg(a) - wrapDeg(b);
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

/** Meteorological FROM direction to a unit travel vector in X=east, Z=south. */
export function fromDirToTravel(fromDeg: number): { x: number; z: number } {
  const to = degToRad(fromDeg + 180);
  return { x: Math.sin(to), z: -Math.cos(to) };
}

export function travelToFromDir(x: number, z: number): number {
  const toDeg = radToDeg(Math.atan2(x, -z));
  return wrapDeg(toDeg + 180);
}

export function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function saturate(v: number): number {
  return clamp(v, 0, 1);
}
