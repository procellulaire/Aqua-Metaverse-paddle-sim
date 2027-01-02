import "./ui/styles.css";
import * as THREE from "three";
import { fetchConditions, nearestIndex, sampleHour, type ConditionsBundle, type HourSample } from "./data/feeds";
import {
  captureAccessToken,
  emptyProfile,
  fetchRiderProfile,
  loginUrl,
  stripTokenFromUrl,
  TOKEN_KEY,
  type RiderProfile,
} from "./data/profile";
import { cloneBoard, deriveHydro, PRESETS, type BoardShape } from "./physics/board";
import { clamp, fromDirToTravel, waterDensity } from "./physics/constants";
import {
  applyHydroExtras,
  applyLayout,
  applyProduct,
  catchSpeedNeeded,
  configFromPresets,
  extraMassKg,
  FALLBACK_PRESETS,
  loadEfinPresets,
  stepPropulsion,
  trimFromMass,
  waveCelerity,
  type BatteryState,
  type EfinConfig,
  type EfinPresetFile,
  type FinLayoutId,
  type ProductId,
  type PropulsionSample,
} from "./physics/efin";
import { buildSpectrum } from "./physics/spectrum";
import { emptyWaveField, sampleSurface, type WaveField } from "./physics/waves";
import { SurfScene, type CameraMode } from "./render/scene";
import { compareLayouts, type LayoutTrial } from "./sim/compare";
import { coachHint, createRider, stepRider, type InputState, type RiderState } from "./sim/rider";
import { SPOTS, spotById, type Spot } from "./spots";
import { buildTerrain, findLineup, loadBathy, type TerrainModel } from "./terrain/bathymetry";
import { assetUrl } from "./assetUrl";
import { RideDashboard, renderProfile } from "./ui/dashboard";
import { ControlCoach } from "./ui/controls";
import { TAKEOFF_BUFFER_MS, TouchControls, takeoffActive, wantsTouchUi } from "./ui/touch";
import { GameAudio } from "./audio/gameAudio";
import { StrokeClock, strokeDrive } from "./sim/stroke";
import { type HistoricalSwell } from "./data/historicalSwells";
import { SpotSwitchPopup } from "./ui/spotSwitchPopup";

type Drive = "live" | "lakeClassic" | "oceanXL" | "tsunami" | "rogue" | "historical";

const app = document.querySelector("#app")!;
app.innerHTML = `
  <canvas id="viewport"></canvas>
  <div class="hud">
    <div class="panel topbar">
      <div class="brand">
        <h1>Breakline</h1>
        <p id="spotLabel">Sandbanks · Lake Ontario</p>
      </div>
      <div class="session-readout" aria-live="polite">
        <b id="speedReadout">0.0 m/s</b>
        <span id="moveCallout">idle</span>
      </div>
      <div class="modes">
        <button class="mode active" data-cam="follow">Follow</button>
        <button class="mode" data-cam="overhead">Overhead</button>
        <button class="mode" data-cam="fp">Cockpit</button>
        <button class="mode" data-cam="orbit">Free</button>
      </div>
      <div class="profile" id="profile">
        <div class="avatar" id="avatar" aria-label="Rider photo"></div>
        <div class="profile-meta">
          <b id="profileName">Guest</b>
          <button class="tiny" id="signIn" type="button">Sign in</button>
        </div>
      </div>
    </div>
    <div class="panel left">
      <h2>Session</h2>
      <p class="muted" id="honesty"></p>
      <label class="slider">Ride assist
        <select id="assistToggle">
          <option value="1" selected>On — easier takeoff and trim</option>
          <option value="0">Off — stricter timing</option>
        </select>
      </label>
      <label class="slider">Coach hints
        <select id="coachToggle">
          <option value="1" selected>On</option>
          <option value="0">Off</option>
        </select>
      </label>
      <h2>Spots</h2>
      <div id="spots"></div>
      <h2>Drive</h2>
      <div id="drives"></div>
      <p class="muted" id="spotNotes"></p>
      <p class="muted"><a id="demoLink" href="${assetUrl("sandbanks-demo.html")}">Sandbanks HTML5 demo</a></p>
    </div>
    <div class="panel right">
      <h2>Conditions</h2>
      <div id="conditions"></div>
      <h2>Board</h2>
      <div id="presets"></div>
      <div id="editor"></div>
      <div id="efin"></div>
      <div id="hydro"></div>
      <div id="compare"></div>
    </div>
    <div class="play-dock" id="playDock">
      <div class="dock-actions">
        <button class="hud-chip" id="controlsBtn" type="button">Controls</button>
        <button class="hud-chip" id="optionsBtn" type="button">Session</button>
        <button class="hud-chip" id="dashBtn" type="button" hidden>Map</button>
        <button class="hud-chip" id="viewBtn" type="button" hidden>View</button>
        <button class="hud-chip" id="lineupBtn" type="button" hidden>Lineup</button>
        <button class="hud-chip" id="swellBtn" type="button">Ride swell</button>
        <button class="hud-chip" id="muteBtn" type="button" aria-pressed="false">Mute</button>
      </div>
      <div class="dash-chip" id="dashChip">Map and radar</div>
      <div class="panel dashboard" id="dashboard">
        <div class="dash-card">
          <h2>Spot map</h2>
          <canvas id="spotMap" width="160" height="120"></canvas>
        </div>
        <div class="dash-card">
          <h2>Wave radar</h2>
          <canvas id="waveRadar" width="160" height="120"></canvas>
        </div>
      </div>
    </div>
    <div class="ride-status" id="rideStatus">Paddle out</div>
    <div class="wind-flag" id="windHud" aria-hidden="true">
      <canvas id="windFlag" width="148" height="112"></canvas>
    </div>
    <div class="touch-pad" id="touchPad" hidden>
      <div class="touch-cluster touch-left">
        <button type="button" data-hold="left">Left</button>
        <button type="button" data-hold="paddle" class="paddle-btn">Paddle</button>
        <button type="button" data-hold="right">Right</button>
      </div>
      <div class="touch-cluster touch-right">
        <button type="button" data-hold="takeoff" class="popup-btn">Pop up</button>
        <button type="button" data-hold="stall">Stall</button>
        <button type="button" data-hold="pump">Pump</button>
        <button type="button" data-hold="duck" id="duckBtn" hidden>Duck</button>
        <button type="button" data-hold="cutback" id="cutBtn" hidden>Cutback</button>
        <button type="button" id="touchLineup">Lineup</button>
      </div>
    </div>
    <div class="panel controls-panel" id="controlsPanel" hidden></div>
    <div class="efin-hud panel" id="efinhud" hidden></div>
    <div class="panel bottom">
      <div class="scrub">
        <div class="time-label" id="kind">NOW</div>
        <input id="scrub" type="range" min="0" max="1" value="0" />
        <div class="time-label" id="when">loading</div>
      </div>
    </div>
  </div>
  <div class="control-flash" id="controlFlash" hidden></div>
  <div class="spot-switch-overlay" id="spotSwitchPopup" hidden></div>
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
let historical: HistoricalSwell | null = null;
let gamePaused = false;
let switchPopup: SpotSwitchPopup | null = null;
let pendingSwitch: Spot | null = null;
let pendingHistorical: HistoricalSwell | null = null;
let board: BoardShape = cloneBoard(PRESETS.lakeSup);
let rider: RiderState = createRider(0, 80, 0);
let waves: WaveField = emptyWaveField();
let simTime = 0;
let last = performance.now();
const keys = new Set<string>();
let efinFile: EfinPresetFile = FALLBACK_PRESETS;
let efin: EfinConfig = configFromPresets(FALLBACK_PRESETS, "twin", "t200");
efin.enabled = false;
let battery: BatteryState = { remainingWh: efin.battery.capacityWh };
let propulsion: PropulsionSample | null = null;
let throttleSlider = 0;
let thrustUnit: "kgf" | "N" = "kgf";
let trials: LayoutTrial[] = [];
let profile: RiderProfile = emptyProfile();
let dashboard: RideDashboard | null = null;
let coach: ControlCoach | null = null;
let touch: TouchControls | null = null;
let rideAssist = true;
let coachHints = true;
let lineup = { x: 0, z: 80 };
let takeoffUntil = 0;
let touchUi = false;
let lastHud = 0;
const stroke = new StrokeClock();
let strokeSample = stroke.sample();
let holdStrokeAt = 0;
let audio: GameAudio | null = null;
let pointerDown: { x: number; y: number; id: number } | null = null;
let lastStrokeRequest = 0;
const CAM_CYCLE: CameraMode[] = ["follow", "overhead", "fp", "orbit"];

const honesty = document.querySelector("#honesty")!;
honesty.textContent =
  "Approximations: spectral Gerstner field, GEBCO depths with a reconstructed surf-zone slope, McCowan-style breaking. Not a CFD or full Boussinesq model.";

function $(id: string): HTMLElement {
  const sel = id.startsWith("#") ? id : `#${id}`;
  const el = document.querySelector(sel);
  if (!el) throw new Error(`Missing UI node ${sel}`);
  return el as HTMLElement;
}

async function bootProfile(): Promise<void> {
  const token = captureAccessToken(localStorage, window.location.href);
  const cleaned = stripTokenFromUrl(window.location.href);
  if (cleaned !== window.location.href) history.replaceState({}, "", cleaned);
  if (!token) {
    profile = emptyProfile();
    renderProfile(profile);
    return;
  }
  try {
    profile = await fetchRiderProfile(token);
  } catch {
    localStorage.removeItem(TOKEN_KEY);
    profile = emptyProfile();
  }
  renderProfile(profile);
}

function renderSpots(): void {
  $("spots").innerHTML = SPOTS.map(
    (s) =>
      `<button class="spot ${s.track} ${s.id === spot.id ? "active" : ""}" data-spot="${s.id}"><b>${s.name}</b><small>${s.region}</small></button>`,
  ).join("");
  $("spotNotes").textContent = spot.notes;
  $("spotLabel").textContent = `${spot.name} · ${spot.track === "lake" ? "Lake Ontario" : "Ocean"}`;
}

function renderDrives(): void {
  const items: { id: Drive; label: string }[] = [
    { id: "live", label: "Live / scrubber" },
    { id: "lakeClassic", label: "Scenario: SW lake swell" },
    { id: "oceanXL", label: "Scenario: XL groundswell" },
    { id: "tsunami", label: "Scenario: tsunami train" },
    { id: "rogue", label: "Scenario: rogue set" },
  ];
  if (drive === "historical" && historical) {
    items.push({ id: "historical", label: `Past swell: ${historical.date}` });
  }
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
    ${slider("lengthIn", "Length (in)", 68, 132, 0.5)}
    ${slider("widthIn", "Width (in)", 18, 36, 0.05)}
    ${slider("thicknessIn", "Thickness (in)", 2.2, 6.5, 0.025)}
    ${slider("volumeL", "Volume (L)", 24, 260, 0.5)}
    ${slider("rockerNoseIn", "Entry rocker (in)", 3.2, 7.2, 0.1)}
    ${slider("rockerTailIn", "Exit rocker (in)", 1.1, 3.2, 0.1)}
    ${slider("railFullness", "Rail fullness", 0.2, 0.95, 0.01)}
    ${slider("glassWeightKg", "Glass / build weight (kg)", 2.2, 12, 0.1)}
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
  renderEfinEditor();
}

function efinSlider(key: string, label: string, min: number, max: number, step: number, value: number): string {
  return `<label class="slider">${label}<span>${value}</span><input data-efin="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" /></label>`;
}

function renderEfinEditor(): void {
  const r = efinFile.ranges;
  $("efin").innerHTML = `
    <h2>Electric fins</h2>
    <p class="muted">${efinFile.note}</p>
    <label class="slider">Powered module
      <select data-efin="enabled">
        <option value="0" ${efin.enabled ? "" : "selected"}>Off</option>
        <option value="1" ${efin.enabled ? "selected" : ""}>On</option>
      </select>
    </label>
    <label class="slider">Drive preset
      <select data-efin="product">
        ${Object.values(efinFile.products)
          .map((p) => `<option value="${p.id}" ${efin.productId === p.id ? "selected" : ""}>${p.name}</option>`)
          .join("")}
      </select>
    </label>
    <p class="muted">${efinFile.products[efin.productId]?.source ?? ""} Figures remain adjustable estimates.</p>
    <label class="slider">Layout
      <select data-efin="layout">
        ${(["centre", "twin", "thruster", "quad"] as FinLayoutId[])
          .map((v) => `<option value="${v}" ${efin.layout === v ? "selected" : ""}>${v === "centre" ? "single centre" : v} (${efinFile.layouts[v].length})</option>`)
          .join("")}
      </select>
    </label>
    <p class="muted">${
      efin.trackingFin
        ? "Twin default: two drives under the tail, plus an unpowered centre tracking fin."
        : efin.layout === "centre"
          ? "Single centre drive, Bixpy K-1-class or one T200 in the US box."
          : "Adjustable layout estimate."
    }</p>
    <p class="muted">All-up estimate ${efinFile.allUp.totalKg} kg. Cruise ${efinFile.targets.cruiseThrustKgf[0]}–${efinFile.targets.cruiseThrustKgf[1]} kgf at ${efinFile.targets.cruiseSpeedKmh[0]}–${efinFile.targets.cruiseSpeedKmh[1]} km/h, ${efinFile.targets.cruisePowerW[0]}–${efinFile.targets.cruisePowerW[1]} W. Burst ${efinFile.targets.burstThrustKgf[0]}–${efinFile.targets.burstThrustKgf[1]} kgf. Battery ${efinFile.targets.batteryWh[0]}–${efinFile.targets.batteryWh[1]} Wh.</p>
    <label class="slider">Thrust unit
      <select data-efin="thrustUnit">
        <option value="kgf" ${thrustUnit === "kgf" ? "selected" : ""}>kgf</option>
        <option value="N" ${thrustUnit === "N" ? "selected" : ""}>N</option>
      </select>
    </label>
    ${
      thrustUnit === "N"
        ? efinSlider("maxThrustN", "Max thrust per unit (N, estimate)", r.maxThrustKgf[0] * 9.80665, r.maxThrustKgf[1] * 9.80665, 1, Number((efin.maxThrustKgf * 9.80665).toFixed(0)))
        : efinSlider("maxThrustKgf", "Max thrust per unit (kgf, estimate)", r.maxThrustKgf[0], r.maxThrustKgf[1], 0.1, efin.maxThrustKgf)
    }
    <p class="muted">Per-unit max is ${(efin.maxThrustKgf).toFixed(1)} kgf · ${(efin.maxThrustKgf * 9.80665).toFixed(0)} N. Adjustable estimate.</p>
    ${efinSlider("electricalPowerW", "Electrical power per unit (W, estimate)", r.electricalPowerW[0], r.electricalPowerW[1], 10, efin.electricalPowerW)}
    ${efinSlider("efficiency", "Efficiency (estimate)", r.efficiency[0], r.efficiency[1], 0.01, efin.efficiency)}
    ${efinSlider("unpoweredDrag", "Unpowered added drag (estimate)", r.unpoweredDrag[0], r.unpoweredDrag[1], 0.0005, efin.unpoweredDrag)}
    ${efinSlider("unitWeightKg", "Unit weight (kg, estimate)", r.unitWeightKg[0], r.unitWeightKg[1], 0.05, efin.unitWeightKg)}
    ${efin.units
      .map(
        (u, i) => `
      ${efinSlider(`along-${i}`, `${u.id} along length`, r.along[0], r.along[1], 0.01, u.along)}
      ${efinSlider(`offset-${i}`, `${u.id} offset from stringer`, r.offset[0], r.offset[1], 0.01, u.offset)}
    `,
      )
      .join("")}
    ${efinSlider("batteryWh", "Battery (Wh, estimate)", r.batteryWh[0], r.batteryWh[1], 5, efin.battery.capacityWh)}
    ${efinSlider("batteryKg", "Battery weight (kg, estimate)", r.batteryKg[0], r.batteryKg[1], 0.1, efin.battery.weightKg)}
    ${efinSlider("batteryAlong", "Battery placement along length", 0.15, 0.8, 0.01, efin.battery.placementAlong)}
    <label class="slider">Throttle<span>${Math.round(currentThrottle() * 100)}%</span>
      <input id="throttle" data-efin="throttle" type="range" min="0" max="1" step="0.01" value="${throttleSlider}" />
    </label>
    <label class="slider">Differential thrust steering
      <select data-efin="differential">
        <option value="0" ${efin.differential ? "" : "selected"}>Off</option>
        <option value="1" ${efin.differential ? "selected" : ""}>On (twin / quad)</option>
      </select>
    </label>
    <button class="preset" id="runCompare" type="button">Compare twin vs single vs quad on SW lake swell</button>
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
  } else if (drive === "historical" && historical) {
    field.waves = buildSpectrum({
      track: historical.track,
      hs: historical.hsM,
      tp: historical.tpS,
      fromDeg: historical.fromDeg,
      seed: 21,
    });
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
    renderEfinHud();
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
            : drive === "historical" && historical
              ? `${historical.hsM.toFixed(2)} m · ${historical.tpS.toFixed(1)} s · ${historical.fromDeg.toFixed(0)}° past swell${
                  historical.reconstructed ? " · reconstructed" : ""
                }`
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
  renderEfinHud();
  renderCompare();
  $("kind").textContent = drive === "live" ? s.kind.toUpperCase() : drive === "historical" ? "PAST SWELL" : "SCENARIO";
  $("when").textContent = drive === "historical" && historical ? historical.date : s.time.replace("T", " ");
}

function activePeriod(): number {
  if (drive === "lakeClassic") return 5.4;
  if (drive === "oceanXL") return 15;
  if (drive === "historical" && historical) return historical.tpS;
  return currentSample()?.tp ?? (spot.track === "lake" ? 4 : 12);
}

function activeFromDeg(sample: HourSample | null): number {
  if (drive === "lakeClassic") return 225;
  if (drive === "oceanXL") return 310;
  if (drive === "historical" && historical) return historical.fromDeg;
  return sample?.fromDeg ?? spot.idealSwellFromDeg;
}

function renderEfinHud(): void {
  const depth = terrain ? terrain.sampleDepth(rider.x, rider.z) : 2.5;
  const period = activePeriod();
  const celerity = waveCelerity(period, depth);
  const need = catchSpeedNeeded(period, depth, 9);
  const speedKmh = rider.speed * 3.6;
  const match = rider.speed / Math.max(0.2, need);
  const catchLabel = match >= 1 ? "matched — can catch" : match >= 0.85 ? "closing" : "short of catch speed";
  const p = propulsion;
  const loads = rideLoads();
  const allUp = loads.riderKg + loads.suitKg + (currentHydro().massKg);
  $("efinhud").innerHTML = `
    <h2>E-fin HUD</h2>
    <div class="row"><span>Ride</span><b>${rider.mode}</b></div>
    <div class="row"><span>Speed</span><b>${rider.speed.toFixed(2)} m/s · ${speedKmh.toFixed(1)} km/h</b></div>
    <div class="row"><span>Wave celerity</span><b>${celerity.toFixed(2)} m/s · ${(celerity * 3.6).toFixed(1)} km/h</b></div>
    <div class="row"><span>Catch target</span><b>${(need * 3.6).toFixed(1)} km/h · ${catchLabel}</b></div>
    <div class="row"><span>Thrust</span><b>${(p?.thrustN ?? 0).toFixed(0)} N · ${(p?.thrustKgf ?? 0).toFixed(1)} kgf</b></div>
    <div class="row"><span>Power</span><b>${(p?.powerW ?? 0).toFixed(0)} W</b></div>
    <div class="row"><span>Battery</span><b>${((p?.remainingFrac ?? 1) * 100).toFixed(0)}% · ${(p?.runtimeMin ?? 0).toFixed(0)} min</b></div>
    <div class="row"><span>All-up</span><b>${allUp.toFixed(0)} kg estimate</b></div>
    <p class="muted">Catch target 8–10 km/h is an estimate. Thruster numbers are adjustable estimates. Lake and ocean tracks stay separate.</p>
  `;
}

function renderCompare(): void {
  if (!trials.length) {
    $("compare").innerHTML = "";
    return;
  }
  $("compare").innerHTML = `
    <h2>Layout comparison</h2>
    <p class="muted">Same SW lake swell. Twin vs single vs quad, adjustable estimates.</p>
    ${trials
      .map(
        (t) =>
          `<div class="row"><span>${t.layout}</span><b>${t.caught ? `${t.timeToCatchS?.toFixed(1)} s` : "no catch"} · ${t.topSpeed.toFixed(1)} m/s · ${t.layout === "unpowered" ? "paddle" : `${t.runtimeMin.toFixed(0)} min`} · stab ${t.stability.toFixed(2)}</b></div>`,
      )
      .join("")}
  `;
}

function rideLoads(): { riderKg: number; suitKg: number } {
  if (board.lengthIn >= 120 || efin.enabled) {
    return { riderKg: efinFile.allUp.riderKg, suitKg: efinFile.allUp.suitGearKg };
  }
  const s = currentSample();
  return { riderKg: 80, suitKg: (s?.sst ?? 12) < 10 ? 4.2 : 1.2 };
}

function currentHydro() {
  const s = currentSample();
  const rho = waterDensity(spot.track, s?.sst ?? null);
  const chop = spot.track === "lake" ? 0.7 : 0.25;
  const loads = rideLoads();
  const hydro = deriveHydro(board, rho, loads.riderKg, loads.suitKg, chop, extraMassKg(efin, efinFile));
  return applyHydroExtras(hydro, 0, propulsion?.extraDrag ?? 0, trimFromMass(efin, board));
}

function refreshBoardMesh(): void {
  scene.setBoard(board, efin.enabled ? efin : null);
}

function feedsForcedToFail(): boolean {
  return new URLSearchParams(window.location.search).get("failLive") === "1";
}

async function loadCachedOnly(next: Spot): Promise<ConditionsBundle | null> {
  try {
    const res = await fetch(assetUrl(`data/conditions-${next.id}.json`));
    if (!res.ok) return null;
    const cached = (await res.json()) as ConditionsBundle;
    if (cached?.hourly?.time?.length) {
      cached.notes = [...(cached.notes ?? []), "Live feeds failed; using the last cached snapshot."];
      return cached;
    }
  } catch {
    /* no cached snapshot */
  }
  return null;
}

async function loadSpot(
  next: Spot,
  opts: { historical?: HistoricalSwell | null; allowCachedFallback?: boolean; requireLive?: boolean } = {},
): Promise<void> {
  spot = next;
  historical = opts.historical ?? null;
  drive = historical ? "historical" : "live";
  renderSpots();
  renderDrives();
  $("conditions").innerHTML = `<p class="muted">Loading ${spot.name}…</p>`;
  const grid = await loadBathy(spot);
  terrain = buildTerrain(spot, grid);
  scene.setTerrain(spot, terrain);
  const found = findLineup(terrain, spot);
  lineup = { x: found.x, z: found.z };
  rider = createRider(lineup.x, lineup.z, (spot.beachFacingDeg + 180) % 360);
  scene.frameSpot(new THREE.Vector3(lineup.x, 1.5, lineup.z), spot.beachFacingDeg);
  if (spot.track === "lake" && board.name === PRESETS.gun.name) {
    board = cloneBoard(PRESETS.lakeSup);
    refreshBoardMesh();
    renderPresets();
    renderEditor();
  }
  try {
    if (feedsForcedToFail() && opts.requireLive) {
      throw new Error("Live feeds unavailable");
    }
    bundle = await fetchConditions(spot);
    nowIndex = nearestIndex(bundle.hourly.time, spot.timezone);
    hourIndex = nowIndex;
    const scrub = $("scrub") as HTMLInputElement;
    scrub.max = String(Math.max(0, bundle.hourly.time.length - 1));
    scrub.value = String(hourIndex);
  } catch (e) {
    if (opts.allowCachedFallback) {
      bundle = await loadCachedOnly(spot);
      if (bundle) {
        nowIndex = nearestIndex(bundle.hourly.time, spot.timezone);
        hourIndex = nowIndex;
        const scrub = $("scrub") as HTMLInputElement;
        scrub.max = String(Math.max(0, bundle.hourly.time.length - 1));
        scrub.value = String(hourIndex);
      }
    } else {
      bundle = null;
    }
    if (!bundle && !historical) {
      $("conditions").innerHTML = `<p class="warn">Could not load live feeds: ${String(e)}</p>`;
      if (opts.requireLive) throw e;
    }
    if (!bundle && historical) {
      $("conditions").innerHTML = `<p class="warn">Live feeds failed. Riding the selected past swell.</p>`;
    }
  }
  applyDrive(currentSample());
  renderConditions();
}

function promptSpotSwitch(next: Spot): void {
  if (next.id === spot.id) return;
  pendingSwitch = next;
  gamePaused = true;
  switchPopup?.open(next);
}

async function finishSpotSwitch(choice: "live" | "historical" | "continue", event?: HistoricalSwell): Promise<void> {
  const next = pendingSwitch;
  if (!next || !switchPopup) return;
  switchPopup.setBusy(true, choice === "historical" ? "Loading past swell…" : "Loading live data…");
  try {
    if (choice === "historical" && event) {
      await loadSpot(next, { historical: event, allowCachedFallback: true, requireLive: false });
    } else if (choice === "continue") {
      await loadSpot(next, { historical: event ?? null, allowCachedFallback: true, requireLive: false });
      if (!bundle && !historical) {
        drive = next.track === "lake" ? "lakeClassic" : "oceanXL";
        applyDrive(null);
        renderDrives();
        renderConditions();
      }
    } else {
      await loadSpot(next, { requireLive: true });
    }
    pendingSwitch = null;
    pendingHistorical = null;
    switchPopup.close();
    gamePaused = false;
  } catch (e) {
    gamePaused = true;
    switchPopup.showError(`Could not load ${next.name}: ${String(e)}. Retry, continue with cached or fallback conditions, or stay here.`);
  }
}

function bindUi(): void {
  document.body.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const switchChoice = switchPopup?.handleClick(t) ?? null;
    if (switchChoice) {
      if (switchChoice.kind === "stay") {
        pendingSwitch = null;
        pendingHistorical = null;
        switchPopup?.close();
        gamePaused = false;
        return;
      }
      if (switchChoice.kind === "historical") {
        pendingHistorical = switchChoice.event;
        void finishSpotSwitch("historical", switchChoice.event);
        return;
      }
      if (switchChoice.kind === "continue") {
        void finishSpotSwitch("continue", pendingHistorical ?? undefined);
        return;
      }
      pendingHistorical = null;
      void finishSpotSwitch("live");
      return;
    }
    if (gamePaused) return;
    const spotBtn = t.closest("[data-spot]") as HTMLElement | null;
    if (spotBtn?.dataset.spot) {
      promptSpotSwitch(spotById(spotBtn.dataset.spot));
      return;
    }
    const driveBtn = t.closest("[data-drive]") as HTMLElement | null;
    if (driveBtn?.dataset.drive) {
      drive = driveBtn.dataset.drive as Drive;
      if (drive !== "historical") historical = null;
      renderDrives();
      applyDrive(currentSample());
      renderConditions();
    }
    const presetBtn = t.closest("[data-preset]") as HTMLElement | null;
    if (presetBtn?.dataset.preset) {
      const id = presetBtn.dataset.preset;
      board = cloneBoard(id === "lakeSup" ? efinFile.lakeSup : PRESETS[id]);
      if (id === "lakeSup") {
        efin = configFromPresets(efinFile, efinFile.defaultLayout, efinFile.defaultProduct);
        efin.enabled = true;
        battery = { remainingWh: efin.battery.capacityWh };
      }
      refreshBoardMesh();
      renderPresets();
      renderEditor();
      renderConditions();
    }
    if (t.closest("#controlsBtn")) {
      coach?.toggle();
      return;
    }
    if (t.closest("#optionsBtn")) {
      document.querySelector(".hud")?.classList.toggle("options-open");
      t.closest("#optionsBtn")?.classList.toggle("active");
      return;
    }
    if (t.closest("#dashBtn")) {
      document.querySelector(".hud")?.classList.toggle("dash-open");
      t.closest("#dashBtn")?.classList.toggle("active");
      requestAnimationFrame(() => {
        if (!dashboard || !terrain) return;
        dashboard.drawMap(spot, terrain, rider.x, rider.z, rider.heading);
        const sample = currentSample();
        dashboard.drawRadar(
          waves,
          terrain,
          rider.x,
          rider.z,
          rider.heading,
          simTime,
          sample?.fromDeg ?? spot.idealSwellFromDeg,
          activePeriod(),
          performance.now() + 200,
        );
        dashboard.drawFlag(sample?.windFrom ?? null, sample?.windKmh ?? null, performance.now());
      });
      return;
    }
    if (t.closest("#viewBtn")) {
      cycleCamera();
      return;
    }
    if (t.closest("#lineupBtn") || t.closest("#touchLineup")) {
      resetLineup();
      return;
    }
    if (t.closest("#swellBtn")) {
      drive = spot.track === "lake" ? "lakeClassic" : "oceanXL";
      historical = null;
      renderDrives();
      applyDrive(currentSample());
      renderConditions();
      coach?.dismiss();
      (t.closest("#swellBtn") as HTMLElement | null)?.blur();
      return;
    }
    if (t.closest("#muteBtn")) {
      void unlockAudio();
      const muted = audio?.toggleMute() ?? false;
      const btn = $("muteBtn");
      btn.textContent = muted ? "Unmute" : "Mute";
      btn.setAttribute("aria-pressed", muted ? "true" : "false");
      btn.classList.toggle("active", muted);
      return;
    }
    if (t.closest("#signIn")) {
      if (profile.signedIn) {
        localStorage.removeItem(TOKEN_KEY);
        profile = emptyProfile();
        renderProfile(profile);
      } else {
        window.location.href = loginUrl(stripTokenFromUrl(window.location.href));
      }
      return;
    }
    if ((t.closest("#runCompare") as HTMLElement | null) && terrain) {
      trials = compareLayouts(
        board,
        efin,
        efinFile.layouts,
        terrain,
        { x: rider.x, z: rider.z, heading: rider.heading },
        efinFile,
      );
      renderCompare();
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
    if (t.id === "assistToggle") {
      rideAssist = t.value === "1";
      return;
    }
    if (t.id === "coachToggle") {
      coachHints = t.value === "1";
      $("rideStatus").hidden = !coachHints;
      return;
    }
    const efinKey = t.dataset.efin;
    if (efinKey) {
      applyEfinInput(efinKey, t);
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
    refreshBoardMesh();
    renderPresets();
    renderConditions();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter" || e.key.startsWith("Arrow") || e.key === "Tab") e.preventDefault();
    const key = e.key.toLowerCase();
    keys.add(key);
    if ((e.key === " " || key === " ") && !e.repeat) {
      requestStroke("space");
      takeoffUntil = performance.now() + TAKEOFF_BUFFER_MS;
    }
    if (e.key === "Enter" && !e.repeat) takeoffUntil = performance.now() + TAKEOFF_BUFFER_MS;
    if (["w", "a", "s", "d", " ", "shift", "control", "q", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key) || e.key === " ") {
      coach?.dismiss();
    }
    if (key === "v" && !e.repeat) cycleCamera();
    if (key === "r" && !e.repeat) resetLineup();
    if (e.key === "Tab" && !e.repeat) {
      document.querySelector(".hud")?.classList.toggle("options-open");
      $("optionsBtn").classList.toggle("active");
    }
    if (key === "escape") coach?.close();
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
}

function cycleCamera(): void {
  const current = scene.mode === "chase" ? "follow" : scene.mode;
  const next = CAM_CYCLE[(CAM_CYCLE.indexOf(current) + 1) % CAM_CYCLE.length];
  scene.mode = next;
  document.querySelectorAll("[data-cam]").forEach((el) => el.classList.toggle("active", (el as HTMLElement).dataset.cam === next));
}

function resetLineup(): void {
  rider = createRider(lineup.x, lineup.z, (spot.beachFacingDeg + 180) % 360);
  scene.frameSpot(new THREE.Vector3(lineup.x, 1.5, lineup.z), spot.beachFacingDeg);
}

async function unlockAudio(): Promise<void> {
  await audio?.unlock();
}

function requestStroke(source: "space" | "click" | "touch" | "hold"): void {
  if (gamePaused) return;
  const now = performance.now();
  if (source !== "hold" && now - lastStrokeRequest < 90) return;
  lastStrokeRequest = now;
  coach?.dismiss();
  void unlockAudio();
  if (keys.has("a") || keys.has("arrowleft") || touch?.held.has("left")) stroke.setSide(-1);
  else if (keys.has("d") || keys.has("arrowright") || touch?.held.has("right")) stroke.setSide(1);
  stroke.request();
}

function maybeHoldStroke(now: number): void {
  const holding = keys.has("w") || keys.has("arrowup") || Boolean(touch?.held.has("paddle"));
  if (!holding) return;
  if (!stroke.active && now >= holdStrokeAt) {
    requestStroke("hold");
    holdStrokeAt = now + 80;
  }
}

function applyEfinInput(key: string, t: HTMLInputElement): void {
  if (key === "enabled") efin.enabled = t.value === "1";
  else if (key === "layout") {
    efin = applyLayout(efin, efinFile, t.value as FinLayoutId);
    renderEfinEditor();
  } else if (key === "product") {
    efin = applyProduct(efin, efinFile, t.value as ProductId);
    battery = { remainingWh: efin.battery.capacityWh };
    renderEfinEditor();
  } else if (key === "differential") efin.differential = t.value === "1";
  else if (key === "thrustUnit") {
    thrustUnit = t.value === "N" ? "N" : "kgf";
    renderEfinEditor();
  } else if (key === "throttle") throttleSlider = Number(t.value);
  else if (key === "maxThrustKgf") efin.maxThrustKgf = Number(t.value);
  else if (key === "maxThrustN") efin.maxThrustKgf = Number(t.value) / 9.80665;
  else if (key === "electricalPowerW") efin.electricalPowerW = Number(t.value);
  else if (key === "efficiency") efin.efficiency = Number(t.value);
  else if (key === "unpoweredDrag") efin.unpoweredDrag = Number(t.value);
  else if (key === "unitWeightKg") efin.unitWeightKg = Number(t.value);
  else if (key === "batteryWh") {
    efin.battery.capacityWh = Number(t.value);
    battery.remainingWh = Math.min(battery.remainingWh, efin.battery.capacityWh);
  } else if (key === "batteryKg") efin.battery.weightKg = Number(t.value);
  else if (key === "batteryAlong") efin.battery.placementAlong = Number(t.value);
  else if (key.startsWith("along-")) efin.units[Number(key.slice(6))].along = Number(t.value);
  else if (key.startsWith("offset-")) efin.units[Number(key.slice(7))].offset = Number(t.value);
  const span = t.parentElement?.querySelector("span");
  if (span && t.type === "range") span.textContent = key === "throttle" ? `${Math.round(Number(t.value) * 100)}%` : String(t.value);
  refreshBoardMesh();
  renderConditions();
}

function currentThrottle(): number {
  return Math.max(throttleSlider, keys.has("shift") || touch?.held.has("pump") ? 1 : 0);
}

function syncTouchUi(): void {
  touchUi = wantsTouchUi();
  const hud = document.querySelector(".hud");
  hud?.classList.toggle("touch-ui", touchUi);
  touch?.setVisible(touchUi);
  coach?.setScheme(touchUi ? "touch" : "keys");
  const dashBtn = document.querySelector("#dashBtn") as HTMLElement | null;
  const viewBtn = document.querySelector("#viewBtn") as HTMLElement | null;
  const lineupBtn = document.querySelector("#lineupBtn") as HTMLElement | null;
  if (dashBtn) dashBtn.hidden = window.innerWidth > 980;
  if (viewBtn) viewBtn.hidden = window.innerWidth > 980;
  if (lineupBtn) lineupBtn.hidden = true;
  const swellBtn = document.querySelector("#swellBtn") as HTMLElement | null;
  if (swellBtn && window.innerWidth <= 980) swellBtn.classList.add("swell-phone");
}

function inputState(): InputState {
  const left = keys.has("a") || keys.has("arrowleft") || Boolean(touch?.held.has("left"));
  const right = keys.has("d") || keys.has("arrowright") || Boolean(touch?.held.has("right"));
  const now = performance.now();
  return {
    paddle: keys.has("w") || keys.has("arrowup") || Boolean(touch?.held.has("paddle")) || stroke.active,
    left,
    right,
    takeoff: takeoffActive(keys.has("enter"), takeoffUntil, now) || Boolean(touch?.takeoffHeld(now)),
    brake: keys.has("s") || keys.has("arrowdown") || Boolean(touch?.held.has("stall")),
    throttle: currentThrottle(),
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    pump: keys.has("shift") || Boolean(touch?.held.has("pump")),
    duck: keys.has("control") || Boolean(touch?.held.has("duck")),
    cutback: keys.has("q") || Boolean(touch?.held.has("cutback")),
    assist: rideAssist,
    strokePulse: strokeDrive(strokeSample, keys.has("w") || keys.has("arrowup") || Boolean(touch?.held.has("paddle"))),
  };
}

function tick(now: number): void {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (gamePaused) {
    scene.render();
    requestAnimationFrame(tick);
    return;
  }
  simTime += dt;
  const sample = currentSample();
  if (terrain) {
    maybeHoldStroke(now);
    strokeSample = stroke.update(dt);
    if (strokeSample.splash) {
      scene.burstSplash(strokeSample.side);
      audio?.playPaddle();
    }
    const input = inputState();
    const hydroPreview = currentHydro();
    const stepped = stepPropulsion(efin, battery, input.throttle, input.steer, hydroPreview.widthM, dt, efinFile);
    battery = stepped.battery;
    propulsion = { ...stepped.sample, trim: trimFromMass(efin, board) };
    const hydro = currentHydro();
    const loads = rideLoads();
    const catchNeed = catchSpeedNeeded(activePeriod(), terrain.sampleDepth(rider.x, rider.z), 9);
    rider = stepRider(rider, input, hydro, waves, terrain, simTime, dt, sample?.fromDeg ?? spot.idealSwellFromDeg, {
      thrustN: propulsion.thrustN,
      yawNm: propulsion.yawNm,
      massKg: loads.riderKg + loads.suitKg + hydro.massKg,
      catchNeed: rideAssist ? catchNeed * 0.82 : catchNeed,
    });
    const limit = terrain.sizeM / 2 - 36;
    rider.x = clamp(rider.x, -limit, limit);
    rider.z = clamp(rider.z, -limit, limit);
    const surf = sampleSurface(waves, terrain, rider.x, rider.z, simTime);
    const pitch = Math.atan(surf.dz) * 0.65;
    const roll = Math.atan(surf.dx) * 0.65;
    const sit = board.volumeL >= 120 ? 0.28 : 0.14;
    scene.placeBoard(rider.x, surf.height + sit, rider.z, rider.heading, pitch, roll, true);
    scene.setRideLook(rider.mode, rider.wipeTimer);
    scene.updateCreature(dt, {
      mode: rider.mode,
      strokePhase: strokeSample.phase,
      strokeActive: strokeSample.active && rider.mode === "paddle",
      side: strokeSample.side,
    });
    const brk = scene.updateFx(dt, waves, terrain, rider.x, rider.z, simTime, activeFromDeg(sample), rider.heading, rider.mode);
    audio?.setWaveBreak(brk.breaking, Math.max(brk.foam, brk.height));
    touch?.setContext({ foam: surf.foam, riding: rider.mode === "ride" });
    document.querySelector(".hud")?.classList.toggle("wipeout", rider.mode === "wipeout");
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
    if (dashboard) {
      dashboard.drawMap(spot, terrain, rider.x, rider.z, rider.heading);
      dashboard.drawRadar(
        waves,
        terrain,
        rider.x,
        rider.z,
        rider.heading,
        simTime,
        sample?.fromDeg ?? spot.idealSwellFromDeg,
        activePeriod(),
        now,
      );
      dashboard.drawFlag(sample?.windFrom ?? null, sample?.windKmh ?? null, now);
    }
    if (now - lastHud >= 200) {
      lastHud = now;
      renderConditions();
      renderEfinHud();
      $("speedReadout").textContent = `${rider.speed.toFixed(1)} m/s`;
      $("rideStatus").textContent = coachHints
        ? coachHint(rider, surf, rideAssist, touchUi)
        : `${rider.mode} · ${rider.speed.toFixed(1)} m/s`;
      $("moveCallout").textContent = rider.mode === "wipeout" ? "wipeout" : rider.move;
      const swellBtn = document.querySelector("#swellBtn") as HTMLElement | null;
      if (swellBtn) swellBtn.hidden = drive === "lakeClassic" || drive === "oceanXL";
      const next = dashboard?.snapshot().nextEtaS;
      const windKmh = sample?.windKmh;
      $("dashChip").textContent =
        next != null
          ? `Next crest ${next.toFixed(1)} s · ${windKmh != null ? `${windKmh.toFixed(0)} km/h wind` : "wind —"}`
          : windKmh != null
            ? `Open Map for radar`
            : "Open Map for radar";
      $("efinhud").hidden = !efin.enabled;
    }
  }
  scene.render();
  requestAnimationFrame(tick);
}

renderSpots();
renderDrives();
renderPresets();
renderEditor();
bindUi();
renderProfile(profile);
void bootProfile();
try {
  scene = new SurfScene(canvas);
  scene.mode = "follow";
  coach = new ControlCoach($("controlFlash"), $("controlsPanel"), $("controlsBtn"));
  switchPopup = new SpotSwitchPopup($("spotSwitchPopup"));
  touch = new TouchControls($("touchPad"));
  dashboard = new RideDashboard(
    $("spotMap") as HTMLCanvasElement,
    $("waveRadar") as HTMLCanvasElement,
    $("windFlag") as HTMLCanvasElement,
  );
  syncTouchUi();
  window.addEventListener("resize", () => syncTouchUi());
  window.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") {
      touchUi = true;
      syncTouchUi();
    }
  });
  scene.setBoard(board, null);
  audio = new GameAudio();
  audio.attach(scene.camera, scene.breakWave.group);
  void scene.loadCreature(assetUrl("models/creature.glb"));
  void scene.loadBoard(assetUrl("models/board.glb"));
  canvas.addEventListener("pointerdown", (e) => {
    pointerDown = { x: e.clientX, y: e.clientY, id: e.pointerId };
    void unlockAudio();
  });
  canvas.addEventListener("pointerup", (e) => {
    if (!pointerDown || pointerDown.id !== e.pointerId) return;
    const dist = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
    pointerDown = null;
    if (dist < 8 && !gamePaused) requestStroke("click");
  });
  window.addEventListener("keydown", () => {
    void unlockAudio();
  });
  $("touchPad").addEventListener("pointerdown", (e) => {
    const btn = (e.target as HTMLElement).closest("[data-hold='paddle']");
    if (btn) requestStroke("touch");
    void unlockAudio();
  });
  void loadEfinPresets().then((file) => {
    efinFile = file;
    PRESETS.lakeSup = { ...file.lakeSup };
    efin = configFromPresets(file, file.defaultLayout, file.defaultProduct);
    efin.enabled = false;
    battery = { remainingWh: efin.battery.capacityWh };
    renderPresets();
    renderEditor();
  });
  void loadSpot(spot).then(() => {
    requestAnimationFrame(tick);
    coach?.start();
  });
  (window as unknown as { __breakline: unknown }).__breakline = {
    snapshot: () => ({
      spot: spot.id,
      track: spot.track,
      drive,
      board: board.name,
      mode: rider.mode,
      speed: rider.speed,
      heading: rider.heading,
      efinEnabled: efin.enabled,
      layout: efin.layout,
      throttle: currentThrottle(),
      thrustN: propulsion?.thrustN ?? 0,
      powerW: propulsion?.powerW ?? 0,
      remainingWh: battery.remainingWh,
      runtimeMin: propulsion?.runtimeMin ?? 0,
      catchNeed: terrain ? catchSpeedNeeded(activePeriod(), terrain.sampleDepth(rider.x, rider.z), 9) : null,
      product: efin.productId,
      trackingFin: efin.trackingFin,
      speedKmh: rider.speed * 3.6,
      trials,
      profile,
      dashboard: dashboard?.snapshot() ?? null,
      riderX: rider.x,
      riderZ: rider.z,
      move: rider.move,
      assist: rideAssist,
      camera: scene.mode,
      paused: gamePaused,
      historical: historical?.id ?? null,
      popup: switchPopup?.snapshot() ?? null,
      strokes: stroke.strokes,
      splash: scene.splash.visible,
      breakVisible: scene.breakWave.group.visible,
      breakFoam: scene.lastBreak?.foam ?? 0,
      breakX: scene.breakWave.group.position.x,
      breakZ: scene.breakWave.group.position.z,
      breakY: scene.breakWave.group.position.y,
      creature: scene.creature.snapshot(),
      audio: audio?.snapshot() ?? null,
    }),
    stroke: () => requestStroke("click"),
    mute: () => audio?.toggleMute() ?? false,
    selectPreset: (id: string) => {
      const btn = document.querySelector(`[data-preset="${id}"]`) as HTMLButtonElement | null;
      btn?.click();
    },
    setDrive: (id: Drive) => {
      const btn = document.querySelector(`[data-drive="${id}"]`) as HTMLButtonElement | null;
      btn?.click();
    },
    setCam: (id: CameraMode) => {
      const mapped = id === "chase" ? "follow" : id;
      const btn = document.querySelector(`[data-cam="${mapped}"]`) as HTMLButtonElement | null;
      btn?.click();
    },
    setThrottle: (value: number) => {
      throttleSlider = Math.max(0, Math.min(1, value));
      const slider = document.querySelector("#throttle") as HTMLInputElement | null;
      if (slider) {
        slider.value = String(throttleSlider);
        slider.dispatchEvent(new Event("input", { bubbles: true }));
      }
    },
    holdKeys: (list: string[]) => {
      keys.clear();
      for (const k of list) keys.add(k.toLowerCase());
    },
    runCompare: () => {
      (document.querySelector("#runCompare") as HTMLButtonElement | null)?.click();
    },
  };
} catch (err) {
  const msg = document.createElement("pre");
  msg.style.cssText = "position:absolute;left:16px;bottom:80px;color:#e07a6a;z-index:5;white-space:pre-wrap";
  msg.textContent = `WebGL failed to start: ${String(err)}`;
  document.body.appendChild(msg);
}
