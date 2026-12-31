import { assetUrl } from "../assetUrl";
import { clamp, lerp } from "../physics/constants";
import type { DepthField } from "../physics/waves";
import type { Spot } from "../spots";

export type BathyGrid = {
  id: string;
  source: string;
  lat0: number;
  lng0: number;
  halfDeg: number;
  n: number;
  lats: number[];
  lngs: number[];
  elevationMsl: Array<number | null>;
  min: number;
  max: number;
};

export type TerrainModel = DepthField & {
  sizeM: number;
  resolution: number;
  heights: Float32Array;
  depths: Float32Array;
  source: string;
  waterLevelMsl: number;
  sampleHeight: (x: number, z: number) => number;
};

function metersPerDeg(lat: number): { lat: number; lng: number } {
  return { lat: 111320, lng: 111320 * Math.cos((lat * Math.PI) / 180) };
}

function bilinear(grid: Float32Array, n: number, u: number, v: number): number {
  const x = clamp(u, 0, n - 1.001);
  const z = clamp(v, 0, n - 1.001);
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const tx = x - x0;
  const tz = z - z0;
  const i00 = z0 * n + x0;
  const i10 = z0 * n + x0 + 1;
  const i01 = (z0 + 1) * n + x0;
  const i11 = (z0 + 1) * n + x0 + 1;
  const a = lerp(grid[i00], grid[i10], tx);
  const b = lerp(grid[i01], grid[i11], tx);
  return lerp(a, b, tz);
}

export function proceduralGrid(spot: Spot): BathyGrid {
  const n = 25;
  const half = 0.028;
  const lats: number[] = [];
  const lngs: number[] = [];
  const elevationMsl: number[] = [];
  for (let i = 0; i < n; i++) lats.push(spot.lat - half + (2 * half * i) / (n - 1));
  for (let j = 0; j < n; j++) lngs.push(spot.lng - half + (2 * half * j) / (n - 1));
  const face = ((spot.beachFacingDeg + 180) * Math.PI) / 180;
  const shoreNx = Math.sin(face);
  const shoreNz = -Math.cos(face);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = (lngs[j] - spot.lng) * 80000;
      const z = -(lats[i] - spot.lat) * 111000;
      const along = x * shoreNx + z * shoreNz;
      const elev = spot.waterLevelMsl + along * 0.012 + Math.sin(x * 0.01) * 0.6;
      elevationMsl.push(elev);
    }
  }
  return {
    id: spot.id,
    source: "procedural fallback",
    lat0: spot.lat,
    lng0: spot.lng,
    halfDeg: half,
    n,
    lats,
    lngs,
    elevationMsl,
    min: Math.min(...elevationMsl),
    max: Math.max(...elevationMsl),
  };
}

export async function loadBathy(spot: Spot): Promise<BathyGrid> {
  try {
    const res = await fetch(assetUrl(spot.bathyUrl));
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as BathyGrid;
  } catch {
    return proceduralGrid(spot);
  }
}

function sampleGridElevation(grid: BathyGrid, lat: number, lng: number): number {
  const n = grid.n;
  const u = ((lng - grid.lngs[0]) / (grid.lngs[n - 1] - grid.lngs[0])) * (n - 1);
  const v = ((lat - grid.lats[0]) / (grid.lats[n - 1] - grid.lats[0])) * (n - 1);
  const tmp = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) tmp[i] = grid.elevationMsl[i] ?? grid.lat0;
  return bilinear(tmp, n, u, v);
}

export function buildTerrain(spot: Spot, grid: BathyGrid, resolution = 160, sizeM = 1400): TerrainModel {
  const heights = new Float32Array(resolution * resolution);
  const depths = new Float32Array(resolution * resolution);
  const m = metersPerDeg(spot.lat);
  const half = sizeM / 2;

  for (let iz = 0; iz < resolution; iz++) {
    for (let ix = 0; ix < resolution; ix++) {
      const x = -half + (ix / (resolution - 1)) * sizeM;
      const z = -half + (iz / (resolution - 1)) * sizeM;
      const lat = spot.lat - z / m.lat;
      const lng = spot.lng + x / m.lng;
      let elev = sampleGridElevation(grid, lat, lng);
      if (!Number.isFinite(elev)) elev = spot.waterLevelMsl - 4;
      heights[iz * resolution + ix] = elev;
    }
  }

  // Reconstruct a surf-zone slope: GEBCO is ~450 m and cannot resolve bars.
  const shore: { x: number; z: number }[] = [];
  for (let iz = 1; iz < resolution - 1; iz++) {
    for (let ix = 1; ix < resolution - 1; ix++) {
      const e = heights[iz * resolution + ix];
      const e2 = heights[iz * resolution + ix + 1];
      if ((e - spot.waterLevelMsl) * (e2 - spot.waterLevelMsl) <= 0) {
        const x = -half + (ix / (resolution - 1)) * sizeM;
        const z = -half + (iz / (resolution - 1)) * sizeM;
        shore.push({ x, z });
      }
    }
  }

  for (let iz = 0; iz < resolution; iz++) {
    for (let ix = 0; ix < resolution; ix++) {
      const idx = iz * resolution + ix;
      const x = -half + (ix / (resolution - 1)) * sizeM;
      const z = -half + (iz / (resolution - 1)) * sizeM;
      let elev = heights[idx];
      let nearest = 1e9;
      for (const p of shore) {
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < nearest) nearest = d;
      }
      const waterSide = elev < spot.waterLevelMsl;
      if (shore.length > 8 && nearest < 180) {
        if (waterSide) {
          const shelf = spot.track === "lake" ? 0.028 : 0.045;
          const bar = spot.track === "lake" ? 0.35 * Math.sin(nearest * 0.09) : 0.15 * Math.sin(nearest * 0.05);
          const target = spot.waterLevelMsl - nearest * shelf + bar;
          const w = clamp(1 - nearest / 180, 0, 1);
          elev = lerp(elev, target, 0.55 * w);
        } else {
          const beach = spot.waterLevelMsl + nearest * (spot.track === "lake" ? 0.03 : 0.05);
          const w = clamp(1 - nearest / 120, 0, 1);
          elev = lerp(elev, beach, 0.4 * w);
        }
      }
      heights[idx] = elev;
      depths[idx] = Math.max(0, spot.waterLevelMsl - elev);
    }
  }

  const sampleHeight = (x: number, z: number) => {
    const u = ((x + half) / sizeM) * (resolution - 1);
    const v = ((z + half) / sizeM) * (resolution - 1);
    return bilinear(heights, resolution, u, v);
  };
  const sampleDepth = (x: number, z: number) => {
    const u = ((x + half) / sizeM) * (resolution - 1);
    const v = ((z + half) / sizeM) * (resolution - 1);
    return bilinear(depths, resolution, u, v);
  };
  const sampleGrad = (x: number, z: number) => {
    const e = 8;
    return {
      dx: (sampleDepth(x + e, z) - sampleDepth(x - e, z)) / (2 * e),
      dz: (sampleDepth(x, z + e) - sampleDepth(x, z - e)) / (2 * e),
    };
  };

  return {
    sizeM,
    resolution,
    heights,
    depths,
    source: grid.source,
    waterLevelMsl: spot.waterLevelMsl,
    sampleDepth,
    sampleGrad,
    sampleHeight,
  };
}

export function findLineup(terrain: TerrainModel, spot: Spot): { x: number; z: number } {
  const face = (spot.beachFacingDeg * Math.PI) / 180;
  const ox = Math.sin(face);
  const oz = -Math.cos(face);
  let best = { x: ox * 90, z: oz * 90, score: -1e9 };
  const half = terrain.sizeM / 2;
  const margin = 260;
  for (let z = -half + margin; z <= half - margin; z += 16) {
    for (let x = -half + margin; x <= half - margin; x += 16) {
      const d = terrain.sampleDepth(x, z);
      if (d < 1.4 || d > 7.5) continue;
      const shore = terrain.sampleDepth(x - ox * 24, z - oz * 24);
      const offshore = terrain.sampleDepth(x + ox * 24, z + oz * 24);
      const nearShore = shore < d ? 1 : 0;
      const opensOut = offshore >= d - 0.4 ? 1 : 0;
      const align = (x * ox + z * oz) / Math.max(40, Math.hypot(x, z));
      const score = nearShore * 3 + opensOut * 2 + align * 2 - Math.abs(d - 2.8) - Math.hypot(x, z) * 0.002;
      if (score > best.score) best = { x, z, score };
    }
  }
  return { x: best.x, z: best.z };
}
