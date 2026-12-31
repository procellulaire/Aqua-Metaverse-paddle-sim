import { assetUrl } from "../assetUrl";
import { fromDirToTravel, wrapDeg } from "../physics/constants";
import { waveCelerity } from "../physics/efin";
import { sampleSurface, type DepthField, type WaveField } from "../physics/waves";
import type { Spot } from "../spots";
import type { TerrainModel } from "../terrain/bathymetry";
import type { RiderProfile } from "../data/profile";

export type Crest = {
  distanceM: number;
  etaS: number;
  heightM: number;
};

export type HeightSample = {
  distanceM: number;
  heightM: number;
};

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

export function compassLabel(deg: number): string {
  return COMPASS[Math.round(wrapDeg(deg) / 45) % 8];
}

export function metersPerDeg(lat: number): { lat: number; lng: number } {
  return { lat: 111320, lng: 111320 * Math.cos((lat * Math.PI) / 180) };
}

export function localToLatLng(spot: Pick<Spot, "lat" | "lng">, x: number, z: number): { lat: number; lng: number } {
  const m = metersPerDeg(spot.lat);
  return { lat: spot.lat - z / m.lat, lng: spot.lng + x / m.lng };
}

export function formatLatLng(lat: number, lng: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(4)}°${ns}  ${Math.abs(lng).toFixed(4)}°${ew}`;
}

export function crestPeaks(samples: HeightSample[], minHeight = 0.08): Crest[] {
  const crests: Crest[] = [];
  for (let i = 1; i < samples.length - 1; i++) {
    const prev = samples[i - 1];
    const cur = samples[i];
    const next = samples[i + 1];
    if (cur.heightM >= prev.heightM && cur.heightM > next.heightM && cur.heightM >= minHeight) {
      crests.push({ distanceM: cur.distanceM, etaS: 0, heightM: cur.heightM });
    }
  }
  return crests;
}

export function upcomingCrests(
  waves: WaveField,
  terrain: DepthField,
  x: number,
  z: number,
  t: number,
  fromDeg: number,
  periodS: number,
  rangeM = 280,
  stepM = 6,
): Crest[] {
  const travel = fromDirToTravel(fromDeg);
  const upX = -travel.x;
  const upZ = -travel.z;
  const samples: HeightSample[] = [];
  for (let d = 0; d <= rangeM; d += stepM) {
    const sx = x + upX * d;
    const sz = z + upZ * d;
    samples.push({ distanceM: d, heightM: sampleSurface(waves, terrain, sx, sz, t).height });
  }
  const depth = Math.max(0.4, terrain.sampleDepth(x, z));
  const celerity = Math.max(0.8, waveCelerity(periodS, depth));
  return crestPeaks(samples).map((crest) => ({
    ...crest,
    etaS: crest.distanceM / celerity,
  }));
}

function fitCanvas(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = Math.max(1, canvas.clientWidth || canvas.width);
  const cssH = Math.max(1, canvas.clientHeight || canvas.height);
  const w = Math.max(1, Math.round(cssW * dpr));
  const h = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Dashboard canvas is unavailable");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function landColor(elev: number, water: number): string {
  const dry = elev - water;
  if (dry > 8) return "#6d7a52";
  if (dry > 2) return "#c2b280";
  if (dry > 0) return "#d8c79a";
  if (dry > -1.2) return "#3f9a8c";
  if (dry > -4) return "#1f6f78";
  if (dry > -12) return "#134e5c";
  return "#0b3040";
}

export class RideDashboard {
  private mapBase: HTMLCanvasElement | null = null;
  private mapSpotId = "";
  private logo = new Image();
  private logoReady = false;
  private lastRadar = 0;
  private crests: Crest[] = [];

  constructor(
    private mapCanvas: HTMLCanvasElement,
    private radarCanvas: HTMLCanvasElement,
    private flagCanvas: HTMLCanvasElement,
  ) {
    this.logo.onload = () => {
      this.logoReady = true;
    };
    this.logo.src = assetUrl("aqua-mark.png");
  }

  snapshot(): { crests: Crest[]; nextEtaS: number | null } {
    return { crests: this.crests, nextEtaS: this.crests[0]?.etaS ?? null };
  }

  drawMap(spot: Spot, terrain: TerrainModel, riderX: number, riderZ: number, headingDeg: number): void {
    if (!this.mapBase || this.mapSpotId !== spot.id) {
      this.mapBase = this.buildMapBase(spot, terrain);
      this.mapSpotId = spot.id;
    }
    const ctx = fitCanvas(this.mapCanvas);
    const w = this.mapCanvas.clientWidth;
    const h = this.mapCanvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.mapBase, 0, 0, w, h);

    const half = terrain.sizeM / 2;
    const px = ((riderX + half) / terrain.sizeM) * w;
    const py = ((riderZ + half) / terrain.sizeM) * h;
    const heading = (headingDeg * Math.PI) / 180;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(heading);
    ctx.fillStyle = "#f4efe2";
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "rgba(8,16,18,0.72)";
    ctx.fillRect(6, 6, 18, 18);
    ctx.fillStyle = "#e7f1ee";
    ctx.font = "11px IBM Plex Sans, sans-serif";
    ctx.fillText("N", 11, 19);

    const here = localToLatLng(spot, riderX, riderZ);
    ctx.fillStyle = "rgba(8,16,18,0.7)";
    ctx.fillRect(0, h - 34, w, 34);
    ctx.fillStyle = "#e7f1ee";
    ctx.font = "11px IBM Plex Sans, sans-serif";
    ctx.fillText(spot.name, 8, h - 18);
    ctx.fillStyle = "#9bb0ab";
    ctx.font = "10px IBM Plex Mono, monospace";
    ctx.fillText(formatLatLng(here.lat, here.lng), 8, h - 6);

    const scaleM = 200;
    const scalePx = (scaleM / terrain.sizeM) * w;
    ctx.strokeStyle = "#e7f1ee";
    ctx.beginPath();
    ctx.moveTo(w - 12 - scalePx, h - 42);
    ctx.lineTo(w - 12, h - 42);
    ctx.stroke();
    ctx.fillStyle = "#e7f1ee";
    ctx.fillText("200 m", w - 12 - scalePx, h - 46);
  }

  drawRadar(
    waves: WaveField,
    terrain: TerrainModel,
    riderX: number,
    riderZ: number,
    headingDeg: number,
    simTime: number,
    fromDeg: number,
    periodS: number,
    nowMs: number,
  ): void {
    if (nowMs - this.lastRadar < 100 && this.lastRadar > 0) return;
    this.crests = upcomingCrests(waves, terrain, riderX, riderZ, simTime, fromDeg, periodS);
    this.lastRadar = nowMs;
    const ctx = fitCanvas(this.radarCanvas);
    const w = this.radarCanvas.clientWidth;
    const h = this.radarCanvas.clientHeight;
    const cx = w / 2;
    const cy = h / 2 - 6;
    const radius = Math.min(w, h) * 0.42;
    const rangeM = 180;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#071416";
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    const cells = 42;
    for (let iy = 0; iy < cells; iy++) {
      for (let ix = 0; ix < cells; ix++) {
        const u = (ix + 0.5) / cells;
        const v = (iy + 0.5) / cells;
        const dx = (u * 2 - 1) * rangeM;
        const dz = (v * 2 - 1) * rangeM;
        if (Math.hypot(dx, dz) > rangeM) continue;
        const surf = sampleSurface(waves, terrain, riderX + dx, riderZ + dz, simTime);
        const t = Math.max(-1, Math.min(1, surf.height / 1.6));
        const crest = t > 0.18;
        const r = crest ? 210 : 20 + Math.max(0, t) * 40;
        const g = crest ? 245 : 70 + (t + 1) * 50;
        const b = crest ? 230 : 78 + (t + 1) * 40;
        ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
        const px = cx + (dx / rangeM) * radius;
        const py = cy + (dz / rangeM) * radius;
        ctx.fillRect(px - 2.4, py - 2.4, 4.8, 4.8);
      }
    }
    ctx.restore();

    ctx.strokeStyle = "rgba(126, 214, 196, 0.35)";
    ctx.lineWidth = 1;
    for (const ring of [0.33, 0.66, 1]) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius * ring, 0, Math.PI * 2);
      ctx.stroke();
    }

    const travel = fromDirToTravel(fromDeg);
    ctx.strokeStyle = "#e2b15a";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - travel.x * radius, cy - travel.z * radius);
    ctx.stroke();

    const sweep = ((simTime * 0.7) % (Math.PI * 2));
    ctx.strokeStyle = "rgba(180, 255, 230, 0.55)";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(sweep) * radius, cy - Math.cos(sweep) * radius);
    ctx.stroke();

    for (const crest of this.crests) {
      if (crest.distanceM > rangeM) continue;
      const px = cx - travel.x * (crest.distanceM / rangeM) * radius;
      const py = cy - travel.z * (crest.distanceM / rangeM) * radius;
      ctx.fillStyle = "#f4efe2";
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const heading = (headingDeg * Math.PI) / 180;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(heading);
    ctx.fillStyle = "#3ec6b0";
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(4.5, 6);
    ctx.lineTo(-4.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "#e7f1ee";
    ctx.font = "11px IBM Plex Sans, sans-serif";
    const next = this.crests[0];
    const label = next
      ? `Next crest ${next.etaS.toFixed(1)} s · ${next.heightM.toFixed(2)} m`
      : "No crest inside 280 m";
    ctx.fillText(label, 8, h - 8);
    ctx.fillStyle = "#9bb0ab";
    ctx.fillText(`Swell from ${Math.round(fromDeg)}° ${compassLabel(fromDeg)}`, 8, 14);
  }

  drawFlag(windFrom: number | null, windKmh: number | null, nowMs: number): void {
    const ctx = fitCanvas(this.flagCanvas);
    const w = this.flagCanvas.clientWidth;
    const h = this.flagCanvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0b1518";
    ctx.fillRect(0, 0, w, h);

    const speed = windKmh ?? 0;
    const from = windFrom ?? 0;
    const travel = fromDirToTravel(from);
    const downwind = Math.atan2(travel.x, -travel.z);
    const poleX = 28;
    const poleY = h - 18;
    ctx.strokeStyle = "#c9d4d0";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(poleX, 12);
    ctx.lineTo(poleX, poleY);
    ctx.stroke();

    ctx.save();
    ctx.translate(poleX, 22);
    if (speed < 1.5) {
      ctx.rotate(Math.PI / 2);
    } else {
      ctx.rotate(downwind - Math.PI / 2);
    }
    const flutter = Math.min(8, 1.2 + speed * 0.14);
    const wave = Math.sin(nowMs / 140) * flutter;
    const flagW = Math.min(112, w - 86);
    const flagH = 42;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(flagW * 0.45, wave * 0.6, flagW, wave);
    ctx.lineTo(flagW - 8, flagH * 0.5 + wave);
    ctx.lineTo(flagW, flagH + wave);
    ctx.quadraticCurveTo(flagW * 0.45, flagH - wave * 0.4, 0, flagH);
    ctx.closePath();
    ctx.fillStyle = "#f4f7f6";
    ctx.fill();
    ctx.strokeStyle = "#1d6f86";
    ctx.stroke();

    if (this.logoReady) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(28, flagH / 2, 16, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(this.logo, 12, flagH / 2 - 16, 32, 32);
      ctx.restore();
    } else {
      ctx.fillStyle = "#1d6f86";
      ctx.beginPath();
      ctx.arc(28, flagH / 2, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#12343c";
    ctx.font = "10px IBM Plex Sans, sans-serif";
    ctx.fillText("AQUA", 48, flagH / 2 + 4);
    ctx.restore();

    ctx.fillStyle = "#e7f1ee";
    ctx.font = "13px IBM Plex Mono, monospace";
    ctx.fillText(`${speed.toFixed(0)} km/h`, w - 78, 28);
    ctx.fillStyle = "#9bb0ab";
    ctx.font = "11px IBM Plex Sans, sans-serif";
    ctx.fillText(`from ${Math.round(from)}° ${compassLabel(from)}`, w - 108, 46);

    const roseX = w - 28;
    const roseY = h - 28;
    ctx.strokeStyle = "rgba(214,232,228,0.35)";
    ctx.beginPath();
    ctx.arc(roseX, roseY, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#e2b15a";
    ctx.beginPath();
    ctx.moveTo(roseX, roseY);
    ctx.lineTo(roseX + travel.x * 14, roseY + travel.z * 14);
    ctx.stroke();
    ctx.fillStyle = "#9bb0ab";
    ctx.font = "9px IBM Plex Sans, sans-serif";
    ctx.fillText("N", roseX - 3, roseY - 18);
  }

  private buildMapBase(spot: Spot, terrain: TerrainModel): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = 220;
    canvas.height = 180;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Map canvas is unavailable");
    const half = terrain.sizeM / 2;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const wx = -half + (x / (canvas.width - 1)) * terrain.sizeM;
        const wz = -half + (y / (canvas.height - 1)) * terrain.sizeM;
        ctx.fillStyle = landColor(terrain.sampleHeight(wx, wz), terrain.waterLevelMsl);
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.strokeStyle = "rgba(244,239,226,0.55)";
    ctx.strokeRect(0.5, 0.5, canvas.width - 1, canvas.height - 1);
    void spot;
    return canvas;
  }
}

export function renderProfile(profile: RiderProfile): void {
  const avatar = document.querySelector("#avatar");
  const name = document.querySelector("#profileName");
  const button = document.querySelector("#signIn");
  if (!avatar || !name || !button) return;
  avatar.innerHTML = "";
  avatar.classList.toggle("has-photo", Boolean(profile.photoUrl));
  if (profile.photoUrl) {
    const img = document.createElement("img");
    img.src = profile.photoUrl;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => {
      avatar.innerHTML = "";
      avatar.classList.remove("has-photo");
    });
    avatar.appendChild(img);
  }
  name.textContent = profile.name;
  button.textContent = profile.signedIn ? "Sign out" : "Sign in";
}
