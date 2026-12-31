import * as THREE from "three";
import { countTriangles } from "./meshCount";
import { neopreneTexture } from "./textures";

export type AvatarId = "lakeWinter" | "oceanShort" | "supPaddler" | "bigWave";

export type AvatarSpec = {
  id: AvatarId;
  name: string;
  suit: string;
  accent: string;
  hood: boolean;
  stance: "surf" | "sup";
};

export const AVATARS: AvatarSpec[] = [
  { id: "lakeWinter", name: "Lake winter", suit: "#1a242c", accent: "#d4653a", hood: true, stance: "surf" },
  { id: "oceanShort", name: "Ocean shortboard", suit: "#16384a", accent: "#e7c56a", hood: false, stance: "surf" },
  { id: "supPaddler", name: "SUP paddler", suit: "#24352c", accent: "#3ec6b0", hood: false, stance: "sup" },
  { id: "bigWave", name: "Big-wave gun", suit: "#101418", accent: "#cfd8dc", hood: true, stance: "surf" },
];

function suitMaterial(hex: string): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    map: neopreneTexture(hex),
    color: hex,
    roughness: 0.62,
    metalness: 0.02,
    sheen: 0.4,
    sheenColor: new THREE.Color(hex),
  });
}

function add(group: THREE.Group, mesh: THREE.Mesh): void {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function limb(
  material: THREE.Material,
  radius: number,
  length: number,
  x: number,
  y: number,
  z: number,
  rotX = 0,
  rotZ = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 12, 28), material);
  mesh.position.set(x, y, z);
  mesh.rotation.x = rotX;
  mesh.rotation.z = rotZ;
  return mesh;
}

export function buildAvatar(id: AvatarId = "lakeWinter"): THREE.Group {
  const spec = AVATARS.find((a) => a.id === id) ?? AVATARS[0];
  const group = new THREE.Group();
  const suit = suitMaterial(spec.suit);
  const accent = new THREE.MeshPhysicalMaterial({ color: spec.accent, roughness: 0.45, metalness: 0.05 });
  const skin = new THREE.MeshPhysicalMaterial({ color: 0xc49674, roughness: 0.48, metalness: 0.0 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x2a211c, roughness: 0.8 });
  const stand = spec.stance === "sup";
  const hip = stand ? 0.92 : 0.62;
  const crouch = stand ? 0 : 0.18;

  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.15, 36, 28), suit);
  pelvis.scale.set(1.15, 0.72, 0.9);
  pelvis.position.set(0, hip, 0.02);
  add(group, pelvis);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, stand ? 0.42 : 0.34, 16, 36), suit);
  torso.position.set(0, hip + (stand ? 0.38 : 0.28), stand ? 0 : 0.04);
  torso.rotation.x = crouch;
  add(group, torso);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.16, 36, 28), suit);
  chest.scale.set(1.25, 0.85, 0.8);
  chest.position.set(0, hip + (stand ? 0.52 : 0.4), stand ? 0.01 : 0.06);
  add(group, chest);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.08, 24), skin);
  neck.position.set(0, hip + (stand ? 0.68 : 0.54), stand ? 0 : 0.05);
  add(group, neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 48, 36), skin);
  head.position.set(0, hip + (stand ? 0.8 : 0.66), stand ? 0.01 : 0.06);
  add(group, head);

  if (spec.hood) {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.122, 48, 36), suit);
    hood.scale.set(1.05, 0.92, 1.08);
    hood.position.copy(head.position);
    hood.position.y += 0.01;
    add(group, hood);
  } else {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 40, 28), hair);
    cap.scale.set(1.02, 0.72, 1.05);
    cap.position.copy(head.position);
    cap.position.y += 0.035;
    add(group, cap);
  }

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 12), eyeMat);
    eye.position.set(side * 0.035, head.position.y + 0.01, head.position.z + 0.09);
    add(group, eye);
  }

  const shoulderY = hip + (stand ? 0.5 : 0.4);
  for (const side of [-1, 1]) {
    add(group, limb(suit, 0.048, stand ? 0.28 : 0.24, side * 0.2, shoulderY - 0.12, stand ? 0.02 : 0.08, stand ? 0.15 : 0.7, side * 0.25));
    add(group, limb(suit, 0.04, stand ? 0.26 : 0.22, side * 0.28, shoulderY - (stand ? 0.38 : 0.28), stand ? 0.08 : 0.2, stand ? 0.2 : 1.05, side * 0.1));
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 24, 18), skin);
    hand.scale.set(0.8, 1.15, 0.7);
    hand.position.set(side * 0.3, shoulderY - (stand ? 0.54 : 0.34), stand ? 0.12 : 0.28);
    add(group, hand);
    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.028, 6, 10), skin);
      finger.position.set(side * 0.3 + (f - 1.5) * 0.012, hand.position.y - 0.03, hand.position.z + 0.02);
      add(group, finger);
    }
  }

  const thighLen = stand ? 0.36 : 0.26;
  const shinLen = stand ? 0.34 : 0.22;
  for (const side of [-1, 1]) {
    add(group, limb(suit, 0.062, thighLen, side * 0.08, hip - thighLen * 0.45, stand ? 0 : 0.06, stand ? 0.05 : 0.85, side * 0.08));
    add(group, limb(suit, 0.048, shinLen, side * 0.09, hip - thighLen - shinLen * 0.35, stand ? 0.01 : 0.16, stand ? 0.02 : -0.35, 0));
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.1, 10, 20), suit);
    boot.rotation.x = Math.PI / 2;
    boot.position.set(side * 0.09, 0.05, stand ? 0.04 : 0.2);
    add(group, boot);
  }

  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.012, 12, 48), accent);
  stripe.rotation.x = Math.PI / 2;
  stripe.position.set(0, hip + (stand ? 0.34 : 0.26), stand ? 0 : 0.04);
  add(group, stripe);

  if (stand) {
    const paddle = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.7, 20), new THREE.MeshStandardMaterial({ color: 0x2c3338, roughness: 0.4 }));
    const blade = new THREE.Mesh(new THREE.SphereGeometry(0.09, 28, 20), accent);
    blade.scale.set(0.55, 1.3, 0.12);
    blade.position.y = -0.85;
    paddle.add(shaft, blade);
    paddle.position.set(0.34, 1.15, 0.05);
    paddle.rotation.z = -0.18;
    group.add(paddle);
  }

  group.userData.avatarId = spec.id;
  group.userData.triangles = countTriangles(group);
  return group;
}

export function avatarById(id: string): AvatarSpec {
  return AVATARS.find((a) => a.id === id) ?? AVATARS[0];
}
