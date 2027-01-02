import * as THREE from "three";
import { fromDirToTravel } from "../physics/constants";
import { sampleSurface, type DepthField, type WaveField } from "../physics/waves";

function waterSprite(inner: string, mid: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    gradient.addColorStop(0, inner);
    gradient.addColorStop(0.38, mid);
    gradient.addColorStop(1, "rgba(170, 220, 235, 0)");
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
  private ring: THREE.Mesh;
  private velocities: Float32Array;

  constructor() {
    const n = 28;
    const pos = new Float32Array(n * 3);
    this.velocities = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.drops = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xe8fbff,
        map: waterSprite("rgba(236, 252, 255, 0.9)", "rgba(150, 214, 230, 0.35)"),
        size: 0.008,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
        sizeAttenuation: true,
        alphaTest: 0.08,
      }),
    );
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.06, 0.16, 28),
      new THREE.MeshBasicMaterial({
        color: 0xd7f4fb,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.group.add(this.drops, this.ring);
    this.group.visible = false;
    this.group.renderOrder = 4;
  }

  burst(x: number, y: number, z: number): void {
    this.group.position.set(x, y, z);
    this.group.visible = true;
    this.visible = true;
    this.life = 0.28;
    const pos = this.drops.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, (Math.random() - 0.5) * 0.05, 0.02, (Math.random() - 0.5) * 0.05);
      this.velocities[i * 3] = (Math.random() - 0.5) * 1.1;
      this.velocities[i * 3 + 1] = 0.7 + Math.random() * 1.1;
      this.velocities[i * 3 + 2] = (Math.random() - 0.5) * 1.1;
    }
    pos.needsUpdate = true;
    this.ring.scale.set(1, 1, 1);
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.22;
    (this.drops.material as THREE.PointsMaterial).opacity = 0.22;
  }

  update(dt: number): void {
    if (!this.group.visible) return;
    this.life -= dt;
    const pos = this.drops.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      this.velocities[i * 3 + 1] -= 4.4 * dt;
      pos.setXYZ(
        i,
        pos.getX(i) + this.velocities[i * 3] * dt,
        pos.getY(i) + this.velocities[i * 3 + 1] * dt,
        pos.getZ(i) + this.velocities[i * 3 + 2] * dt,
      );
    }
    pos.needsUpdate = true;
    const fade = Math.max(0, this.life / 0.28);
    (this.drops.material as THREE.PointsMaterial).opacity = fade * 0.22;
    (this.ring.material as THREE.MeshBasicMaterial).opacity = fade * 0.28;
    const next = Math.min(1.8, this.ring.scale.x * (1 + dt * 1.8));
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
  travelX: number;
  travelZ: number;
};

const WAVE_PROFILE: Array<[number, number]> = [
  [-8.4, -0.08],
  [-6.8, 0.06],
  [-5.4, 0.28],
  [-4.2, 0.72],
  [-3.2, 1.28],
  [-2.4, 1.92],
  [-1.7, 2.52],
  [-1.1, 3.02],
  [-0.55, 3.38],
  [-0.08, 3.52],
  [0.28, 3.28],
  [0.52, 2.72],
  [0.62, 2.02],
  [0.52, 1.28],
  [0.28, 0.52],
  [0.08, -0.22],
  [0.22, -0.92],
  [0.72, -1.52],
  [1.48, -2.28],
  [2.38, -2.42],
  [3.28, -1.85],
  [4.22, -1.05],
  [5.20, -0.42],
  [6.20, -0.10],
];

function waveBodyGeometry(): THREE.BufferGeometry {
  const half = 8.4;
  const rings = 88;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const x = -half + (r / rings) * half * 2;
    const edge = Math.abs(x) / half;
    const taper = 1 - Math.pow(edge, 2.4) * 0.78;
    const pitch = 1 - edge * 0.04;
    for (const [z, y] of WAVE_PROFILE) {
      const height = y * taper;
      const ripple = Math.sin(x * 0.72 + z * 1.8) * 0.09 + Math.sin(x * 1.7 - z * 1.1) * 0.055 + Math.sin(x * 2.8 + z * 0.6) * 0.03;
      positions.push(x, height + ripple * taper, z * pitch);
      const crest = THREE.MathUtils.clamp((height - 1.55) / 0.7, 0, 1);
      const face = THREE.MathUtils.clamp((height + 0.35) / 2.1, 0, 1);
      colors.push(
        THREE.MathUtils.lerp(0.02, 0.12, crest) + face * 0.02,
        THREE.MathUtils.lerp(0.10, 0.32, crest) + face * 0.04,
        THREE.MathUtils.lerp(0.12, 0.30, crest) + face * 0.03,
      );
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
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function curlCurve(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(-7.4, 2.42, 0.18),
    new THREE.Vector3(-3.6, 3.22, 0.42),
    new THREE.Vector3(0, 3.48, 0.52),
    new THREE.Vector3(3.6, 3.22, 0.42),
    new THREE.Vector3(7.4, 2.42, 0.18),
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
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.0,
      emissive: 0x031418,
      emissiveIntensity: 0.01,
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: false,
      opacity: 1,
      depthWrite: true,
      flatShading: true,
    });
    water.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWaveLocal;",
      );
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvWaveLocal = position;",
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWaveLocal;",
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <dithering_fragment>",
        "float edge = smoothstep(6.6, 8.4, abs(vWaveLocal.x));\nfloat trough = smoothstep(-1.95, -0.55, vWaveLocal.y);\nfloat lip = smoothstep(2.45, 3.25, vWaveLocal.y);\nfloat face = smoothstep(-0.45, 1.75, vWaveLocal.y);\nfloat grain = 0.5 + 0.5 * sin(vWaveLocal.x * 1.3 + vWaveLocal.z * 1.9) * sin(vWaveLocal.x * 0.6 - vWaveLocal.z * 1.1);\nfloat streak = 0.5 + 0.5 * sin(vWaveLocal.x * 0.42 + vWaveLocal.y * 2.2 + vWaveLocal.z * 0.7);\nvec3 deep = vec3(0.02, 0.08, 0.10);\nvec3 faceCol = vec3(0.06, 0.26, 0.30);\nvec3 lipCol = vec3(0.78, 0.88, 0.90);\ngl_FragColor.rgb = mix(deep, faceCol, face);\ngl_FragColor.rgb = mix(deep, gl_FragColor.rgb, trough);\ngl_FragColor.rgb *= 0.86 + grain * 0.10 + streak * 0.06;\ngl_FragColor.rgb = mix(gl_FragColor.rgb, lipCol, lip * (0.48 + grain * 0.16));\ngl_FragColor.rgb *= 0.74 + face * 0.28;\ngl_FragColor.a *= (1.0 - edge);\n#include <dithering_fragment>",
      );
    };
    const foamMat = new THREE.MeshStandardMaterial({
      color: 0xf4fbfc,
      roughness: 0.42,
      emissive: 0xd7eef2,
      emissiveIntensity: 0.12,
    });
    this.face = new THREE.Mesh(waveBodyGeometry(), water);
    this.lip = new THREE.Mesh(new THREE.TubeGeometry(curlCurve(), 96, 0.22, 14, false), foamMat);
    this.foamSheet = new THREE.Mesh(
      new THREE.PlaneGeometry(11.4, 0.62, 1, 1),
      new THREE.MeshBasicMaterial({
        color: 0xf2fbfc,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.foamSheet.rotation.x = -1.18;
    this.foamSheet.position.set(0, 3.18, 0.78);
    this.foamSheet.scale.set(1, 0.55, 1);
    this.foamSheet.visible = true;
    const n = 70;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 6.4;
      pos[i * 3 + 1] = 0.28 + Math.random() * 0.9;
      pos[i * 3 + 2] = 0.85 + Math.random() * 0.45;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.spray = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xeaf9ff,
        map: waterSprite("rgba(255, 255, 255, 0.85)", "rgba(170, 220, 235, 0.28)"),
        size: 0.07,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        sizeAttenuation: true,
        alphaTest: 0.08,
      }),
    );
    this.foamSheet.visible = false;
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
    (this.spray.material as THREE.PointsMaterial).opacity = show ? 0.22 + strength * 0.1 : 0;
    (this.spray.material as THREE.PointsMaterial).size = 0.07;
    (this.foamSheet.material as THREE.MeshBasicMaterial).opacity = show ? 0.14 + strength * 0.1 : 0;
    this.lip.position.y = Math.sin(time * 2.2) * 0.03;
    const attr = this.spray.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) + 0.55 * (0.45 + strength);
      if (y > 1.35) y = 0.16;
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
