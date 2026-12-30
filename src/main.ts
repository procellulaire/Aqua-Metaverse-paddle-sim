import "./ui/styles.css";
import * as THREE from "three";
import { fetchConditions, nearestIndex, sampleHour, type ConditionsBundle, type HourSample } from "./data/feeds";
import { cloneBoard, deriveHydro, PRESETS, type BoardShape } from "./physics/board";
import { clamp, fromDirToTravel, waterDensity } from "./physics/constants";
import { buildSpectrum } from "./physics/spectrum";
import { emptyWaveField, sampleSurface, type WaveField } from "./physics/waves";
import { SurfScene, type CameraMode } from "./render/scene";
import { createRider, stepRider, type InputState, type RiderState } from "./sim/rider";
import { SPOTS, spotById, type Spot } from "./spots";
import { buildTerrain, findLineup, loadBathy, type TerrainModel } from "./terrain/bathymetry";

type Drive = "live" | "lakeClassic" | "oceanXL" | "tsunami" | "rogue";

const app = document.querySelector("#app")!;
app.innerHTML = `
  <canvas id="viewport"></canvas>
  <div class="hud">
    <div class="panel topbar">
      <div class="brand">
        <h1>Breakline</h1>
        <p>Lake Ontario wind swell and ocean breaks, driven by past, live, and forecast feeds.</p>
      </div>
      <div class="honesty" id="honesty"></div>
      <div class="modes">
        <button class="mode active" data-cam="orbit">Orbit</button>
        <button class="mode" data-cam="chase">Chase</button>
        <button class="mode" data-cam="fp">First person</button>
      </div>
    </div>
    <div class="panel left">
      <h2>Spots</h2>
      <div id="spots"></div>
      <h2>Drive</h2>
      <div id="drives"></div>
      <p class="muted" id="spotNotes"></p>
    </div>
    <div class="panel right">
      <h2>Conditions</h2>
      <div id="conditions"></div>
      <h2>Board</h2>
      <div id="presets"></div>
      <div id="editor"></div>
      <div id="hydro"></div>
    </div>
    <div class="panel bottom">
      <div class="scrub">
        <div class="time-label" id="kind">NOW</div>
        <input id="scrub" type="range" min="0" max="1" value="0" />
        <div class="time-label" id="when">loading</div>
      </div>
      <div class="help">Orbit: drag / wheel. Surf: W paddle, A/D turn, Space takeoff, S stall. Lake and ocean use separate wave models.</div>
    </div>
  </div>
`;

const canvas = document.querySelector("#viewport") as HTMLCanvasElement;
let scene: SurfScene;
window.addEventListener("error", (ev) => {
  console.error(ev.error || ev.message);
});

let spot: Spot = SPOTS[0];
let terrain: TerrainModel | null = null;
let bundle: ConditionsBundle | null = null;
let hourIndex = 0;
let nowIndex = 0;
let drive: Drive = "live";
let board: BoardShape = cloneBoard(PRESETS.lakeEgg);
let rider: RiderState = createRider(0, 80, 0);
let waves: WaveField = emptyWaveField();
let simTime = 0;
let last = performance.now();
const keys = new Set<string>();

const honesty = document.querySelector("#honesty")!;
honesty.textContent =
  "Approximations: spectral Gerstner field, GEBCO depths with a reconstructed surf-zone slope, McCowan-style breaking. Not a CFD or full Boussinesq model.";

function $(id: string): HTMLElement {
  const sel = id.startsWith("#") ? id : `#${id}`;
  const el = document.querySelector(sel);
  if (!el) throw new Error(`Missing UI node ${sel}`);
  return el as HTMLElement;
}

function renderSpots(): void {
  $("spots").innerHTML = SPOTS.map(
    (s) =>
      `<button class="spot ${s.track} ${s.id === spot.id ? "active" : ""}" data-spot="${s.id}"><b>${s.name}</b><small>${s.region}</small></button>`,
  ).join("");
  $("spotNotes").textContent = spot.notes;
}

function renderDrives(): void {
  const items: { id: Drive; label: string }[] = [
    { id: "live", label: "Live / scrubber" },
    { id: "lakeClassic", label: "Scenario: SW lake swell" },
    { id: "oceanXL", label: "Scenario: XL groundswell" },
    { id: "tsunami", label: "Scenario: tsunami train" },
    { id: "rogue", label: "Scenario: rogue set" },
  ];
  $("drives").innerHTML = items
    .map((d) => `<button class="preset ${drive === d.id ? "active" : ""}" data-drive="${d.id}">${d.label}</button>`)
    .join("");
}

function renderPresets(): void {
  $("presets").innerHTML = Object.entries(PRESETS)
    .map(
      ([id, p]) =>
        `<button class="preset ${board.name === p.name ? "active" : ""}" data-preset="${id}">${p.name}</button>`,
    )
    .join("");
}

function slider(key: keyof BoardShape, label: string, min: number, max: number, step: number): string {
  const v = board[key] as number;
  return `<label class="slider">${label}<span>${v}</span><input data-key="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${v}" /></label>`;
}

function renderEditor(): void {
  $("editor").innerHTML = `
    ${slider("lengthIn", "Length (in)", 68, 120, 0.5)}
    ${slider("widthIn", "Width (in)", 18, 24, 0.05)}
    ${slider("thicknessIn", "Thickness (in)", 2.2, 3.5, 0.025)}
    ${slider("volumeL", "Volume (L)", 24, 90, 0.5)}
    ${slider("rockerNoseIn", "Entry rocker (in)", 3.2, 7.2, 0.1)}
    ${slider("rockerTailIn", "Exit rocker (in)", 1.1, 3.2, 0.1)}
    ${slider("railFullness", "Rail fullness", 0.2, 0.95, 0.01)}
    ${slider("glassWeightKg", "Glass / build weight (kg)", 2.2, 6.5, 0.1)}
    <label class="slider">Bottom
      <select data-key="bottom">
        ${["flat", "single", "double", "vee", "channels"].map((v) => `<option ${board.bottom === v ? "selected" : ""}>${v}</option>`).join("")}
      </select>
    </label>
    <label class="slider">Tail
      <select data-key="tail">
        ${["squash", "swallow", "pin", "round", "square"].map((v) => `<option ${board.tail === v ? "selected" : ""}>${v}</option>`).join("")}
      </select>
    </label>
    <label class="slider">Fins
      <select data-key="fins">
        ${["single", "twin", "thruster", "quad", "five"].map((v) => `<option ${board.fins === v ? "selected" : ""}>${v}</option>`).join("")}
      </select>
    </label>
    <label class="slider">Construction
      <select data-key="construction">
        ${["pu", "eps", "xps"].map((v) => `<option ${board.construction === v ? "selected" : ""}>${v}</option>`).join("")}
      </select>
    </label>
  `;
}

function currentSample(): HourSample | null {
  if (!bundle) return null;
  return sampleHour(bundle, hourIndex, nowIndex);
}

function applyDrive(sample: HourSample | null): void {
  const field = emptyWaveField();
  if (drive === "lakeClassic") {
    field.waves = buildSpectrum({
      track: "lake",
      hs: 1.15,
      tp: 5.4,
      fromDeg: 225,
      windMs: 9,
      windFromDeg: 20,
      seed: 42,
    });
  } else if (drive === "oceanXL") {
    field.waves = buildSpectrum({
      track: "ocean",
      hs: 4.2,
      tp: 15,
      fromDeg: 310,
      swellHs: 3.6,
      swellTp: 16,
      swellFrom: 315,
      swell2Hs: 1.1,
      swell2Tp: 11,
      swell2From: 280,
      windSeaHs: 1.2,
      windSeaTp: 7,
      windSeaFrom: 300,
      seed: 7,
    });
  } else if (drive === "tsunami") {
    const base = sample ?? { hs: 1.2, tp: 10, fromDeg: 270, windKmh: 12, windFrom: 250 } as HourSample;
    field.waves = buildSpectrum({
      track: spot.track,
      hs: Math.max(0.4, base.hs),
      tp: base.tp,
      fromDeg: base.fromDeg,
      seed: 3,
    });
    field.scenario = "tsunami";
    field.tsunamiAmp = spot.track === "ocean" ? 2.4 : 0.9;
    field.tsunamiPeriod = 720;
    field.tsunamiFromDeg = spot.beachFacingDeg;
  } else if (drive === "rogue") {
    const base = sample;
    field.waves = buildSpectrum({
      track: spot.track,
      hs: Math.max(0.8, base?.hs ?? 1.4),
      tp: base?.tp ?? (spot.track === "lake" ? 5 : 13),
      fromDeg: base?.fromDeg ?? spot.idealSwellFromDeg,
      seed: 9,
    });
    field.scenario = "rogue";
    field.rogueAmp = spot.track === "ocean" ? 3.8 : 1.4;
    field.roguePeriod = spot.track === "ocean" ? 13 : 5.5;
    field.rogueFromDeg = base?.fromDeg ?? spot.idealSwellFromDeg;
  } else if (sample) {
    field.waves = buildSpectrum({
      track: spot.track,
      hs: Math.max(0.05, sample.hs),
      tp: sample.tp,
      fromDeg: sample.fromDeg,
      windSeaHs: sample.windWaveHs,
      windSeaTp: sample.windWaveTp,
      windSeaFrom: sample.windWaveFrom,
      swellHs: sample.swellHs,
      swellTp: sample.swellTp,
      swellFrom: sample.swellFrom,
      swell2Hs: sample.swell2Hs,
      swell2Tp: sample.swell2Tp,
      swell2From: sample.swell2From,
      windMs: (sample.windKmh ?? 10) / 3.6,
      windFromDeg: sample.windFrom,
      seed: 100 + sample.index,
    });
  }
  waves = field;
}

function fmt(n: number | null | undefined, d = 1, unit = ""): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${n.toFixed(d)}${unit}`;
}

function renderConditions(): void {
  const s = currentSample();
  const hydro = currentHydro();
  if (!s) {
    $("conditions").innerHTML = `<p class="muted">Loading feeds…</p>`;
    return;
  }
  const rideable = spot.track === "lake" ? s.tp >= 3.8 && s.hs >= 0.6 : s.hs >= 0.8;
  const scenarioWave =
    drive === "lakeClassic"
      ? "1.15 m · 5.4 s · 225° scenario"
      : drive === "oceanXL"
        ? "4.20 m · 15.0 s · 310° scenario"
        : drive === "tsunami"
          ? "tsunami train on top of the background sea"
          : drive === "rogue"
            ? "rogue set on top of the background sea"
            : `${fmt(s.hs, 2, " m")} · ${fmt(s.tp, 1, " s")} · ${fmt(s.fromDeg, 0, "°")}`;
  $("conditions").innerHTML = `
    <div><span class="track-pill ${spot.track}">${spot.track} track</span></div>
    <div class="row"><span>Wave</span><b>${scenarioWave}</b></div>
    <div class="row"><span>Wind</span><b>${fmt(s.windKmh, 0, " km/h")} from ${fmt(s.windFrom, 0, "°")}</b></div>
    <div class="row"><span>Air / feels</span><b>${fmt(s.airTemp, 1, "°C")} / ${fmt(s.apparentTemp, 1, "°C")}</b></div>
    <div class="row"><span>Water</span><b>${fmt(s.sst, 1, "°C")}</b></div>
    <div class="row"><span>Cloud / pressure</span><b>${fmt(s.cloud, 0, "%")} · ${fmt(s.pressure, 0, " hPa")}</b></div>
    <div class="row"><span>Density</span><b>${waterDensity(spot.track, s.sst).toFixed(1)} kg/m³</b></div>
    ${spot.track === "lake" && (s.sst ?? 9) < 8 ? `<p class="ice">Cold lake water. Hooded suit weather. Shore ice possible if air stays below freezing.</p>` : ""}
    ${!rideable && drive === "live" ? `<p class="warn">Live sea state is small or short-period. Use a scenario to feel board differences, or scrub to a better hour.</p>` : ""}
    <p class="muted">${bundle?.notes?.[0] ?? ""}</p>
    <p class="muted">${bundle?.hazards?.tsunami ?? ""}</p>
    <p class="muted">${bundle?.hazards?.quakes ?? ""}</p>
  `;
  $("hydro").innerHTML = `
    <div class="row"><span>Paddle sink</span><b>${(hydro.sinkPaddleM * 100).toFixed(1)} cm</b></div>
    <div class="row"><span>Glide / drag</span><b>${hydro.glide.toFixed(2)} / ${hydro.drag.toFixed(3)}</b></div>
    <div class="row"><span>Turn / catch</span><b>${hydro.turnRate.toFixed(2)} / ${hydro.catchEase.toFixed(2)}</b></div>
    <div class="row"><span>Ride</span><b>${rider.mode} · ${rider.speed.toFixed(1)} m/s</b></div>
  `;
  $("kind").textContent = drive === "live" ? s.kind.toUpperCase() : "SCENARIO";
  $("when").textContent = s.time.replace("T", " ");
}

function currentHydro() {
  const s = currentSample();
  const rho = waterDensity(spot.track, s?.sst ?? null);
  const chop = spot.track === "lake" ? 0.7 : 0.25;
  const suit = (s?.sst ?? 12) < 10 ? 4.2 : 1.2;
  return deriveHydro(board, rho, 80, suit, chop);
}

async function loadSpot(next: Spot): Promise<void> {
  spot = next;
  renderSpots();
  $("conditions").innerHTML = `<p class="muted">Loading ${spot.name}…</p>`;
  const grid = await loadBathy(spot);
  terrain = buildTerrain(spot, grid);
  scene.setTerrain(spot, terrain);
  const lineup = findLineup(terrain, spot);
  rider = createRider(lineup.x, lineup.z, (spot.beachFacingDeg + 180) % 360);
  scene.frameSpot(new THREE.Vector3(lineup.x, 1.5, lineup.z), spot.beachFacingDeg);
  if (spot.track === "lake" && board.name === PRESETS.gun.name) {
    board = cloneBoard(PRESETS.lakeEgg);
    scene.setBoard(board);
    renderPresets();
    renderEditor();
  }
  try {
    bundle = await fetchConditions(spot);
    nowIndex = nearestIndex(bundle.hourly.time, spot.timezone);
    hourIndex = nowIndex;
    const scrub = $("scrub") as HTMLInputElement;
    scrub.max = String(Math.max(0, bundle.hourly.time.length - 1));
    scrub.value = String(hourIndex);
  } catch (e) {
    bundle = null;
    $("conditions").innerHTML = `<p class="warn">Could not load live feeds: ${String(e)}</p>`;
  }
  applyDrive(currentSample());
  renderConditions();
}

function bindUi(): void {
  document.body.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const spotBtn = t.closest("[data-spot]") as HTMLElement | null;
    if (spotBtn?.dataset.spot) void loadSpot(spotById(spotBtn.dataset.spot));
    const driveBtn = t.closest("[data-drive]") as HTMLElement | null;
    if (driveBtn?.dataset.drive) {
      drive = driveBtn.dataset.drive as Drive;
      renderDrives();
      applyDrive(currentSample());
      renderConditions();
    }
    const presetBtn = t.closest("[data-preset]") as HTMLElement | null;
    if (presetBtn?.dataset.preset) {
      board = cloneBoard(PRESETS[presetBtn.dataset.preset]);
      scene.setBoard(board);
      renderPresets();
      renderEditor();
      renderConditions();
    }
    const camBtn = t.closest("[data-cam]") as HTMLElement | null;
    if (camBtn?.dataset.cam) {
      scene.mode = camBtn.dataset.cam as CameraMode;
      document.querySelectorAll("[data-cam]").forEach((el) => el.classList.toggle("active", el === camBtn));
    }
  });
  document.body.addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === "scrub") {
      hourIndex = Number(t.value);
      applyDrive(currentSample());
      renderConditions();
      return;
    }
    const key = t.dataset.key as keyof BoardShape | undefined;
    if (!key) return;
    if (t.tagName === "SELECT") {
      (board as any)[key] = t.value;
    } else {
      (board as any)[key] = Number(t.value);
      const span = t.parentElement?.querySelector("span");
      if (span) span.textContent = String(board[key]);
    }
    board.name = "Custom";
    scene.setBoard(board);
    renderPresets();
    renderConditions();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key.startsWith("Arrow")) e.preventDefault();
    keys.add(e.key.toLowerCase());
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
}

function inputState(): InputState {
  return {
    paddle: keys.has("w") || keys.has("arrowup"),
    left: keys.has("a") || keys.has("arrowleft"),
    right: keys.has("d") || keys.has("arrowright"),
    takeoff: keys.has(" ") || keys.has("shift"),
    brake: keys.has("s") || keys.has("arrowdown"),
  };
}

function tick(now: number): void {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  simTime += dt;
  const sample = currentSample();
  if (terrain) {
    const hydro = currentHydro();
    rider = stepRider(rider, inputState(), hydro, waves, terrain, simTime, dt, sample?.fromDeg ?? spot.idealSwellFromDeg);
    const surf = sampleSurface(waves, terrain, rider.x, rider.z, simTime);
    const pitch = Math.atan(surf.dz) * 0.65;
    const roll = Math.atan(surf.dx) * 0.65;
    scene.placeBoard(rider.x, surf.height + 0.08, rider.z, rider.heading, pitch, roll, scene.mode !== "fp");
    scene.setWaves(waves.waves, simTime);
    const wind = fromDirToTravel(sample?.windFrom ?? 270);
    const windMs = (sample?.windKmh ?? 8) / 3.6;
    const hour = sample ? Number(sample.time.slice(11, 13)) + Number(sample.time.slice(14, 16)) / 60 : 12;
    const night = hour < 6.5 || hour > 19.5 ? 1 : hour < 8 || hour > 17.5 ? 0.35 : 0;
    const air = sample?.airTemp ?? 0;
    const water = sample?.sst ?? 6;
    scene.setWeather({
      cloud: (sample?.cloud ?? 40) / 100,
      night,
      cold: clamp((6 - air) / 16, 0, 1),
      ice: spot.track === "lake" && air < -2 && water < 4 ? 0.28 : 0,
      windX: wind.x * windMs,
      windZ: wind.z * windMs,
      fog: clamp(((sample?.cloud ?? 0) / 100) * 0.4 + (air < 0 ? 0.25 : 0), 0, 1),
    });
    scene.updateCamera(scene.board.position, rider.heading);
    if (Math.floor(now / 250) !== Math.floor((now - dt * 1000) / 250)) renderConditions();
  }
  scene.render();
  requestAnimationFrame(tick);
}

renderSpots();
renderDrives();
renderPresets();
renderEditor();
bindUi();
try {
  scene = new SurfScene(canvas);
  scene.setBoard(board);
  void loadSpot(spot).then(() => requestAnimationFrame(tick));
} catch (err) {
  const msg = document.createElement("pre");
  msg.style.cssText = "position:absolute;left:16px;bottom:80px;color:#e07a6a;z-index:5;white-space:pre-wrap";
  msg.textContent = `WebGL failed to start: ${String(err)}`;
  document.body.appendChild(msg);
}
