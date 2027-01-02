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
      const cloned = cloneSkinned(gltf.scene);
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
          if (/paddle|shaft|blade|tgrip|cylinder/i.test(obj.name)) obj.visible = true;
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
      this.plantFeet(cloned);
      this.fitToBoard(cloned);
      this.mixer.update(0);
      this.plantFeet(cloned);
      return true;
    } catch (err) {
      console.warn("Creature GLB failed, using fallback mesh", err);
      this.useFallback("supPaddler");
      return false;
    }
  }

  update(dt: number, pose: CreaturePose): void {
    if (!this.mixer) {
      this.clip = clipFor(pose);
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
    if (this.root) this.plantFeet(this.root);
    this.posePaddle(pose);
  }

  snapshot(): {
    loaded: boolean;
    clip: string;
    bones: number;
    triangles: number;
    facingNose: boolean;
    scale: number;
    height: number;
    minY: number;
  } {
    let scale = 1;
    let height = 0;
    let minY = 0;
    if (this.root) {
      this.root.updateMatrixWorld(true);
      scale = this.root.scale.x;
      const box = bodyBox(this.root);
      height = box.max.y - box.min.y;
      minY = box.min.y;
    }
    return {
      loaded: this.loaded,
      clip: this.clip,
      bones: this.bones,
      triangles: this.triangles,
      facingNose: this.facingNose,
      scale,
      height,
      minY,
    };
  }

  private play(name: CreatureClip, fade: number): void {
    const next = this.actions.get(name);
    if (!next) return;
    if (this.clip === name && next.isRunning()) return;
    const prev = this.clip !== name ? this.actions.get(this.clip) : null;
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
    this.root.rotation.y = 0;
    this.root.updateMatrixWorld(true);
    const jaw = this.root.getObjectByName("jaw");
    const pelvis = this.root.getObjectByName("pelvis");
    if (!jaw || !pelvis) {
      this.facingNose = true;
      return;
    }
    const j = new THREE.Vector3();
    const p = new THREE.Vector3();
    jaw.getWorldPosition(j);
    pelvis.getWorldPosition(p);
    this.group.worldToLocal(j);
    this.group.worldToLocal(p);
    // Board nose is local +Z. If the snout sits behind the pelvis, turn the rider around.
    if (j.z < p.z) this.root.rotation.y = Math.PI;
    this.facingNose = true;
  }

  faceBoardNose(): void {
    this.alignToNose();
  }

  private plantFeet(root: THREE.Object3D): void {
    root.position.y = 0;
    root.updateMatrixWorld(true);
    const parent = root.parent;
    const inv = new THREE.Matrix4();
    if (parent) inv.copy(parent.matrixWorld).invert();
    const left = root.getObjectByName("footL") ?? root.getObjectByName("foot.L");
    const right = root.getObjectByName("footR") ?? root.getObjectByName("foot.R");
    let minY = Infinity;
    const point = new THREE.Vector3();
    if (left) {
      left.getWorldPosition(point);
      if (parent) point.applyMatrix4(inv);
      minY = Math.min(minY, point.y);
    }
    if (right) {
      right.getWorldPosition(point);
      if (parent) point.applyMatrix4(inv);
      minY = Math.min(minY, point.y);
    }
    const sole = soleY(root, parent, inv);
    if (Number.isFinite(sole)) minY = sole;
    else if (Number.isFinite(minY)) {
      // Foot bones sit at the ankle. Drop the sole onto the deck.
      minY -= 0.04 * Math.max(root.scale.y, 0.001);
    }
    if (Number.isFinite(minY)) root.position.y -= minY;
  }

  private fitToBoard(root: THREE.Object3D): void {
    root.updateMatrixWorld(true);
    const box = bodyBox(root);
    const height = (box.max.y - box.min.y) / Math.max(root.scale.y, 0.001);
    // Skinned bounds can read huge before the first pose. Fall back to the authored height.
    const authored = Number.isFinite(height) && height > 1.2 && height < 2.6 ? height : 1.78;
    // Lake SUP is 3.12 m. A 1.46 m rider keeps the deck readable and the feet on the pad.
    root.scale.setScalar(1.46 / authored);
  }

  private poseFallback(pose: CreaturePose): void {
    if (!this.fallback) return;
    if (pose.mode === "wipeout") {
      this.fallback.rotation.set(0.9, 0.2, 1.15);
      this.paddle.visible = false;
      return;
    }
    if (pose.mode === "ride") {
      this.fallback.rotation.set(-0.12, 0, 0.08);
      this.paddle.visible = false;
      return;
    }
    const twist = pose.strokeActive ? Math.sin(pose.strokePhase * Math.PI * 2) * 0.25 * pose.side : 0;
    this.fallback.rotation.set(0.04, twist, 0);
    this.posePaddle(pose);
  }

  private attachPaddle(root: THREE.Object3D): void {
    this.paddle.visible = false;
    if (this.paddle.parent) this.paddle.parent.remove(this.paddle);
    this.setAuthoredPaddle(root, true);
  }

  private setAuthoredPaddle(root: THREE.Object3D, visible: boolean): void {
    root.traverse((obj) => {
      if (obj.name === "Paddle" || /paddle|shaft|blade|tgrip|cylinder/i.test(obj.name)) obj.visible = visible;
    });
  }

  private posePaddle(pose: CreaturePose): void {
    const riding = pose.mode === "ride" || pose.mode === "wipeout";
    if (this.root) this.setAuthoredPaddle(this.root, !riding);
    if (this.loaded) {
      this.paddle.visible = false;
      return;
    }
    const side = pose.side;
    if (riding) {
      this.paddle.visible = false;
      return;
    }
    this.paddle.visible = true;
    const phase = pose.strokeActive ? pose.strokePhase : 0;
    const reach = pose.strokeActive ? Math.cos(phase * Math.PI * 2) : 0.08;
    const dip = pose.strokeActive && phase > 0.12 && phase < 0.72 ? 0.42 : 0.1;
    // Shaft stays outside the rail. The blade enters the water beside the board.
    this.paddle.position.set(side * 0.58, 0.98 - dip * 0.16, 0.12 + reach * 0.34);
    this.paddle.rotation.set(0.16 + dip * 0.42, 0.02 * side, side * 0.08);
  }

  private clear(): void {
    while (this.group.children.length) this.group.remove(this.group.children[0]);
    this.paddle.parent?.remove(this.paddle);
    this.mixer = null;
    this.actions.clear();
    this.fallback = null;
    this.root = null;
    this.group.scale.setScalar(1);
    this.group.rotation.set(0, 0, 0);
  }
}

function tintCreature(mesh: THREE.Mesh): void {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const mat of mats) {
    const std = mat as THREE.MeshStandardMaterial;
    if (!std?.name) continue;
    if (std.name === "Dorsal") {
      std.color.set("#1a6a68");
      std.emissive = new THREE.Color("#0c3334");
      std.emissiveIntensity = 0.12;
    }
    if (std.name === "Belly") {
      std.color.set("#dcefdc");
      std.emissive = new THREE.Color("#6f9a90");
      std.emissiveIntensity = 0.05;
    }
    if (std.name === "EyeGlow") {
      std.color.set("#fff3a0");
      std.emissive = new THREE.Color("#ffd84a");
      std.emissiveIntensity = 1.15;
    }
    std.roughness = 0.4;
    std.metalness = 0.02;
  }
}

function buildRuntimePaddle(): THREE.Group {
  const paddle = new THREE.Group();
  paddle.name = "runtimePaddle";
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.018, 1.72, 12),
    new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.46 }),
  );
  const grip = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.03, 0.034),
    new THREE.MeshStandardMaterial({ color: 0x1b2428, roughness: 0.4 }),
  );
  grip.position.y = 0.88;
  const blade = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x1f7a74, roughness: 0.32 }),
  );
  blade.scale.set(0.72, 1.35, 0.16);
  blade.position.y = -0.92;
  paddle.add(shaft, grip, blade);
  paddle.position.set(0.64, 0.92, 0.16);
  return paddle;
}

function isPaddleNode(obj: THREE.Object3D): boolean {
  let node: THREE.Object3D | null = obj;
  while (node) {
    if (node.name === "Paddle" || /paddle|shaft|blade|tgrip/i.test(node.name)) return true;
    node = node.parent;
  }
  return false;
}

function bodyBox(root: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible || isPaddleNode(mesh)) return;
    box.expandByObject(mesh);
  });
  return box;
}

function soleY(root: THREE.Object3D, parent: THREE.Object3D | null, inv: THREE.Matrix4): number {
  let minY = Infinity;
  const point = new THREE.Vector3();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible || isPaddleNode(mesh)) return;
    const pos = mesh.geometry?.getAttribute("position");
    if (!pos) return;
    const skinned = mesh as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh) skinned.skeleton.update();
    for (let i = 0; i < pos.count; i += 3) {
      point.fromBufferAttribute(pos, i);
      if (skinned.isSkinnedMesh) skinned.applyBoneTransform(i, point);
      mesh.localToWorld(point);
      if (parent) point.applyMatrix4(inv);
      if (point.y < minY) minY = point.y;
    }
  });
  return minY;
}

function clipFor(pose: CreaturePose): CreatureClip {
  if (pose.mode === "wipeout") return "wipeout";
  if (pose.mode === "ride") return "brace_ride";
  if (pose.strokeActive) return pose.side >= 0 ? "paddle_right" : "paddle_left";
  return "idle_balance";
}
