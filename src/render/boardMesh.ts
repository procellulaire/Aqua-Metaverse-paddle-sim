import * as THREE from "three";
import type { BoardShape } from "../physics/board";
import type { EfinConfig } from "../physics/efin";
import { buildAvatar, type AvatarId } from "./avatarMesh";
import { countTriangles } from "./meshCount";
import { boardDeckTexture } from "./textures";

const SEGS_L = 148;
const SEGS_W = 56;

function outlineWidth(shape: BoardShape, t: number): number {
  const fishSup = shape.widthIn >= 28;
  const tail = fishSup
    ? 0.78
    : shape.tail === "pin"
      ? 0.28
      : shape.tail === "swallow"
        ? 0.78
        : shape.tail === "round"
          ? 0.62
          : shape.tail === "square"
            ? 0.84
            : 0.74;
  const nose = fishSup ? 0.34 : 0.22;
  const mid = 1;
  if (t < 0.45) return THREE.MathUtils.lerp(tail, mid, t / 0.45);
  return THREE.MathUtils.lerp(mid, nose, (t - 0.45) / 0.55);
}

function rockerAt(shape: BoardShape, t: number): number {
  const rockerNose = shape.rockerNoseIn * 0.0254;
  const rockerTail = shape.rockerTailIn * 0.0254;
  return t > 0.5 ? rockerNose * ((t - 0.5) / 0.5) ** 1.6 : rockerTail * ((0.5 - t) / 0.5) ** 1.5;
}

function deckY(shape: BoardShape, t: number, s: number): number {
  const thick = shape.thicknessIn * 0.0254;
  const rail = Math.abs(s - 0.5) * 2;
  const deck = thick * 0.55 * (1 - rail * rail * (0.35 + (1 - shape.railFullness) * 0.4));
  return rockerAt(shape, t) + deck;
}

function bottomY(shape: BoardShape, t: number, s: number): number {
  const thick = shape.thicknessIn * 0.0254;
  const rail = Math.abs(s - 0.5) * 2;
  let concave = 0;
  if (shape.bottom === "single") concave = -0.008 * (1 - rail * rail);
  if (shape.bottom === "double") concave = -0.007 * Math.cos(rail * Math.PI);
  if (shape.bottom === "vee") concave = 0.01 * rail;
  if (shape.bottom === "channels") concave = -0.012 * Math.abs(Math.sin(rail * Math.PI * 2));
  return rockerAt(shape, t) - thick * 0.42 * (1 - rail * 0.5) + concave;
}

function surfaceMesh(
  shape: BoardShape,
  yAt: (t: number, s: number) => number,
  flip: boolean,
): THREE.BufferGeometry {
  const length = shape.lengthIn * 0.0254;
  const width = shape.widthIn * 0.0254;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= SEGS_L; i++) {
    const t = i / SEGS_L;
    const z = (t - 0.5) * length;
    const halfW = (outlineWidth(shape, t) * width) / 2;
    for (let j = 0; j <= SEGS_W; j++) {
      const s = j / SEGS_W;
      const x = (s - 0.5) * 2 * halfW;
      positions.push(x, yAt(t, s), z);
      uvs.push(s, t);
    }
  }
  const stride = SEGS_W + 1;
  for (let i = 0; i < SEGS_L; i++) {
    for (let j = 0; j < SEGS_W; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      if (flip) indices.push(a, c, b, b, c, d);
      else indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function railMesh(shape: BoardShape): THREE.BufferGeometry {
  const length = shape.lengthIn * 0.0254;
  const width = shape.widthIn * 0.0254;
  const positions: number[] = [];
  const indices: number[] = [];
  const rings = 10;
  for (let i = 0; i <= SEGS_L; i++) {
    const t = i / SEGS_L;
    const z = (t - 0.5) * length;
    const halfW = (outlineWidth(shape, t) * width) / 2;
    const yTop = deckY(shape, t, 0);
    const yBot = bottomY(shape, t, 0);
    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? -1 : 1;
      for (let r = 0; r <= rings; r++) {
        const u = r / rings;
        const ang = u * Math.PI;
        const x = sign * halfW * Math.sin(ang) * (0.92 + 0.08 * shape.railFullness);
        const y = THREE.MathUtils.lerp(yBot, yTop, u) + Math.cos(ang) * 0.0;
        const bulge = Math.sin(ang) * shape.thicknessIn * 0.0254 * 0.08;
        positions.push(x + sign * bulge * 0.15, y, z);
      }
    }
  }
  const stride = rings + 1;
  for (let i = 0; i < SEGS_L; i++) {
    for (let side = 0; side < 2; side++) {
      const base = (i * 2 + side) * stride;
      const next = ((i + 1) * 2 + side) * stride;
      for (let r = 0; r < rings; r++) {
        const a = base + r;
        const b = a + 1;
        const c = next + r;
        const d = c + 1;
        if (side === 0) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function finMesh(height: number, chord: number, material: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(chord * 0.15, height * 0.55, chord * 0.08, height);
  shape.quadraticCurveTo(chord * 0.55, height * 0.72, chord, 0);
  shape.quadraticCurveTo(chord * 0.45, -height * 0.04, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 3,
    curveSegments: 18,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(0, 0, 0);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  return mesh;
}

export function buildBoardMesh(shape: BoardShape, efin?: EfinConfig | null): THREE.Group {
  const group = new THREE.Group();
  const length = shape.lengthIn * 0.0254;
  const width = shape.widthIn * 0.0254;
  const thick = shape.thicknessIn * 0.0254;

  const deckMat = new THREE.MeshPhysicalMaterial({
    map: boardDeckTexture(),
    color: 0xfff1d2,
    roughness: 0.38,
    metalness: 0.02,
    clearcoat: 0.55,
    clearcoatRoughness: 0.28,
  });
  const bottomMat = new THREE.MeshPhysicalMaterial({
    color: 0x12343c,
    roughness: 0.32,
    metalness: 0.04,
    clearcoat: 0.4,
    clearcoatRoughness: 0.3,
  });
  const railMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbb892,
    roughness: 0.4,
    clearcoat: 0.35,
  });

  const deck = new THREE.Mesh(surfaceMesh(shape, (t, s) => deckY(shape, t, s), false), deckMat);
  const bottom = new THREE.Mesh(surfaceMesh(shape, (t, s) => bottomY(shape, t, s), true), bottomMat);
  const rails = new THREE.Mesh(railMesh(shape), railMat);
  for (const mesh of [deck, bottom, rails]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.renderOrder = 2;
    group.add(mesh);
  }
  group.renderOrder = 2;

  const finMat = new THREE.MeshPhysicalMaterial({ color: 0x1b1f24, roughness: 0.35, clearcoat: 0.3 });
  const efinMat = new THREE.MeshPhysicalMaterial({ color: 0x2f6f78, roughness: 0.28, metalness: 0.35, clearcoat: 0.4 });
  if (efin?.enabled && efin.units.length) {
    for (const unit of efin.units) {
      const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.12, 8, 20), efinMat);
      pod.rotation.x = Math.PI / 2;
      const z = (unit.along - 0.5) * length;
      pod.position.set(unit.offset * width, -0.05, z);
      pod.castShadow = true;
      group.add(pod);
      const blade = finMesh(0.09, 0.08, efinMat);
      blade.position.set(unit.offset * width, -0.08, z);
      group.add(blade);
    }
    if (efin.trackingFin) {
      const fin = finMesh(0.12, 0.1, finMat);
      fin.position.set(0, -0.05, (0.12 - 0.5) * length);
      group.add(fin);
    }
    const pack = new THREE.Mesh(
      new THREE.CapsuleGeometry(width * 0.08, length * 0.12, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0x1d2a24, roughness: 0.5 }),
    );
    pack.rotation.x = Math.PI / 2;
    pack.position.set(efin.battery.placementOffset * width, thick * 0.42, (efin.battery.placementAlong - 0.5) * length);
    pack.castShadow = true;
    group.add(pack);
  } else {
    const finCount = shape.fins === "single" ? 1 : shape.fins === "twin" ? 2 : shape.fins === "quad" ? 4 : 3;
    for (let i = 0; i < finCount; i++) {
      const fin = finMesh(0.11, 0.09, finMat);
      const spread = finCount === 1 ? 0 : (i - (finCount - 1) / 2) * 0.08;
      fin.position.set(spread, -0.04, -length * 0.38);
      group.add(fin);
    }
    if (shape.fins === "five") {
      const fin = finMesh(0.1, 0.08, finMat);
      fin.position.set(0, -0.04, -length * 0.4);
      group.add(fin);
    }
  }

  group.userData.length = length;
  group.userData.triangles = countTriangles(group);
  return group;
}

export function buildSurfer(id: AvatarId = "lakeWinter"): THREE.Group {
  return buildAvatar(id);
}
