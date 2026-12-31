import * as THREE from "three";
import { fromDirToTravel } from "../physics/constants";
import { sampleSurface, type DepthField, type WaveField } from "../physics/waves";

export class SplashFx {
  readonly group = new THREE.Group();
  visible = false;
  private life = 0;
  private drops: THREE.Points;
  private ring: THREE.Mesh;
  private velocities: Float32Array;

  constructor() {
    const n = 48;
    const pos = new Float32Array(n * 3);
    this.velocities = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.drops = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xf4ffff, size: 0.22, transparent: true, opacity: 0.95, depthWrite: false }),
    );
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.38, 24),
      new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.7, side: THREE.DoubleSide }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.group.add(this.drops, this.ring);
    this.group.visible = false;
  }

  burst(x: number, y: number, z: number): void {
    this.group.position.set(x, y, z);
    this.group.visible = true;
    this.visible = true;
    this.life = 0.85;
    const pos = this.drops.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, 0, 0.02, 0);
      this.velocities[i * 3] = (Math.random() - 0.5) * 1.8;
      this.velocities[i * 3 + 1] = 1.1 + Math.random() * 1.6;
      this.velocities[i * 3 + 2] = (Math.random() - 0.5) * 1.8;
    }
    pos.needsUpdate = true;
    this.ring.scale.set(1, 1, 1);
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.75;
    (this.drops.material as THREE.PointsMaterial).opacity = 0.95;
  }

  update(dt: number): void {
    if (!this.group.visible) return;
    this.life -= dt;
    const pos = this.drops.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      this.velocities[i * 3 + 1] -= 4.8 * dt;
      pos.setXYZ(
        i,
        pos.getX(i) + this.velocities[i * 3] * dt,
        pos.getY(i) + this.velocities[i * 3 + 1] * dt,
        pos.getZ(i) + this.velocities[i * 3 + 2] * dt,
      );
    }
    pos.needsUpdate = true;
    const fade = Math.max(0, this.life / 0.85);
    (this.drops.material as THREE.PointsMaterial).opacity = fade;
    (this.ring.material as THREE.MeshBasicMaterial).opacity = fade * 0.7;
    const next = Math.min(2.4, this.ring.scale.x * (1 + dt * 1.6));
    this.ring.scale.set(next, next, next);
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
};

export class BreakWave {
  readonly group = new THREE.Group();
  breaking = false;
  foam = 0;
  position = new THREE.Vector3();
  private lip: THREE.Mesh;
  private spray: THREE.Points;
  private crest: THREE.Mesh;

  constructor() {
    this.lip = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 4.4, 2.4, 28, 1, true, Math.PI * 0.15, Math.PI * 0.95),
      new THREE.MeshStandardMaterial({
        color: 0xf7fdff,
        roughness: 0.28,
        transparent: true,
        opacity: 0.0,
        emissive: 0xb9d7e4,
        emissiveIntensity: 0.22,
        side: THREE.DoubleSide,
      }),
    );
    this.lip.rotation.z = Math.PI;
    this.crest = new THREE.Mesh(
      new THREE.SphereGeometry(1.8, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xeaf6f8, transparent: true, opacity: 0, roughness: 0.4 }),
    );
    this.crest.scale.set(2.2, 0.55, 0.9);
    const n = 80;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 4;
      pos[i * 3 + 1] = Math.random() * 1.4;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 1.6;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.spray = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.group.add(this.lip, this.crest, this.spray);
    this.group.visible = false;
  }

  update(sample: BreakSample, time: number): void {
    this.foam = sample.foam;
    this.breaking = sample.breaking;
    this.position.set(sample.x, sample.y, sample.z);
    this.group.position.copy(this.position);
    const show = sample.breaking || sample.foam > 0.22;
    this.group.visible = show;
    const strength = Math.max(sample.foam, sample.breaking ? 0.55 : 0);
    (this.lip.material as THREE.MeshStandardMaterial).opacity = show ? 0.35 + strength * 0.55 : 0;
    (this.crest.material as THREE.MeshStandardMaterial).opacity = show ? 0.25 + strength * 0.45 : 0;
    (this.spray.material as THREE.PointsMaterial).opacity = show ? 0.25 + strength * 0.6 : 0;
    this.lip.scale.setScalar(0.7 + strength * 0.9);
    this.crest.position.y = 0.15 + Math.sin(time * 6) * 0.05;
    this.lip.rotation.z = Math.sin(time * 1.4) * 0.08;
    const attr = this.spray.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) + 0.8 * (0.4 + strength);
      if (y > 1.8) y = 0;
      attr.setY(i, y);
    }
    attr.needsUpdate = true;
  }
}

export function findBreak(
  waves: WaveField,
  depth: DepthField,
  riderX: number,
  riderZ: number,
  time: number,
  fromDeg: number,
): BreakSample {
  const travel = fromDirToTravel(fromDeg);
  let best: BreakSample = {
    x: riderX + travel.x * 28,
    y: 0.4,
    z: riderZ + travel.z * 28,
    foam: 0,
    height: 0,
    breaking: false,
  };
  for (let dist = 12; dist <= 28; dist += 3) {
    for (const side of [-14, -6, 0, 6, 14]) {
      const x = riderX + travel.x * dist + -travel.z * side;
      const z = riderZ + travel.z * dist + travel.x * side;
      const surf = sampleSurface(waves, depth, x, z, time);
      const score = surf.foam * 1.4 + Math.max(0, surf.height) * 0.35 + Math.hypot(surf.dx, surf.dz);
      const bestScore = best.foam * 1.4 + Math.max(0, best.height) * 0.35;
      if (score > bestScore) {
        best = {
          x,
          y: surf.height + 0.15,
          z,
          foam: surf.foam,
          height: surf.height,
          breaking: surf.foam > 0.12 || surf.height > 0.12 || Math.hypot(surf.dx, surf.dz) > 0.04,
        };
      }
    }
  }
  if (!best.breaking && (best.height > 0.06 || best.foam > 0.05)) best.breaking = true;
  return best;
}
