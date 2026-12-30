import { G, clamp, fromDirToTravel } from "./constants";
import { finiteDepthK, type WaveComponent } from "./spectrum";

export type SurfaceSample = {
  height: number;
  dx: number;
  dz: number;
  vx: number;
  vy: number;
  vz: number;
  foam: number;
  depth: number;
};

export type DepthField = {
  sampleDepth: (x: number, z: number) => number;
  sampleGrad: (x: number, z: number) => { dx: number; dz: number };
};

export type ScenarioKind = "none" | "tsunami" | "rogue";

export type WaveField = {
  waves: WaveComponent[];
  scenario: ScenarioKind;
  tsunamiAmp: number;
  tsunamiPeriod: number;
  tsunamiFromDeg: number;
  rogueAmp: number;
  roguePeriod: number;
  rogueFromDeg: number;
};

function shoalAndRefract(
  wave: WaveComponent,
  x: number,
  z: number,
  depth: number,
  field: DepthField,
): { amp: number; k: number; dirX: number; dirZ: number; steep: number } {
  const h = Math.max(0.18, depth);
  const k = finiteDepthK(wave.omega, h);
  const c0 = wave.omega / Math.max(1e-4, wave.k);
  const c = wave.omega / Math.max(1e-4, k);
  const ks = Math.sqrt(clamp(c0 / Math.max(0.2, c), 0.35, 6));
  let amp = wave.amp * clamp(ks, 0.55, 2.6);
  const breakAmp = 0.39 * h;
  if (amp > breakAmp) amp = breakAmp;

  const grad = field.sampleGrad(x, z);
  const glen = Math.hypot(grad.dx, grad.dz);
  let dirX = wave.dirX;
  let dirZ = wave.dirZ;
  if (glen > 0.002 && h < 18) {
    // Depth increases offshore; waves refract toward the shore normal (-grad).
    const nx = -grad.dx / glen;
    const nz = -grad.dz / glen;
    const shallow = clamp(1 - h / 18, 0, 1);
    const blend = 0.18 + 0.55 * shallow;
    dirX = dirX * (1 - blend) + nx * blend;
    dirZ = dirZ * (1 - blend) + nz * blend;
    const n = Math.hypot(dirX, dirZ) || 1;
    dirX /= n;
    dirZ /= n;
  }
  const steep = wave.steep * clamp(1 + (ks - 1) * 0.35, 0.4, 1.15);
  return { amp, k, dirX, dirZ, steep };
}

function addGerstner(
  sample: SurfaceSample,
  amp: number,
  k: number,
  omega: number,
  dirX: number,
  dirZ: number,
  phase0: number,
  steep: number,
  x: number,
  z: number,
  t: number,
): void {
  const phase = k * (dirX * x + dirZ * z) - omega * t + phase0;
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const q = clamp(steep / Math.max(0.15, k * amp * 8), 0.05, 1);
  sample.height += amp * s;
  sample.dx += dirX * k * amp * c;
  sample.dz += dirZ * k * amp * c;
  sample.vx += -q * amp * omega * dirX * s;
  sample.vz += -q * amp * omega * dirZ * s;
  sample.vy += amp * omega * c;
}

export function sampleSurface(
  field: WaveField,
  depthField: DepthField,
  x: number,
  z: number,
  t: number,
): SurfaceSample {
  const depth = depthField.sampleDepth(x, z);
  const sample: SurfaceSample = { height: 0, dx: 0, dz: 0, vx: 0, vy: 0, vz: 0, foam: 0, depth };
  if (depth <= 0.02) {
    sample.height = 0;
    return sample;
  }

  for (const wave of field.waves) {
    const sh = shoalAndRefract(wave, x, z, depth, depthField);
    addGerstner(sample, sh.amp, sh.k, wave.omega, sh.dirX, sh.dirZ, wave.phase, sh.steep, x, z, t);
  }

  if (field.scenario === "tsunami" && field.tsunamiAmp > 0) {
    const travel = fromDirToTravel(field.tsunamiFromDeg);
    const omega = (2 * Math.PI) / field.tsunamiPeriod;
    const k = finiteDepthK(omega, Math.max(depth, 1));
    const amp = Math.min(field.tsunamiAmp * Math.sqrt(8 / Math.max(depth, 1)), field.tsunamiAmp * 3.2);
    addGerstner(sample, amp, k, omega, travel.x, travel.z, 0.4, 0.25, x, z, t);
  }

  if (field.scenario === "rogue" && field.rogueAmp > 0) {
    const travel = fromDirToTravel(field.rogueFromDeg);
    const omega = (2 * Math.PI) / field.roguePeriod;
    const k = finiteDepthK(omega, Math.max(depth, 0.4));
    const envX = x * 0.012 + z * 0.004;
    const roguePhase = ((t * 0.15 + envX) % 18) - 9;
    const env = Math.exp(-(roguePhase * roguePhase) / 6);
    addGerstner(sample, field.rogueAmp * env, k, omega, travel.x, travel.z, 1.1, 0.9, x, z, t);
  }

  const slope = Math.hypot(sample.dx, sample.dz);
  const localH = Math.abs(sample.height) * 2;
  const breakIndex = localH / Math.max(0.2, depth);
  sample.foam = clamp((breakIndex - 0.55) / 0.35, 0, 1) * clamp((slope - 0.12) / 0.35, 0, 1);
  if (depth < 1.4) sample.foam = Math.max(sample.foam, clamp((1.4 - depth) / 1.4, 0, 1) * 0.45);
  return sample;
}

export function emptyWaveField(): WaveField {
  return {
    waves: [],
    scenario: "none",
    tsunamiAmp: 0,
    tsunamiPeriod: 900,
    tsunamiFromDeg: 180,
    rogueAmp: 0,
    roguePeriod: 12,
    rogueFromDeg: 270,
  };
}

export { G };
