import { G, clamp, fromDirToTravel } from "./constants";

export type WaveComponent = {
  amp: number;
  omega: number;
  k: number;
  dirX: number;
  dirZ: number;
  phase: number;
  steep: number;
};

export type SpectrumInput = {
  track: "lake" | "ocean";
  hs: number;
  tp: number;
  fromDeg: number;
  windSeaHs?: number | null;
  windSeaTp?: number | null;
  windSeaFrom?: number | null;
  swellHs?: number | null;
  swellTp?: number | null;
  swellFrom?: number | null;
  swell2Hs?: number | null;
  swell2Tp?: number | null;
  swell2From?: number | null;
  windMs?: number | null;
  windFromDeg?: number | null;
  seed?: number;
};

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function jonswap(f: number, fp: number, alpha: number, gamma: number): number {
  if (f <= 0) return 0;
  const sigma = f <= fp ? 0.07 : 0.09;
  const r = Math.exp(-((f - fp) ** 2) / (2 * sigma * sigma * fp * fp));
  const pm = alpha * G * G * Math.pow(2 * Math.PI, -4) * Math.pow(f, -5) * Math.exp(-1.25 * Math.pow(fp / f, 4));
  return pm * Math.pow(gamma, r);
}

function gaussianSpread(deltaDeg: number, spreadDeg: number): number {
  const s = Math.max(4, spreadDeg);
  return Math.exp(-0.5 * (deltaDeg / s) ** 2);
}

function addPartition(
  out: WaveComponent[],
  rng: () => number,
  hs: number,
  tp: number,
  fromDeg: number,
  opts: { gamma: number; spread: number; fMin: number; fMax: number; nFreq: number; nDir: number; steep: number },
): void {
  if (hs < 0.02 || tp < 1.2) return;
  const fp = 1 / tp;
  const freqs: number[] = [];
  for (let i = 0; i < opts.nFreq; i++) {
    const t = opts.nFreq === 1 ? 0.5 : i / (opts.nFreq - 1);
    freqs.push(opts.fMin + (opts.fMax - opts.fMin) * t);
  }
  const df = (opts.fMax - opts.fMin) / Math.max(1, opts.nFreq - 1);
  const dirs: number[] = [];
  for (let j = 0; j < opts.nDir; j++) {
    const span = opts.spread * 2.4;
    dirs.push(fromDeg - span + (2 * span * j) / Math.max(1, opts.nDir - 1));
  }
  const dDir = ((dirs[dirs.length - 1] - dirs[0]) * Math.PI) / 180 / Math.max(1, opts.nDir - 1);

  let m0 = 0;
  const bins: { f: number; dir: number; s: number }[] = [];
  for (const f of freqs) {
    const Sf = jonswap(f, fp, 0.0081, opts.gamma);
    for (const dir of dirs) {
      const D = gaussianSpread(dir - fromDeg, opts.spread);
      const s = Sf * D;
      bins.push({ f, dir, s });
      m0 += s * df * dDir;
    }
  }
  const scale = m0 > 1e-9 ? (hs * hs) / 16 / m0 : 0;
  for (const b of bins) {
    const energy = b.s * scale * df * dDir;
    const amp = Math.sqrt(Math.max(0, 2 * energy));
    if (amp < 0.002) continue;
    const omega = 2 * Math.PI * b.f;
    const k = (omega * omega) / G;
    const travel = fromDirToTravel(b.dir);
    out.push({
      amp,
      omega,
      k,
      dirX: travel.x,
      dirZ: travel.z,
      phase: rng() * Math.PI * 2,
      steep: opts.steep,
    });
  }
}

function normalizeHs(waves: WaveComponent[], hs: number): void {
  let m0 = 0;
  for (const w of waves) m0 += 0.5 * w.amp * w.amp;
  const target = (hs * hs) / 16;
  if (m0 < 1e-10) return;
  const s = Math.sqrt(target / m0);
  for (const w of waves) w.amp *= s;
}

export function buildSpectrum(input: SpectrumInput): WaveComponent[] {
  const rng = mulberry32(input.seed ?? 1337);
  const waves: WaveComponent[] = [];
  const hs = Math.max(0.02, input.hs);
  const tp = clamp(input.tp || 4, 1.6, 22);

  if (input.track === "lake") {
    addPartition(waves, rng, hs, tp, input.fromDeg, {
      gamma: 5.0,
      spread: 18,
      fMin: 1 / Math.max(8.5, tp * 1.8),
      fMax: Math.min(0.85, 1 / Math.max(1.8, tp * 0.45)),
      nFreq: 7,
      nDir: 3,
      steep: 0.72,
    });
    const windMs = input.windMs ?? 6;
    if (windMs > 3) {
      const chopHs = clamp(0.012 * windMs * windMs * 0.08, 0.03, 0.35);
      const chopTp = clamp(1.1 + windMs * 0.08, 1.6, 3.2);
      addPartition(waves, rng, chopHs, chopTp, input.windFromDeg ?? input.fromDeg, {
        gamma: 3.3,
        spread: 28,
        fMin: 0.28,
        fMax: 0.85,
        nFreq: 4,
        nDir: 3,
        steep: 0.85,
      });
    }
  } else {
    const swellHs = input.swellHs && input.swellHs > 0.05 ? input.swellHs : hs * 0.78;
    const swellTp = input.swellTp && input.swellTp > 4 ? input.swellTp : Math.max(tp, 10);
    const swellFrom = input.swellFrom ?? input.fromDeg;
    addPartition(waves, rng, swellHs, swellTp, swellFrom, {
      gamma: 2.2,
      spread: 8,
      fMin: 1 / (swellTp * 1.45),
      fMax: 1 / Math.max(6, swellTp * 0.7),
      nFreq: 6,
      nDir: 3,
      steep: 0.45,
    });
    if (input.swell2Hs && input.swell2Hs > 0.08 && input.swell2Tp) {
      addPartition(waves, rng, input.swell2Hs, input.swell2Tp, input.swell2From ?? swellFrom, {
        gamma: 2.0,
        spread: 10,
        fMin: 1 / (input.swell2Tp * 1.4),
        fMax: 1 / Math.max(6, input.swell2Tp * 0.7),
        nFreq: 4,
        nDir: 2,
        steep: 0.42,
      });
    }
    const wwHs = input.windSeaHs && input.windSeaHs > 0.05 ? input.windSeaHs : hs * 0.35;
    const wwTp = input.windSeaTp && input.windSeaTp > 2 ? input.windSeaTp : 6;
    addPartition(waves, rng, wwHs, wwTp, input.windSeaFrom ?? input.windFromDeg ?? input.fromDeg, {
      gamma: 3.3,
      spread: 22,
      fMin: 1 / Math.max(9, wwTp * 1.6),
      fMax: Math.min(0.7, 1 / Math.max(2.4, wwTp * 0.5)),
      nFreq: 5,
      nDir: 3,
      steep: 0.7,
    });
  }

  waves.sort((a, b) => b.amp - a.amp);
  const trimmed = waves.slice(0, 24);
  normalizeHs(trimmed, hs);
  return trimmed;
}

export function significantHeight(waves: WaveComponent[]): number {
  let m0 = 0;
  for (const w of waves) m0 += 0.5 * w.amp * w.amp;
  return 4 * Math.sqrt(Math.max(0, m0));
}

export function finiteDepthK(omega: number, depth: number): number {
  const h = Math.max(0.12, depth);
  let k = (omega * omega) / G;
  for (let i = 0; i < 8; i++) {
    const th = Math.tanh(k * h);
    const f = G * k * th - omega * omega;
    const df = G * th + G * k * h * (1 - th * th);
    k -= f / Math.max(1e-6, df);
    if (k < 1e-5) k = 1e-5;
  }
  return k;
}

