import * as THREE from "three";
import { fromDirToTravel } from "../physics/constants";
import { sampleSurface, type DepthField, type WaveField } from "../physics/waves";

function waterSprite(inner: string, mid: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    gradient.addColorStop(0, inner);
    gradient.addColorStop(0.42, mid);
    gradient.addColorStop(1, "rgba(70, 150, 180, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export class SplashFx {
  readonly group = new THREE.Group();
  visible = false;
  private life = 0;
  private drops: THREE.Points;
  private foam: THREE.Points;
  private ring: THREE.Mesh;
  private plume: THREE.Mesh;
  private velocities: Float32Array;
  private foamVel: Float32Array;

  constructor() {
    const n = 72;
    const pos = new Float32Array(n * 3);
    this.velocities = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.drops = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xd7f6ff,
        map: waterSprite("rgba(236, 252, 255, 0.95)", "rgba(120, 196, 220, 0.55)"),
        size: 0.34,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        sizeAttenuation: true,
        alphaTest: 0.04,
      }),
    );
    const foamN = 28;
    const foamPos = new Float32Array(foamN * 3);
    this.foamVel = new Float32Array(foamN * 3);
    const foamGeo = new THREE.BufferGeometry();
    foamGeo.setAttribute("position", new THREE.BufferAttribute(foamPos, 3));
    this.foam = new THREE.Points(
      foamGeo,
      new THREE.PointsMaterial({
        color: 0xf4feff,
        map: waterSprite("rgba(255, 255, 255, 0.92)", "rgba(186, 230, 240, 0.5)"),
        size: 0.48,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        sizeAttenuation: true,
        alphaTest: 0.04,
      }),
    );
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.1, 0.28, 32),
      new THREE.MeshBasicMaterial({
        color: 0xc8f3ff,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.plume = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 10),
      new THREE.MeshBasicMaterial({
        color: 0xd8f7ff,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    this.plume.scale.set(1.1, 1.6, 1.1);
    this.group.add(this.drops, this.foam, this.ring, this.plume);
    this.group.visible = false;
    this.group.renderOrder = 4;
  }

  burst(x: number, y: number, z: number): void {
    this.group.position.set(x, y, z);
    this.group.visible = true;
    this.visible = true;
    this.life = 0.9;
    const pos = this.drops.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, (Math.random() - 0.5) * 0.08, 0.04, (Math.random() - 0.5) * 0.08);
      this.velocities[i * 3] = (Math.random() - 0.5) * 2.6;
      this.velocities[i * 3 + 1] = 1.8 + Math.random() * 2.6;
      this.velocities[i * 3 + 2] = (Math.random() - 0.5) * 2.6;
    }
    pos.needsUpdate = true;
    const foam = this.foam.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < foam.count; i++) {
      foam.setXYZ(i, (Math.random() - 0.5) * 0.12, 0.06, (Math.random() - 0.5) * 0.12);
      this.foamVel[i * 3] = (Math.random() - 0.5) * 1.4;
      this.foamVel[i * 3 + 1] = 1.1 + Math.random() * 1.6;
      this.foamVel[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
    }
    foam.needsUpdate = true;
    this.ring.scale.set(1, 1, 1);
    this.plume.scale.set(1.1, 1.6, 1.1);
    this.plume.position.y = 0.18;
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.5;
    (this.drops.material as THREE.PointsMaterial).opacity = 0.95;
    (this.foam.material as THREE.PointsMaterial).opacity = 0.9;
    (this.plume.material as THREE.MeshBasicMaterial).opacity = 0.55;
  }

  update(dt: number): void {
    if (!this.group.visible) return;
    this.life -= dt;
    const pos = this.drops.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      this.velocities[i * 3 + 1] -= 5.2 * dt;
      pos.setXYZ(
        i,
        pos.getX(i) + this.velocities[i * 3] * dt,
        pos.getY(i) + this.velocities[i * 3 + 1] * dt,
        pos.getZ(i) + this.velocities[i * 3 + 2] * dt,
      );
    }
    pos.needsUpdate = true;
    const foam = this.foam.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < foam.count; i++) {
      this.foamVel[i * 3 + 1] -= 3.4 * dt;
      foam.setXYZ(
        i,
        foam.getX(i) + this.foamVel[i * 3] * dt,
        foam.getY(i) + this.foamVel[i * 3 + 1] * dt,
        foam.getZ(i) + this.foamVel[i * 3 + 2] * dt,
      );
    }
    foam.needsUpdate = true;
    const fade = Math.max(0, this.life / 0.9);
    (this.drops.material as THREE.PointsMaterial).opacity = fade;
    (this.foam.material as THREE.PointsMaterial).opacity = fade * 0.85;
    (this.ring.material as THREE.MeshBasicMaterial).opacity = fade * 0.42;
    (this.plume.material as THREE.MeshBasicMaterial).opacity = fade * 0.5;
    const next = Math.min(2.1, this.ring.scale.x * (1 + dt * 1.6));
    this.ring.scale.set(next, next, next);
    this.plume.position.y = 0.18 + (1 - fade) * 0.35;
    this.plume.scale.set(1.1 + (1 - fade) * 0.8, 1.6 + (1 - fade) * 0.4, 1.1 + (1 - fade) * 0.8);
    if (this.life <= 0) {
      this.group.visible = false;
      this.visible = false;
    }
  }
}

export type BreakSample = {
  x: number;
  y: number;
  z: number;
  foam: number;
  height: number;
  breaking: boolean;
  travelX: number;
  travelZ: number;
};

const WAVE_PROFILE: Array<[number, number]> = [
  [-4.1, 0.02],
  [-3.15, 0.28],
  [-2.2, 0.92],
  [-1.28, 1.68],
  [-0.42, 2.28],
  [0.28, 2.72],
  [0.92, 2.98],
  [1.48, 2.86],
  [1.92, 2.42],
  [2.18, 1.78],
  [2.12, 1.12],
  [1.72, 0.62],
  [1.12, 0.38],
  [0.48, 0.28],
  [-0.08, 0.16],
];

function waveBodyGeometry(): THREE.BufferGeometry {
  const half = 5.6;
  const rings = 24;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const x = -half + (r / rings) * half * 2;
    const edge = Math.abs(x) / half;
    const taper = 1 - Math.pow(edge, 1.6) * 0.28;
    const pitch = 1 - edge * 0.12;
    for (const [z, y] of WAVE_PROFILE) {
      positions.push(x, Math.max(0.02, y * taper), z * pitch);
    }
  }
  const stride = WAVE_PROFILE.length;
  for (let r = 0; r < rings; r++) {
    for (let i = 0; i < stride - 1; i++) {
      const a = r * stride + i;
      const b = a + stride;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function curlCurve(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(-5.2, 1.92, 1.18),
    new THREE.Vector3(-2.6, 2.72, 1.78),
    new THREE.Vector3(0, 3.02, 2.12),
    new THREE.Vector3(2.6, 2.72, 1.78),
    new THREE.Vector3(5.2, 1.92, 1.18),
  ]);
}

export class BreakWave {
  readonly group = new THREE.Group();
  breaking = false;
  foam = 0;
  position = new THREE.Vector3();
  private lip: THREE.Mesh;
  private face: THREE.Mesh;
  private foamSheet: THREE.Mesh;
  private spray: THREE.Points;

  constructor() {
    const water = new THREE.MeshStandardMaterial({
      color: 0x3eb4c4,
      roughness: 0.2,
      metalness: 0.03,
      transparent: true,
      opacity: 0.97,
      emissive: 0x1a6d7c,
      emissiveIntensity: 0.32,
      side: THREE.DoubleSide,
    });
    const foamMat = new THREE.MeshStandardMaterial({
      color: 0xf7fdff,
      roughness: 0.38,
      emissive: 0xe7f6fa,
      emissiveIntensity: 0.42,
    });
    this.face = new THREE.Mesh(waveBodyGeometry(), water);
    this.lip = new THREE.Mesh(new THREE.TubeGeometry(curlCurve(), 48, 0.38, 8, false), foamMat);
    this.foamSheet = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 12, 8),
      new THREE.MeshBasicMaterial({
        color: 0xf4fcff,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    );
    this.foamSheet.scale.set(3.6, 0.18, 1.15);
    this.foamSheet.position.set(0, 0.08, 1.72);
    const n = 160;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 8.6;
      pos[i * 3 + 1] = 0.4 + Math.random() * 1.9;
      pos[i * 3 + 2] = 0.55 + Math.random() * 1.5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.spray = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xeaf9ff,
        map: waterSprite("rgba(255, 255, 255, 0.95)", "rgba(170, 220, 235, 0.5)"),
        size: 0.28,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        sizeAttenuation: true,
        alphaTest: 0.04,
      }),
    );
    this.group.add(this.face, this.lip, this.foamSheet, this.spray);
    this.group.visible = false;
    this.group.renderOrder = 5;
  }

  update(sample: BreakSample, time: number): void {
    this.foam = sample.foam;
    this.breaking = sample.breaking;
    this.position.set(sample.x, sample.y, sample.z);
    this.group.position.copy(this.position);
    const show = sample.breaking;
    this.group.visible = show;
    const strength = Math.max(sample.foam, sample.breaking ? 0.55 : 0);
    (this.spray.material as THREE.PointsMaterial).opacity = show ? 0.85 + strength * 0.15 : 0;
    (this.spray.material as THREE.PointsMaterial).size = 0.42;
    (this.foamSheet.material as THREE.MeshBasicMaterial).opacity = show ? 0.62 + strength * 0.28 : 0;
    this.group.scale.setScalar(1.42 + Math.min(0.28, Math.max(0, sample.height) * 0.18) + strength * 0.12);
    this.lip.position.y = Math.sin(time * 2.2) * 0.04;
    const attr = this.spray.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) + 0.85 * (0.45 + strength);
      if (y > 2.2) y = 0.2;
      attr.setY(i, y);
    }
    attr.needsUpdate = true;
  }
}

function dominantTravel(waves: WaveField, fromDeg: number): { x: number; z: number } {
  let best = waves.waves[0];
  for (const wave of waves.waves) {
    if (!best || wave.amp > best.amp) best = wave;
  }
  if (best) return { x: best.dirX, z: best.dirZ };
  return fromDirToTravel(fromDeg);
}

function isBreaking(surf: { foam: number; height: number; dx: number; dz: number; depth: number }): boolean {
  const slope = Math.hypot(surf.dx, surf.dz);
  return surf.height > 0.35 && (surf.foam > 0.08 || (surf.foam > 0.04 && surf.height > 0.62 && slope > 0.14 && surf.depth < 2.7));
}

export function findBreak(
  waves: WaveField,
  depth: DepthField,
  riderX: number,
  riderZ: number,
  time: number,
  fromDeg: number,
  heading = 0,
): BreakSample {
  const travel = dominantTravel(waves, fromDeg);
  const yaw = heading + 0.46;
  const lookX = Math.sin(yaw);
  const lookZ = -Math.cos(yaw);
  const rightX = lookZ;
  const rightZ = -lookX;
  let best: BreakSample = {
    x: riderX + travel.x * 40,
    y: 0.08,
    z: riderZ + travel.z * 40,
    foam: 0,
    height: 0,
    breaking: false,
    travelX: travel.x,
    travelZ: travel.z,
  };
  let bestScore = -1;
  for (let z = riderZ - 56; z <= riderZ + 56; z += 2) {
    for (let x = riderX - 56; x <= riderX + 56; x += 2) {
      const dx = x - riderX;
      const dz = z - riderZ;
      const range = Math.hypot(dx, dz);
      if (range < 10 || range > 56) continue;
      const surf = sampleSurface(waves, depth, x, z, time);
      if (!isBreaking(surf)) continue;
      const slope = Math.hypot(surf.dx, surf.dz);
      const forward = dx * lookX + dz * lookZ;
      const lateral = dx * rightX + dz * rightZ;
      const score =
        surf.foam * 6.4 +
        Math.max(0, surf.height) * 0.8 +
        slope * 0.7 -
        Math.abs(range - 22) * 0.05 +
        Math.max(0, forward) * 0.04 -
        Math.abs(lateral) * 0.03;
      if (score > bestScore) {
        bestScore = score;
        best = {
          x,
          y: Math.max(0.04, surf.height * 0.28),
          z,
          foam: Math.max(surf.foam, 0.42),
          height: surf.height,
          breaking: true,
          travelX: travel.x,
          travelZ: travel.z,
        };
      }
    }
  }
  return best;
}
