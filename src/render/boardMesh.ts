import * as THREE from "three";
import type { BoardShape } from "../physics/board";
import type { EfinConfig } from "../physics/efin";

function outlineWidth(shape: BoardShape, t: number): number {
  // t: 0 tail -> 1 nose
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

export function buildBoardMesh(shape: BoardShape, efin?: EfinConfig | null): THREE.Group {
  const group = new THREE.Group();
  const length = shape.lengthIn * 0.0254;
  const width = shape.widthIn * 0.0254;
  const thick = shape.thicknessIn * 0.0254;
  const segsL = 36;
  const segsW = 12;
  const positions: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];

  const rockerNose = shape.rockerNoseIn * 0.0254;
  const rockerTail = shape.rockerTailIn * 0.0254;

  for (let i = 0; i <= segsL; i++) {
    const t = i / segsL;
    const z = (t - 0.5) * length;
    const halfW = (outlineWidth(shape, t) * width) / 2;
    const rocker = t > 0.5 ? rockerNose * ((t - 0.5) / 0.5) ** 1.6 : rockerTail * ((0.5 - t) / 0.5) ** 1.5;
    for (let j = 0; j <= segsW; j++) {
      const s = j / segsW;
      const x = (s - 0.5) * 2 * halfW;
      const rail = Math.abs(s - 0.5) * 2;
      const deck = thick * 0.55 * (1 - rail * rail * (0.35 + (1 - shape.railFullness) * 0.4));
      const y = rocker + deck;
      positions.push(x, y, z);
      const stripe = Math.abs(x) < width * 0.04 ? 1 : 0;
      colors.push(0.93 - stripe * 0.2, 0.9 - stripe * 0.35, 0.82 - stripe * 0.4);
    }
  }
  const bottomOffset = positions.length / 3;
  for (let i = 0; i <= segsL; i++) {
    const t = i / segsL;
    const z = (t - 0.5) * length;
    const halfW = (outlineWidth(shape, t) * width) / 2;
    const rocker = t > 0.5 ? rockerNose * ((t - 0.5) / 0.5) ** 1.6 : rockerTail * ((0.5 - t) / 0.5) ** 1.5;
    for (let j = 0; j <= segsW; j++) {
      const s = j / segsW;
      const x = (s - 0.5) * 2 * halfW;
      const rail = Math.abs(s - 0.5) * 2;
      let concave = 0;
      if (shape.bottom === "single") concave = -0.008 * (1 - rail * rail);
      if (shape.bottom === "double") concave = -0.007 * Math.cos(rail * Math.PI);
      if (shape.bottom === "vee") concave = 0.01 * rail;
      if (shape.bottom === "channels") concave = -0.012 * Math.abs(Math.sin(rail * Math.PI * 2));
      const y = rocker - thick * 0.42 * (1 - rail * 0.5) + concave;
      positions.push(x, y, z);
      colors.push(0.18, 0.32, 0.38);
    }
  }

  const stride = segsW + 1;
  const pushQuad = (a: number, b: number, c: number, d: number) => {
    indices.push(a, b, c, b, d, c);
  };
  for (let i = 0; i < segsL; i++) {
    for (let j = 0; j < segsW; j++) {
      const a = i * stride + j;
      pushQuad(a, a + 1, a + stride, a + stride + 1);
      const b = bottomOffset + a;
      pushQuad(b, b + stride, b + 1, b + stride + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.05 });
  const deck = new THREE.Mesh(geo, mat);
  deck.castShadow = true;
  group.add(deck);

  const finMat = new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.4 });
  const efinMat = new THREE.MeshStandardMaterial({ color: 0x2f6f78, roughness: 0.35, metalness: 0.25 });
  if (efin?.enabled && efin.units.length) {
    for (const unit of efin.units) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.16), efinMat);
      const z = (unit.along - 0.5) * length;
      pod.position.set(unit.offset * width, -0.05, z);
      group.add(pod);
    }
    if (efin.trackingFin) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.12, 0.1), finMat);
      fin.position.set(0, -0.05, (0.12 - 0.5) * length);
      group.add(fin);
    }
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.28, 0.035, length * 0.16),
      new THREE.MeshStandardMaterial({ color: 0x1d2a24, roughness: 0.55 }),
    );
    pack.position.set(efin.battery.placementOffset * width, thick * 0.42, (efin.battery.placementAlong - 0.5) * length);
    group.add(pack);
  } else {
    const finCount = shape.fins === "single" ? 1 : shape.fins === "twin" ? 2 : shape.fins === "quad" ? 4 : 3;
    for (let i = 0; i < finCount; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.11, 0.09), finMat);
      const spread = finCount === 1 ? 0 : (i - (finCount - 1) / 2) * 0.08;
      fin.position.set(spread, -0.04, -length * 0.38);
      group.add(fin);
    }
    if (shape.fins === "five") {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.1, 0.08), finMat);
      fin.position.set(0, -0.04, -length * 0.4);
      group.add(fin);
    }
  }

  group.userData.length = length;
  return group;
}

export function buildSurfer(): THREE.Group {
  const g = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({ color: 0x1a242c, roughness: 0.7 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc4a484, roughness: 0.6 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.38, 4, 8), suit);
  torso.position.y = 0.55;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), skin);
  head.position.y = 0.92;
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), suit);
  hood.position.y = 0.93;
  hood.scale.set(1, 0.85, 1);
  g.add(torso, head, hood);
  return g;
}
