import * as THREE from "three";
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
};

function waveBodyGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-1.85, 0.02);
  shape.quadraticCurveTo(-1.35, 1.7, -0.25, 2.65);
  shape.quadraticCurveTo(0.55, 3.25, 1.35, 2.45);
  shape.quadraticCurveTo(1.95, 1.55, 1.15, 0.72);
  shape.quadraticCurveTo(0.45, 0.18, -0.15, 0.06);
  shape.lineTo(-1.85, 0.02);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 4.6,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
    curveSegments: 18,
  });
  geo.translate(0, 0, -2.3);
  return geo;
}

function curlCurve(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.4, 1.85, 0.15),
    new THREE.Vector3(-1.2, 2.65, 0.55),
    new THREE.Vector3(0.15, 3.15, 0.95),
    new THREE.Vector3(1.35, 2.55, 0.55),
    new THREE.Vector3(2.25, 1.55, 0.05),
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
  private crest: THREE.Mesh;

  constructor() {
    const water = new THREE.MeshStandardMaterial({
      color: 0x6fd0de,
      roughness: 0.18,
      metalness: 0.04,
      transparent: true,
      opacity: 0.88,
      emissive: 0x2a8ea0,
      emissiveIntensity: 0.42,
      side: THREE.DoubleSide,
    });
    const foamMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      emissive: 0xe8f7fb,
      emissiveIntensity: 0.55,
    });
    this.face = new THREE.Mesh(waveBodyGeometry(), water);
    this.face.position.z = -1.4;
    this.lip = new THREE.Mesh(new THREE.TubeGeometry(curlCurve(), 48, 0.36, 10, false), foamMat);
    this.lip.rotation.y = Math.PI / 2;
    this.lip.position.z = -1.4;
    this.crest = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), foamMat);
    this.crest.scale.set(3.5, 0.72, 1.15);
    this.crest.position.set(0.05, 2.85, -0.85);
    this.foamSheet = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 14, 10),
      new THREE.MeshBasicMaterial({
        color: 0xf7feff,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      }),
    );
    this.foamSheet.scale.set(1.35, 0.22, 2.4);
    this.foamSheet.position.set(0.7, 0.1, -0.9);
    const n = 160;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 1.8;
      pos[i * 3 + 1] = 0.4 + Math.random() * 2.2;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 4.6;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.spray = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xeaf9ff,
        map: waterSprite("rgba(255, 255, 255, 0.95)", "rgba(170, 220, 235, 0.5)"),
        size: 0.46,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        sizeAttenuation: true,
        alphaTest: 0.04,
      }),
    );
    this.group.add(this.face, this.lip, this.crest, this.foamSheet, this.spray);
    this.group.visible = false;
    this.group.renderOrder = 5;
  }

  update(sample: BreakSample, time: number): void {
    this.foam = sample.foam;
    this.breaking = sample.breaking;
    this.position.set(sample.x, sample.y, sample.z);
    this.group.position.copy(this.position);
    const show = sample.breaking || sample.foam > 0.18;
    this.group.visible = show;
    const strength = Math.max(sample.foam, sample.breaking ? 0.8 : 0);
    (this.spray.material as THREE.PointsMaterial).opacity = show ? 0.62 + strength * 0.3 : 0;
    this.group.scale.setScalar(1.42 + strength * 0.28);
    this.crest.position.y = 2.72 + Math.sin(time * 5.4) * 0.08;
    this.lip.rotation.z = Math.sin(time * 1.5) * 0.04;
    const attr = this.spray.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) + 1.15 * (0.55 + strength);
      if (y > 3.1) y = 0.25;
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
  _fromDeg: number,
  heading = 0,
): BreakSample {
  const nose = { x: Math.sin(heading), z: Math.cos(heading) };
  const side = { x: Math.cos(heading), z: -Math.sin(heading) };
  let best: BreakSample = {
    x: riderX + nose.x * 6.2 - side.x * 0.6,
    y: 0.55,
    z: riderZ + nose.z * 6.2 - side.z * 0.6,
    foam: 0.45,
    height: 0.45,
    breaking: true,
  };
  for (let dist = 5.4; dist <= 7.6; dist += 1.1) {
    for (const lat of [-1.2, -0.4, 0.8]) {
      const x = riderX + nose.x * dist + side.x * lat;
      const z = riderZ + nose.z * dist + side.z * lat;
      const surf = sampleSurface(waves, depth, x, z, time);
      const score = surf.foam * 1.4 + Math.max(0, surf.height) * 0.35 + Math.hypot(surf.dx, surf.dz);
      const bestScore = best.foam * 1.4 + Math.max(0, best.height) * 0.35;
      if (score > bestScore) {
        best = {
          x,
          y: surf.height + 0.12,
          z,
          foam: surf.foam,
          height: surf.height,
          breaking: surf.foam > 0.12 || surf.height > 0.12 || Math.hypot(surf.dx, surf.dz) > 0.04,
        };
      }
    }
  }
  if (!best.breaking) {
    best.breaking = true;
    best.foam = Math.max(best.foam, 0.55);
    best.height = Math.max(best.height, 0.45);
    best.y = Math.max(best.y, 0.55);
  }
  return best;
}
