import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { BoardShape } from "../physics/board";
import type { EfinConfig } from "../physics/efin";
import type { WaveComponent } from "../physics/spectrum";
import type { TerrainModel } from "../terrain/bathymetry";
import type { Spot } from "../spots";
import { buildBoardMesh } from "./boardMesh";
import { CreatureAvatar, type CreaturePose } from "./creature";
import { BreakWave, findBreak, SplashFx, type BreakSample } from "./fx";
import { buildScenery, lookFor } from "./scenery";
import { skyFragment, skyVertex, waterFragment, waterVertex } from "./shaders";
import type { AvatarId } from "./avatarMesh";
import type { DepthField, WaveField } from "../physics/waves";

export type CameraMode = "follow" | "overhead" | "fp" | "orbit" | "chase";

export class SurfScene {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  water!: THREE.Mesh;
  nearWater: THREE.Mesh | null = null;
  farWater: THREE.Mesh | null = null;
  terrainMesh!: THREE.Mesh;
  board = new THREE.Group();
  creature = new CreatureAvatar();
  surfer = this.creature.group;
  splash = new SplashFx();
  breakWave = new BreakWave();
  skyMat: THREE.ShaderMaterial;
  sky: THREE.Mesh;
  waterMat: THREE.ShaderMaterial;
  wind: THREE.Points;
  ice: THREE.Mesh;
  fill: THREE.DirectionalLight;
  mode: CameraMode = "follow";
  orbit = { theta: 0.9, phi: 1.18, radius: 28, target: new THREE.Vector3() };
  look = { yaw: 0, pitch: 0.08, distance: 5.7 };
  wipe = 0;
  rideMode: "paddle" | "ride" | "wipeout" = "paddle";
  private depthTex: THREE.DataTexture | null = null;
  private heightAt: ((x: number, z: number) => number) | null = null;
  private waterLevel = 0;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private scenery: THREE.Group | null = null;
  private avatarId: AvatarId = "lakeWinter";
  lastBreak: BreakSample | null = null;
  private breakHold = 0;
  private heldBreak: BreakSample | null = null;
  private lastWaves: WaveField | null = null;
  private photoBoard: THREE.Object3D | null = null;
  private boardShape: BoardShape | null = null;
  private deckY = 0.12;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false,
    });
    const gl = this.renderer.getContext();
    if (!gl) throw new Error("WebGL context is unavailable");
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x809ea3, 1);
    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 24000);
    this.scene.fog = new THREE.FogExp2(0x809ea3, 0.0048);

    const hemi = new THREE.HemisphereLight(0xe7f4ff, 0x3d5a52, 0.95);
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.85);
    sun.position.set(80, 120, 40);
    this.fill = new THREE.DirectionalLight(0xf4fbff, 0.55);
    const rim = new THREE.DirectionalLight(0xd7eef6, 0.7);
    rim.position.set(-60, 40, -80);
    this.scene.add(hemi, sun, this.fill, this.fill.target, rim);

    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3) },
        uCloud: { value: 0.3 },
        uNight: { value: 0 },
        uCold: { value: 0 },
      },
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(16000, 24, 16), this.skyMat);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    this.waterMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCount: { value: 0 },
        uWaveA: { value: Array.from({ length: 24 }, () => new THREE.Vector4()) },
        uWaveB: { value: Array.from({ length: 24 }, () => new THREE.Vector4()) },
        uDepth: { value: null },
        uSize: { value: 1400 },
        uHalf: { value: 700 },
        uDeep: { value: new THREE.Color(0x0b3a44) },
        uShallow: { value: new THREE.Color(0x3d8f86) },
        uSky: { value: new THREE.Color(0x7f9ea0) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.2) },
        uLake: { value: 1 },
      },
      vertexShader: waterVertex,
      fragmentShader: waterFragment,
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    this.waterMat.depthWrite = true;

    const windGeo = new THREE.BufferGeometry();
    const n = 400;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 600;
      pos[i * 3 + 1] = 4 + Math.random() * 30;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 600;
    }
    windGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.wind = new THREE.Points(windGeo, new THREE.PointsMaterial({ color: 0xdde8ea, size: 0.6, transparent: true, opacity: 0.35 }));
    this.scene.add(this.wind);

    this.ice = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0xd7eef8, transparent: true, opacity: 0, roughness: 0.3 }),
    );
    this.ice.rotation.x = -Math.PI / 2;
    this.ice.position.y = 0.05;
    this.ice.visible = false;
    this.scene.add(this.ice);

    this.splash.group.renderOrder = 4;
    this.breakWave.group.renderOrder = 1;
    this.creature.group.renderOrder = 3;
    this.board.renderOrder = 2;
    this.scene.add(this.splash.group, this.breakWave.group);
    this.bindPointer(canvas);
    window.addEventListener("resize", () => this.resize());
  }

  async loadCreature(url: string): Promise<boolean> {
    const ok = await this.creature.load(url);
    this.surfer = this.creature.group;
    if (this.board && !this.board.children.includes(this.surfer)) {
      this.board.add(this.surfer);
      this.surfer.position.set(0, this.deckY - 0.02, 0.04);
    }
    this.creature.faceBoardNose();
    return ok;
  }

  async loadBoard(url: string): Promise<boolean> {
    try {
      const gltf = await new GLTFLoader().loadAsync(url);
      this.photoBoard = gltf.scene;
      this.photoBoard.name = "photoBoard";
      this.photoBoard.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.renderOrder = 2;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          const std = mat as THREE.MeshStandardMaterial;
          std.side = THREE.DoubleSide;
          if (std.map) {
            std.map.colorSpace = THREE.SRGBColorSpace;
            std.roughness = Math.min(std.roughness ?? 0.42, 0.46);
            std.metalness = 0.03;
            std.needsUpdate = true;
          }
        }
      });
      this.applyPhotoBoard();
      return true;
    } catch (err) {
      console.warn("Board GLB failed, using shaped mesh", err);
      return false;
    }
  }

  private bindPointer(canvas: HTMLCanvasElement): void {
    canvas.addEventListener("pointerdown", (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    window.addEventListener("pointerup", () => {
      this.dragging = false;
    });
    window.addEventListener("pointermove", (e) => {
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      if (this.mode === "orbit") {
        if (!this.dragging) return;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.orbit.theta -= dx * 0.005;
        this.orbit.phi = Math.max(0.15, Math.min(1.45, this.orbit.phi + dy * 0.005));
        return;
      }
      if (e.target !== canvas) return;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      if (!this.dragging) return;
      if (this.mode === "follow" || this.mode === "chase" || this.mode === "fp") {
        this.look.yaw -= dx * 0.0045;
        this.look.pitch = Math.max(-0.35, Math.min(0.55, this.look.pitch + dy * 0.003));
      }
    });
    canvas.addEventListener("pointerenter", (e) => {
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    canvas.addEventListener(
      "wheel",
      (e) => {
        if (this.mode === "orbit") {
          this.orbit.radius = Math.max(16, Math.min(420, this.orbit.radius * (e.deltaY > 0 ? 1.08 : 0.92)));
          return;
        }
        this.look.distance = Math.max(2.8, Math.min(16, this.look.distance * (e.deltaY > 0 ? 1.08 : 0.92)));
      },
      { passive: true },
    );
  }

  resize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  setAvatar(id: AvatarId): void {
    this.avatarId = id;
    if (!this.creature.loaded) this.creature.useFallback(id);
    this.surfer = this.creature.group;
  }

  setBoard(shape: BoardShape, efin?: EfinConfig | null): void {
    this.scene.remove(this.board);
    const nextAvatar: AvatarId =
      shape.lengthIn >= 120 ? "supPaddler" : shape.lengthIn >= 112 && shape.widthIn < 21 ? "bigWave" : this.avatarId;
    if (nextAvatar !== this.avatarId || !this.surfer) this.setAvatar(nextAvatar);
    this.boardShape = shape;
    this.board = buildBoardMesh(shape, efin);
    this.board.renderOrder = 2;
    this.board.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) mesh.renderOrder = 2;
    });
    this.board.add(this.surfer);
    this.surfer.position.set(0, this.deckY - 0.02, 0.04);
    this.scene.add(this.board);
    this.applyPhotoBoard();
    this.creature.faceBoardNose();
  }

  private applyPhotoBoard(): void {
    if (!this.photoBoard || !this.boardShape || !this.board) return;
    for (const child of this.board.children) {
      if (child !== this.surfer && child !== this.photoBoard) child.visible = false;
    }
    if (!this.board.children.includes(this.photoBoard)) this.board.add(this.photoBoard);
    const length = this.boardShape.lengthIn * 0.0254;
    const width = this.boardShape.widthIn * 0.0254;
    // Keep the inflatable scan thickness so the rails read as a board, not a slab.
    this.photoBoard.scale.set(width / 0.776, 1, length / 3.12);
    this.photoBoard.position.set(0, 0, 0);
    this.photoBoard.rotation.set(0, 0, 0);
    this.deckY = 0.36;
    this.surfer.position.y = this.deckY - 0.02;
  }

  setTerrain(spot: Spot, terrain: TerrainModel): void {
    this.heightAt = (x, z) => terrain.sampleHeight(x, z);
    this.waterLevel = terrain.waterLevelMsl;
    if (this.terrainMesh) this.scene.remove(this.terrainMesh);
    if (this.water) this.scene.remove(this.water);
    if (this.scenery) this.scene.remove(this.scenery);
    this.scenery = buildScenery(spot, terrain);
    this.scene.add(this.scenery);
    const look = lookFor(spot);
    this.avatarId = spot.track === "lake" ? "lakeWinter" : "oceanShort";
    const previous = this.surfer;
    this.setAvatar(this.avatarId);
    this.board.remove(previous);
    this.board.add(this.surfer);
    this.surfer.position.set(0, this.deckY - 0.02, 0.04);
    const res = terrain.resolution;
    const geo = new THREE.PlaneGeometry(terrain.sizeM, terrain.sizeM, res - 1, res - 1);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = terrain.sampleHeight(x, z) - terrain.waterLevelMsl;
      pos.setY(i, h);
      const land = h > 0.15;
      if (land) {
        const sand = new THREE.Color(look.sand);
        colors[i * 3] = sand.r;
        colors[i * 3 + 1] = sand.g;
        colors[i * 3 + 2] = sand.b;
      } else {
        const wet = new THREE.Color(look.rock);
        colors[i * 3] = wet.r * 0.55;
        colors[i * 3 + 1] = wet.g * 0.55;
        colors[i * 3 + 2] = wet.b * 0.5;
      }
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    this.terrainMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    this.scene.add(this.terrainMesh);

    const depthData = new Float32Array(res * res);
    for (let i = 0; i < res * res; i++) depthData[i] = Math.min(1, terrain.depths[i] / 40);
    this.depthTex = new THREE.DataTexture(depthData, res, res, THREE.RedFormat, THREE.FloatType);
    this.depthTex.needsUpdate = true;
    this.depthTex.minFilter = THREE.LinearFilter;
    this.depthTex.magFilter = THREE.LinearFilter;
    this.waterMat.uniforms.uDepth.value = this.depthTex;
    this.waterMat.uniforms.uSize.value = terrain.sizeM;
    this.waterMat.uniforms.uHalf.value = terrain.sizeM / 2;

    const waterGeo = new THREE.PlaneGeometry(terrain.sizeM, terrain.sizeM, 512, 512);
    waterGeo.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(waterGeo, this.waterMat);
    this.water.renderOrder = 0;
    this.water.frustumCulled = false;
    this.water.visible = false;
    this.scene.add(this.water);
    if (this.nearWater) this.scene.remove(this.nearWater);
    if (this.farWater) this.scene.remove(this.farWater);
    const nearGeo = new THREE.PlaneGeometry(720, 720, 240, 240);
    nearGeo.rotateX(-Math.PI / 2);
    this.nearWater = new THREE.Mesh(nearGeo, this.waterMat);
    this.nearWater.renderOrder = 0;
    this.nearWater.frustumCulled = false;
    this.nearWater.position.y = 0.0;
    this.scene.add(this.nearWater);
    const farGeo = new THREE.PlaneGeometry(48000, 48000, 64, 64);
    farGeo.rotateX(-Math.PI / 2);
    this.farWater = new THREE.Mesh(farGeo, this.waterMat);
    this.farWater.renderOrder = 0;
    this.farWater.frustumCulled = false;
    this.farWater.position.y = 0.0;
    this.scene.add(this.farWater);

    this.waterMat.uniforms.uDeep.value.set(look.waterDeep);
    this.waterMat.uniforms.uShallow.value.set(look.waterShallow);
    this.waterMat.uniforms.uLake.value = spot.track === "lake" ? 1 : 0;
  }

  setWaves(waves: WaveComponent[], time: number): void {
    this.waterMat.uniforms.uTime.value = time;
    this.waterMat.uniforms.uCount.value = waves.length;
    for (let i = 0; i < 24; i++) {
      const a = this.waterMat.uniforms.uWaveA.value[i] as THREE.Vector4;
      const b = this.waterMat.uniforms.uWaveB.value[i] as THREE.Vector4;
      const w = waves[i];
      if (!w) {
        a.set(0, 0, 0, 0);
        b.set(0, 0, 1, 0);
      } else {
        a.set(w.amp, w.omega, w.dirX, w.dirZ);
        b.set(w.phase, w.steep, w.k, 0);
      }
    }
  }

  setWeather(opts: { cloud: number; night: number; cold: number; ice: number; windX: number; windZ: number; fog: number }): void {
    this.skyMat.uniforms.uCloud.value = opts.cloud;
    this.skyMat.uniforms.uNight.value = opts.night;
    this.skyMat.uniforms.uCold.value = opts.cold;
    (this.ice.material as THREE.MeshStandardMaterial).opacity = opts.ice;
    this.ice.visible = opts.ice > 0.01;
    const fog = this.scene.fog as THREE.FogExp2;
    fog.density = 0.0046 + opts.fog * 0.0005;
    fog.color.set(opts.cold > 0.4 ? 0xb7c6cc : 0x809ea3);
    this.renderer.setClearColor(opts.cold > 0.4 ? 0xb7c6cc : 0x809ea3, 1);
    this.waterMat.uniforms.uSky.value.set(opts.cold > 0.4 ? 0xb7c6cc : 0x809ea3);
    const attr = this.wind.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) {
      let x = attr.getX(i) + opts.windX * 0.4;
      let z = attr.getZ(i) + opts.windZ * 0.4;
      if (x > 300) x -= 600;
      if (x < -300) x += 600;
      if (z > 300) z -= 600;
      if (z < -300) z += 600;
      attr.setXYZ(i, x, attr.getY(i), z);
    }
    attr.needsUpdate = true;
    (this.wind.material as THREE.PointsMaterial).opacity = 0.15 + Math.min(0.5, Math.hypot(opts.windX, opts.windZ) * 0.03);
  }

  placeBoard(x: number, y: number, z: number, heading: number, pitch: number, roll: number, visibleRider: boolean): void {
    this.board.position.set(x, y, z);
    this.board.rotation.set(pitch, heading, roll, "YXZ");
    this.surfer.visible = visibleRider;
  }

  setRideLook(mode: "paddle" | "ride" | "wipeout", wipeTimer: number): void {
    this.rideMode = mode;
    this.wipe = mode === "wipeout" ? Math.max(0.15, wipeTimer) : 0;
    this.surfer.scale.set(1, 1, 1);
    this.surfer.rotation.set(0, 0, 0);
    if (mode === "wipeout") {
      this.surfer.position.set(0.12, this.deckY - 0.02, 0.02);
      return;
    }
    if (mode === "ride") {
      const portrait = typeof window !== "undefined" && window.innerWidth <= 980 && window.innerHeight > window.innerWidth;
      // Sit the board on the wave face, nose dropping toward the trough.
      this.board.position.y += portrait ? 0.55 : 0.62;
      this.board.rotateX(portrait ? -0.42 : -0.48);
      this.board.rotateZ(0.05);
      this.surfer.position.set(0, this.deckY - 0.01, -0.04);
      this.surfer.rotation.y = 0;
      return;
    }
    // Keep the deck above the chop so the rails stay visible while paddling.
    this.board.position.y += 0.42;
    this.surfer.position.set(0, this.deckY - 0.02, 0.02);
  }

  updateCreature(dt: number, pose: CreaturePose): void {
    this.creature.update(dt, pose);
  }

  burstSplash(side: number): void {
    const origin = new THREE.Vector3(side * 0.72, -0.08, 0.18);
    this.board.localToWorld(origin);
    this.splash.burst(origin.x, origin.y, origin.z);
  }

  updateFx(
    dt: number,
    waves: WaveField,
    depth: DepthField,
    riderX: number,
    riderZ: number,
    time: number,
    fromDeg: number,
    heading = 0,
    mode: "paddle" | "ride" | "wipeout" = "paddle",
  ): BreakSample {
    this.splash.update(dt);
    if (waves !== this.lastWaves) {
      this.lastWaves = waves;
      this.breakHold = 0;
      this.heldBreak = null;
    }
    let brk = findBreak(waves, depth, riderX, riderZ, time, fromDeg, heading);
    if (brk.breaking) {
      this.heldBreak = { ...brk };
      this.breakHold = 0.45;
    } else if (this.breakHold > 0 && this.heldBreak) {
      this.breakHold -= dt;
      brk = { ...this.heldBreak, breaking: true };
    } else {
      this.heldBreak = null;
      this.breakHold = 0;
    }
    brk.y = Math.max(0.06, brk.y);
    const portrait = typeof window !== "undefined" && window.innerWidth <= 980 && window.innerHeight > window.innerWidth;
    const riding = mode === "ride";
    if (brk.breaking || riding) {
      brk.breaking = riding ? true : brk.breaking;
      if (riding) {
        // Local +Z is the lip and trough. Sit the board on that face, lip behind, trough ahead of the nose.
        const faceZ = portrait ? -1.55 : -1.85;
        const scale = portrait ? 0.62 : 0.70;
        const yaw = Math.PI - heading;
        brk.x = riderX - Math.sin(yaw) * faceZ;
        brk.z = riderZ - Math.cos(yaw) * faceZ;
        brk.y = -0.72;
        brk.foam = Math.max(brk.foam, 0.86);
        brk.height = Math.max(brk.height, 1.6);
        this.breakWave.group.userData.rideScale = scale;
      } else {
        const ahead = portrait ? 16 : 18;
        brk.x = riderX + Math.sin(heading) * ahead;
        brk.z = riderZ - Math.cos(heading) * ahead;
        brk.y = 0.03;
      }
    }
    this.breakWave.update(brk, time);
    if (brk.breaking) {
      const rideScale = Number(this.breakWave.group.userData.rideScale) || (portrait ? 0.62 : 0.70);
      this.breakWave.group.scale.setScalar(riding ? rideScale : portrait ? 0.72 : 0.86);
    }
    // Local +Z is the lip. heading 0 travels toward -Z, so wave yaw is pi - heading.
    this.breakWave.group.rotation.set(0, Math.PI - heading, 0);
    this.lastBreak = brk;
    return brk;
  }

  frameSpot(target: THREE.Vector3, beachFacingDeg: number): void {
    this.orbit.target.copy(target);
    this.look.yaw = 0;
    this.look.pitch = 0.08;
    this.look.distance = 5.8;
    // Sit on the water side of the lineup, looking back toward the beach.
    const face = (beachFacingDeg * Math.PI) / 180;
    this.orbit.theta = Math.atan2(Math.sin(face), -Math.cos(face));
    this.orbit.phi = 1.18;
    this.orbit.radius = 28;
    this.camera.position.set(
      target.x + 28 * Math.sin(1.18) * Math.sin(this.orbit.theta),
      target.y + 28 * Math.cos(1.18),
      target.z + 28 * Math.sin(1.18) * Math.cos(this.orbit.theta),
    );
    this.camera.lookAt(target);
  }

  updateCamera(board: THREE.Vector3, heading: number): void {
    const mode = this.mode === "chase" ? "follow" : this.mode;
    if (mode === "orbit") {
      const { theta, phi, radius, target } = this.orbit;
      this.camera.position.set(
        target.x + radius * Math.sin(phi) * Math.sin(theta),
        Math.max(target.y + 6, target.y + radius * Math.cos(phi)),
        target.z + radius * Math.sin(phi) * Math.cos(theta),
      );
      this.liftCameraAboveGround();
      this.camera.lookAt(target);
    } else if (mode === "overhead") {
      const desired = new THREE.Vector3(board.x, board.y + 22, board.z + 0.2);
      if (this.camera.position.distanceTo(desired) > 80) this.camera.position.copy(desired);
      else this.camera.position.lerp(desired, 0.16);
      this.camera.up.set(Math.sin(heading), 0, -Math.cos(heading));
      this.camera.lookAt(board.x, board.y, board.z);
      this.camera.up.set(0, 1, 0);
    } else if (mode === "follow") {
      const portrait = typeof window !== "undefined" && window.innerWidth <= 980 && window.innerHeight > window.innerWidth;
      const riding = this.rideMode === "ride";
      const yaw = heading + this.look.yaw + (portrait ? (riding ? 1.42 : 0.98) : riding ? 1.08 : 0.72);
      const dist = this.look.distance + (portrait ? (riding ? 0.7 : 0.55) : 0.18) + (riding ? (portrait ? 0.4 : 0.35) : 0);
      const height = 1.42 + this.look.pitch * 4.4 + (portrait ? 0.22 : 0.08) + (riding ? (portrait ? 0.55 : 0.48) : 0);
      const desired = new THREE.Vector3(board.x - Math.sin(yaw) * dist, board.y + height, board.z + Math.cos(yaw) * dist);
      if (this.camera.position.distanceTo(desired) > 8) this.camera.position.copy(desired);
      else this.camera.position.lerp(desired, 0.62);
      this.liftCameraAboveGround(1.55);
      this.camera.lookAt(board.x, board.y + (riding ? (portrait ? 0.78 : 0.70) : portrait ? 0.7 : 0.62), board.z);
      this.applyWipeCamera();
    } else {
      const yaw = heading + this.look.yaw;
      const eye = board.clone().add(new THREE.Vector3(-Math.sin(yaw) * 2.7, 1.48, Math.cos(yaw) * 2.7));
      this.camera.position.copy(eye);
      this.liftCameraAboveGround(1.2);
      this.camera.lookAt(
        board.x + Math.sin(yaw) * 3.6,
        board.y + 0.42 + this.look.pitch * 1.8,
        board.z - Math.cos(yaw) * 3.6,
      );
      this.applyWipeCamera();
    }
    this.sky.position.copy(this.camera.position);
    this.fill.position.copy(this.camera.position);
    this.fill.target.position.set(board.x, board.y + 1.1, board.z);
    this.fill.target.updateMatrixWorld();
    if (this.nearWater) {
      this.nearWater.position.x = board.x;
      this.nearWater.position.z = board.z;
    }
  }

  private applyWipeCamera(): void {
    if (this.wipe <= 0) return;
    const shake = Math.min(0.55, this.wipe * 0.28);
    this.camera.position.y -= 0.35 + shake;
    this.camera.position.x += Math.sin(this.wipe * 18) * shake;
    this.camera.rotateZ(Math.sin(this.wipe * 14) * 0.12);
  }

  private liftCameraAboveGround(clearance = 8): void {
    if (!this.heightAt) return;
    const ground = this.heightAt(this.camera.position.x, this.camera.position.z) - this.waterLevel;
    this.camera.position.y = Math.max(this.camera.position.y, ground + clearance, clearance > 4 ? 4 : 1.4);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }
}
