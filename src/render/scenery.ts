import * as THREE from "three";
import type { Spot } from "../spots";
import type { TerrainModel } from "../terrain/bathymetry";
import { rockTexture, sandTexture } from "./textures";

export type SpotLook = {
  sand: string;
  sandFleck: string;
  rock: string;
  inland: string;
  waterDeep: number;
  waterShallow: number;
  cliff: boolean;
  dunes: boolean;
  trees: boolean;
  landmark: "none" | "lighthouse" | "headland" | "valley";
};

export const SPOT_LOOK: Record<string, SpotLook> = {
  sandbanks: {
    sand: "#e4d2a8",
    sandFleck: "#cbb888",
    rock: "#8d8474",
    inland: "#6f8a4e",
    waterDeep: 0x1a4a46,
    waterShallow: 0x6aaf8e,
    cliff: false,
    dunes: true,
    trees: true,
    landmark: "none",
  },
  presquile: {
    sand: "#dcc89a",
    sandFleck: "#b7a274",
    rock: "#7d7568",
    inland: "#5d7a45",
    waterDeep: 0x184844,
    waterShallow: 0x5ea384,
    cliff: false,
    dunes: true,
    trees: true,
    landmark: "none",
  },
  nazare: {
    sand: "#d8c39a",
    sandFleck: "#b39a72",
    rock: "#6d675c",
    inland: "#4f6b3c",
    waterDeep: 0x06243f,
    waterShallow: 0x1f7ea0,
    cliff: true,
    dunes: false,
    trees: false,
    landmark: "lighthouse",
  },
  mavericks: {
    sand: "#c2b39a",
    sandFleck: "#8f8474",
    rock: "#5c5852",
    inland: "#4a5c38",
    waterDeep: 0x0a2a40,
    waterShallow: 0x2a6f86,
    cliff: true,
    dunes: false,
    trees: false,
    landmark: "headland",
  },
  waimea: {
    sand: "#e6d3a4",
    sandFleck: "#c4ae7c",
    rock: "#6a6256",
    inland: "#3f6a38",
    waterDeep: 0x06304c,
    waterShallow: 0x1d86a4,
    cliff: false,
    dunes: false,
    trees: true,
    landmark: "valley",
  },
  jaws: {
    sand: "#cbb892",
    sandFleck: "#8d7d62",
    rock: "#4e4a44",
    inland: "#2f5a34",
    waterDeep: 0x041e36,
    waterShallow: 0x176888,
    cliff: true,
    dunes: false,
    trees: true,
    landmark: "valley",
  },
};

export function lookFor(spot: Spot): SpotLook {
  return SPOT_LOOK[spot.id] ?? SPOT_LOOK.sandbanks;
}

function hash(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

export function buildScenery(spot: Spot, terrain: TerrainModel): THREE.Group {
  const look = lookFor(spot);
  const group = new THREE.Group();
  const face = (spot.beachFacingDeg * Math.PI) / 180;
  const inlandX = -Math.sin(face);
  const inlandZ = Math.cos(face);
  const sand = sandTexture(look.sand, look.sandFleck);
  sand.repeat.set(18, 18);
  const rock = rockTexture(look.rock);

  const grassMat = new THREE.MeshStandardMaterial({ color: look.inland, roughness: 0.9 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4634, roughness: 0.85 });
  const leafMat = new THREE.MeshStandardMaterial({ color: spot.track === "lake" ? 0x3f6a38 : 0x2f6a3a, roughness: 0.8 });
  const rockMat = new THREE.MeshStandardMaterial({ map: rock, color: look.rock, roughness: 0.92 });
  const duneMat = new THREE.MeshStandardMaterial({ map: sand, color: look.sand, roughness: 0.95 });

  const half = terrain.sizeM / 2;
  let placed = 0;
  for (let i = 0; i < 420 && placed < 180; i++) {
    const along = (hash(i + 3) - 0.5) * terrain.sizeM * 0.72;
    const inland = 40 + hash(i + 9) * 220;
    const x = inlandX * inland + Math.cos(face) * along;
    const z = inlandZ * inland + Math.sin(face) * along;
    if (Math.abs(x) > half - 20 || Math.abs(z) > half - 20) continue;
    const h = terrain.sampleHeight(x, z) - terrain.waterLevelMsl;
    if (h < 0.6) continue;
    placed++;
    if (look.dunes && hash(i + 21) > 0.45) {
      const dune = new THREE.Mesh(new THREE.SphereGeometry(2.4 + hash(i) * 3.2, 18, 12), duneMat);
      dune.scale.y = 0.38;
      dune.position.set(x, h + 0.2, z);
      dune.castShadow = true;
      dune.receiveShadow = true;
      group.add(dune);
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.7 + hash(i + 4) * 0.5, 6), grassMat);
      blade.position.set(x + 0.4, h + 0.5, z);
      group.add(blade);
    } else if (look.trees && h > 1.4) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.6, 8), trunkMat);
      trunk.position.set(x, h + 0.8, z);
      trunk.castShadow = true;
      const crown = new THREE.Mesh(new THREE.SphereGeometry(1.1 + hash(i + 2) * 0.8, 14, 10), leafMat);
      crown.position.set(x, h + 2.1, z);
      crown.castShadow = true;
      group.add(trunk, crown);
    } else if (look.cliff || hash(i + 7) > 0.7) {
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6 + hash(i + 5) * 1.4, 1), rockMat);
      boulder.position.set(x, h + 0.3, z);
      boulder.rotation.set(hash(i), hash(i + 1), hash(i + 2));
      boulder.castShadow = true;
      group.add(boulder);
    }
  }

  if (look.landmark === "lighthouse") {
    const lx = inlandX * 90 + Math.cos(face) * 70;
    const lz = inlandZ * 90 + Math.sin(face) * 70;
    const baseH = Math.max(2, terrain.sampleHeight(lx, lz) - terrain.waterLevelMsl);
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.8, 14, 24),
      new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.55 }),
    );
    tower.position.set(lx, baseH + 7, lz);
    tower.castShadow = true;
    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 1.6, 20),
      new THREE.MeshStandardMaterial({ color: 0xd23b32, roughness: 0.4 }),
    );
    lamp.position.set(lx, baseH + 14.4, lz);
    group.add(tower, lamp);
  }

  if (look.landmark === "headland" || look.cliff) {
    for (let i = 0; i < 16; i++) {
      const along = -180 + i * 24;
      const inland = 70 + (i % 3) * 8;
      const x = inlandX * inland + Math.cos(face) * along;
      const z = inlandZ * inland + Math.sin(face) * along;
      const h = terrain.sampleHeight(x, z) - terrain.waterLevelMsl;
      const cliff = new THREE.Mesh(new THREE.BoxGeometry(18, 8 + (i % 4) * 2.5, 10), rockMat);
      cliff.position.set(x, Math.max(h, 1) + 3, z);
      cliff.rotation.y = face;
      cliff.castShadow = true;
      cliff.receiveShadow = true;
      group.add(cliff);
    }
  }

  if (look.landmark === "valley") {
    for (let i = 0; i < 10; i++) {
      const along = -160 + i * 34;
      const inland = 160;
      const x = inlandX * inland + Math.cos(face) * along;
      const z = inlandZ * inland + Math.sin(face) * along;
      const h = terrain.sampleHeight(x, z) - terrain.waterLevelMsl;
      const ridge = new THREE.Mesh(new THREE.SphereGeometry(28, 20, 14), grassMat);
      ridge.scale.set(1.4, 0.55, 0.8);
      ridge.position.set(x, Math.max(h, 2) + 6, z);
      group.add(ridge);
    }
  }

  return group;
}
