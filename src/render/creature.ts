import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { buildAvatar, type AvatarId } from "./avatarMesh";
import { countTriangles } from "./meshCount";

export type CreatureClip = "idle_balance" | "paddle_right" | "paddle_left" | "brace_ride" | "wipeout";

export type CreaturePose = {
  mode: "paddle" | "ride" | "wipeout";
  strokePhase: number;
  strokeActive: boolean;
  side: 1 | -1;
};

const CLIPS: CreatureClip[] = ["idle_balance", "paddle_right", "paddle_left", "brace_ride", "wipeout"];

export class CreatureAvatar {
  readonly group = new THREE.Group();
  loaded = false;
  clip: CreatureClip = "idle_balance";
  triangles = 0;
  bones = 0;
  facingNose = true;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private fallback: THREE.Group | null = null;
  private root: THREE.Object3D | null = null;
  private paddle = buildRuntimePaddle();

  constructor() {
    this.group.name = "creature";
    this.useFallback("lakeWinter");
  }

  useFallback(id: AvatarId): void {
    this.clear();
    this.fallback = buildAvatar(id);
    this.group.add(this.fallback);
    this.group.add(this.paddle);
    this.loaded = false;
    this.triangles = this.fallback.userData.triangles ?? countTriangles(this.fallback);
    this.bones = 0;
  }

  async load(url: string): Promise<boolean> {
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);
      const source = gltf.scene;
      const cloned = cloneSkinned(source);
      let skinned: THREE.SkinnedMesh | null = null;
      let boneCount = 0;
      cloned.traverse((obj) => {
        const mesh = obj as THREE.SkinnedMesh;
        if (mesh.isSkinnedMesh) {
          skinned = mesh;
          mesh.castShadow = true;
          mesh.frustumCulled = false;
          mesh.normalizeSkinWeights();
          boneCount = Math.max(boneCount, mesh.skeleton.bones.length);
          tintCreature(mesh);
        } else if ((obj as THREE.Mesh).isMesh) {
          const meshObj = obj as THREE.Mesh;
          meshObj.castShadow = true;
          tintCreature(meshObj);
          if (/paddle|shaft|blade|tgrip/i.test(obj.name)) obj.visible = false;
        }
      });
      if (!skinned) throw new Error("Creature GLB has no skinned mesh");
      this.clear();
      this.root = cloned;
      this.group.add(cloned);
      this.attachPaddle(cloned);
      this.mixer = new THREE.AnimationMixer(cloned);
      this.actions.clear();
      for (const clip of gltf.animations) {
        const action = this.mixer.clipAction(clip);
        action.enabled = true;
        action.setEffectiveWeight(0);
        this.actions.set(clip.name, action);
      }
      for (const name of CLIPS) {
        if (!this.actions.has(name)) throw new Error(`Missing clip ${name}`);
      }
      this.play("idle_balance", 0);
      this.loaded = true;
      this.bones = boneCount;
      this.triangles = countTriangles(cloned);
      this.alignToNose();
      this.group.scale.setScalar(1.32);
      this.mixer.update(0);
      return true;
    } catch (err) {
      console.warn("Creature GLB failed, using fallback mesh", err);
      this.useFallback("supPaddler");
      return false;
    }
  }

  update(dt: number, pose: CreaturePose): void {
    if (!this.mixer) {
      this.poseFallback(pose);
      return;
    }
    const next = clipFor(pose);
    if (pose.strokeActive && (next === "paddle_right" || next === "paddle_left")) {
      const action = this.actions.get(next);
      if (action) {
        this.play(next, 0.08);
        action.paused = true;
        action.time = pose.strokePhase * action.getClip().duration;
      }
    } else {
      const action = this.actions.get(next);
      if (action) action.paused = false;
      this.play(next, 0.16);
    }
    this.mixer.update(dt);
    this.posePaddle(pose);
  }

  snapshot(): { loaded: boolean; clip: string; bones: number; triangles: number; facingNose: boolean } {
    return {
      loaded: this.loaded,
      clip: this.clip,
      bones: this.bones,
      triangles: this.triangles,
      facingNose: this.facingNose,
    };
  }

  private play(name: CreatureClip, fade: number): void {
    if (this.clip === name && this.actions.get(name)?.isRunning()) return;
    const next = this.actions.get(name);
    if (!next) return;
    const prev = this.actions.get(this.clip);
    next.reset();
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next && fade > 0) {
      prev.crossFadeTo(next, fade, false);
    } else if (prev && prev !== next) {
      prev.stop();
    }
    this.clip = name;
  }

  private alignToNose(): void {
    if (!this.root) return;
    this.root.updateMatrixWorld(true);
    const head = this.root.getObjectByName("head");
    const pelvis = this.root.getObjectByName("pelvis");
    if (!head || !pelvis) {
      this.facingNose = true;
      return;
    }
    const h = new THREE.Vector3();
    const p = new THREE.Vector3();
    head.getWorldPosition(h);
    pelvis.getWorldPosition(p);
    const snout = this.root.getObjectByName("jaw") ?? head;
    const s = new THREE.Vector3();
    snout.getWorldPosition(s);
    const facing = s.z - p.z;
    this.facingNose = facing > 0.02;
    if (!this.facingNose) {
      this.root.rotation.y += Math.PI;
      this.facingNose = true;
    }
  }

  private poseFallback(pose: CreaturePose): void {
    if (!this.fallback) return;
    if (pose.mode === "wipeout") {
      this.fallback.rotation.set(0.9, 0.2, 1.15);
      return;
    }
    if (pose.mode === "ride") {
      this.fallback.rotation.set(-0.12, 0, 0.08);
      return;
    }
    const twist = pose.strokeActive ? Math.sin(pose.strokePhase * Math.PI * 2) * 0.25 * pose.side : 0;
    this.fallback.rotation.set(0.04, twist, 0);
    this.posePaddle(pose);
  }

  private attachPaddle(root: THREE.Object3D): void {
    if (!this.paddle.parent) this.group.add(this.paddle);
    root.traverse((obj) => {
      if (obj.name === "Paddle") obj.visible = false;
    });
  }

  private posePaddle(pose: CreaturePose): void {
    const side = pose.side;
    if (pose.mode === "ride") {
      this.paddle.position.set(0.02, 1.02, 0.18);
      this.paddle.rotation.set(1.15, 0.15 * side, 0.85);
      this.paddle.visible = true;
      return;
    }
    if (pose.mode === "wipeout") {
      this.paddle.visible = false;
      return;
    }
    this.paddle.visible = true;
    const phase = pose.strokeActive ? pose.strokePhase : 0;
    const reach = pose.strokeActive ? Math.cos(phase * Math.PI * 2) : 0.15;
    const dip = pose.strokeActive && phase > 0.16 && phase < 0.7 ? 0.22 : 0;
    this.paddle.position.set(side * 0.38, 1.18 - dip, 0.42 + reach * 0.38);
    this.paddle.rotation.set(0.08 + dip * 0.4, 0, side * -0.12);
  }

  private clear(): void {
    while (this.group.children.length) this.group.remove(this.group.children[0]);
    this.paddle.parent?.remove(this.paddle);
    this.mixer = null;
    this.actions.clear();
    this.fallback = null;
    this.root = null;
  }
}

function tintCreature(mesh: THREE.Mesh): void {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const mat of mats) {
    const std = mat as THREE.MeshStandardMaterial;
    if (!std?.name) continue;
    if (std.name === "Dorsal") {
      std.color.set("#b7ece6");
      std.emissive = new THREE.Color("#6fb8b2");
      std.emissiveIntensity = 0.55;
    }
    if (std.name === "Belly") {
      std.color.set("#f4f7ea");
      std.emissive = new THREE.Color("#c5d0b4");
      std.emissiveIntensity = 0.22;
    }
    if (std.name === "EyeGlow") {
      std.color.set("#fff3a0");
      std.emissive = new THREE.Color("#ffd84a");
      std.emissiveIntensity = 1.15;
    }
    std.roughness = 0.38;
    std.metalness = 0.02;
  }
}

function buildRuntimePaddle(): THREE.Group {
  const paddle = new THREE.Group();
  paddle.name = "runtimePaddle";
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 1.85, 10),
    new THREE.MeshStandardMaterial({ color: 0x243036, roughness: 0.38 }),
  );
  const grip = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.035, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x1b2428, roughness: 0.4 }),
  );
  grip.position.y = 0.94;
  const blade = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x3ec6b0, roughness: 0.32 }),
  );
  blade.scale.set(0.7, 1.45, 0.16);
  blade.position.y = -0.95;
  paddle.add(shaft, grip, blade);
  paddle.position.set(0.38, 1.18, 0.42);
  return paddle;
}

function clipFor(pose: CreaturePose): CreatureClip {
  if (pose.mode === "wipeout") return "wipeout";
  if (pose.mode === "ride") return "brace_ride";
  if (pose.strokeActive) return pose.side >= 0 ? "paddle_right" : "paddle_left";
  return "idle_balance";
}
