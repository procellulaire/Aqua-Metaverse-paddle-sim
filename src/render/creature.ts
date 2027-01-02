import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { buildAvatar, type AvatarId } from "./avatarMesh";
import { countTriangles } from "./meshCount";

export type CreatureClip = "idle_balance" | "paddle_right" | "paddle_left" | "brace_ride" | "wipeout";

export type CreaturePose = {
  mode: "paddle" | "ride" | "wipeout";
  strokePhase: number;
  strokeActive: boolean;
  side: 1 | -1;
};

export class CreatureAvatar {
  readonly group = new THREE.Group();
  loaded = false;
  clip: CreatureClip = "idle_balance";
  triangles = 0;
  bones = 0;
  facingNose = true;
  private fallback: THREE.Group | null = null;
  private paddlePose: THREE.Object3D | null = null;
  private ridePose: THREE.Object3D | null = null;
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
      const paddlePose = gltf.scene.getObjectByName("RiderPaddle");
      const ridePose = gltf.scene.getObjectByName("RiderRide");
      if (!paddlePose || !ridePose) throw new Error("Rider GLB is missing paddle or ride pose");
      this.clear();
      this.paddlePose = paddlePose;
      this.ridePose = ridePose;
      this.group.add(paddlePose, ridePose);
      // Reparenting moves the poses off gltf.scene, so dress the live group.
      this.group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        tintRider(mesh);
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          const std = mat as THREE.MeshStandardMaterial;
          std.side = THREE.DoubleSide;
          if (std.name === "SuitFill") {
            std.map = null;
            std.color.set("#0c0d0f");
            std.roughness = 0.5;
            std.metalness = 0.02;
            std.needsUpdate = true;
            continue;
          }
          if (mesh.geometry?.getAttribute("color") && !std.map) {
            std.vertexColors = true;
            std.needsUpdate = true;
          }
          if (std.map) {
            std.map.colorSpace = THREE.SRGBColorSpace;
            std.roughness = Math.min(std.roughness ?? 0.45, 0.48);
            std.metalness = 0.04;
            std.needsUpdate = true;
          }
        }
      });
      // Blender -Y facing becomes glTF +Z, which is the board nose.
      paddlePose.rotation.y = 0;
      ridePose.rotation.y = 0;
      paddlePose.scale.setScalar(1.04);
      ridePose.scale.setScalar(1.04);
      this.paddle.visible = false;
      this.loaded = true;
      this.bones = 0;
      this.triangles = countTriangles(this.group);
      this.facingNose = true;
      this.showPose("paddle");
      return true;
    } catch (err) {
      console.warn("Rider GLB failed, using fallback mesh", err);
      this.useFallback("supPaddler");
      return false;
    }
  }

  update(_dt: number, pose: CreaturePose): void {
    this.clip = clipFor(pose);
    if (!this.paddlePose || !this.ridePose) {
      this.poseFallback(pose);
      return;
    }
    this.showPose(pose.mode === "ride" ? "ride" : "paddle");
    const lean = pose.mode === "wipeout" ? 0.9 : pose.strokeActive ? Math.sin(pose.strokePhase * Math.PI * 2) * 0.05 * pose.side : 0;
    this.group.rotation.z = pose.mode === "wipeout" ? 1.05 : 0;
    this.group.rotation.x = pose.mode === "wipeout" ? 0.7 : pose.mode === "ride" ? 0.06 : 0.02;
    if (this.paddlePose) this.paddlePose.rotation.z = lean;
    this.paddle.visible = false;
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

  private showPose(mode: "paddle" | "ride"): void {
    if (this.paddlePose) this.paddlePose.visible = mode === "paddle";
    if (this.ridePose) this.ridePose.visible = mode === "ride";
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

  private posePaddle(pose: CreaturePose): void {
    const side = pose.side;
    if (pose.mode === "ride" || pose.mode === "wipeout") {
      this.paddle.visible = false;
      return;
    }
    this.paddle.visible = true;
    const phase = pose.strokeActive ? pose.strokePhase : 0;
    const reach = pose.strokeActive ? Math.cos(phase * Math.PI * 2) : 0.12;
    const dip = pose.strokeActive && phase > 0.16 && phase < 0.7 ? 0.2 : 0;
    this.paddle.position.set(side * 0.30, 1.28 - dip * 0.16, 0.10 + reach * 0.10);
    this.paddle.rotation.set(0.06 + dip * 0.18, 1.05 * side, side * -0.04);
  }

  private clear(): void {
    while (this.group.children.length) this.group.remove(this.group.children[0]);
    this.paddle.parent?.remove(this.paddle);
    this.fallback = null;
    this.paddlePose = null;
    this.ridePose = null;
    this.group.rotation.set(0, 0, 0);
  }
}

function tintRider(mesh: THREE.Mesh): void {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const mat of mats) {
    const std = mat as THREE.MeshStandardMaterial;
    if (!std?.name) continue;
    if (std.name === "Vertex color") {
      std.color.set("#ffffff");
      std.roughness = 0.52;
      std.metalness = 0.02;
      std.vertexColors = true;
    }
    if (std.name === "Suit" || std.name === "SuitFill") {
      std.color.set(std.name === "SuitFill" ? "#0c0d0f" : "#1b3340");
      std.roughness = 0.5;
      std.metalness = 0.02;
    }
    if (std.name === "Skin") {
      std.color.set("#c49674");
      std.roughness = 0.48;
    }
    if (std.name === "Hair") {
      std.color.set("#1c1612");
      std.roughness = 0.78;
    }
    if (std.name === "Accent") {
      std.color.set("#e07a32");
      std.roughness = 0.4;
    }
    if (std.name === "Boot") {
      std.color.set("#101418");
      std.roughness = 0.58;
    }
    if (std.name === "Eye") {
      std.color.set("#141618");
      std.roughness = 0.28;
    }
    if (std.name === "Shaft" || std.name === "Zip") {
      std.color.set("#12181b");
      std.roughness = 0.38;
    }
    if (std.name === "Blade") {
      std.color.set("#1a6f74");
      std.roughness = 0.32;
    }
    if (std.name === "Shaft") {
      std.color.set("#3a2a1c");
      std.roughness = 0.46;
    }
  }
}

function buildRuntimePaddle(): THREE.Group {
  const paddle = new THREE.Group();
  paddle.name = "runtimePaddle";
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0x1c2428, roughness: 0.38 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 1.92, 14), shaftMat);
  const grip = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.03, 0.036),
    new THREE.MeshStandardMaterial({ color: 0x12181b, roughness: 0.42 }),
  );
  grip.position.y = 0.98;
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0.22);
  bladeShape.quadraticCurveTo(0.16, 0.12, 0.15, -0.12);
  bladeShape.quadraticCurveTo(0.09, -0.32, 0, -0.38);
  bladeShape.quadraticCurveTo(-0.09, -0.32, -0.15, -0.12);
  bladeShape.quadraticCurveTo(-0.16, 0.12, 0, 0.22);
  const blade = new THREE.Mesh(
    new THREE.ExtrudeGeometry(bladeShape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2 }),
    new THREE.MeshStandardMaterial({ color: 0x2ec4c8, roughness: 0.28 }),
  );
  blade.rotation.x = Math.PI / 2;
  blade.rotation.z = 0.08;
  blade.position.set(0, -1.18, 0.02);
  blade.scale.set(1.05, 1.35, 1.1);
  paddle.add(shaft, grip, blade);
  paddle.position.set(0.28, 1.08, 0.22);
  return paddle;
}

function clipFor(pose: CreaturePose): CreatureClip {
  if (pose.mode === "wipeout") return "wipeout";
  if (pose.mode === "ride") return "brace_ride";
  if (pose.strokeActive) return pose.side >= 0 ? "paddle_right" : "paddle_left";
  return "idle_balance";
}
