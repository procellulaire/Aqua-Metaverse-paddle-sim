import type { Spot } from "../spots";
import { swellsForSpot, videosForSpot, type HistoricalSwell } from "../data/historicalSwells";

export type SpotSwitchChoice =
  | { kind: "live" }
  | { kind: "historical"; event: HistoricalSwell }
  | { kind: "stay" }
  | { kind: "continue" };

export class SpotSwitchPopup {
  readonly root: HTMLElement;
  private pending: Spot | null = null;
  private lastChoice: SpotSwitchChoice | null = null;
  private busy = false;

  constructor(root: HTMLElement) {
    this.root = root;
    this.root.hidden = true;
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-modal", "true");
    this.root.setAttribute("aria-labelledby", "spotSwitchTitle");
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  get target(): Spot | null {
    return this.pending;
  }

  open(spot: Spot): void {
    this.pending = spot;
    this.lastChoice = null;
    this.busy = false;
    this.render();
    this.root.hidden = false;
    const live = this.root.querySelector("[data-switch-live]") as HTMLButtonElement | null;
    live?.focus();
  }

  close(): void {
    this.root.hidden = true;
    this.pending = null;
    this.busy = false;
  }

  setBusy(busy: boolean, message?: string): void {
    this.busy = busy;
    const status = this.root.querySelector("#spotSwitchStatus");
    if (status) status.textContent = message ?? (busy ? "Loading…" : "");
    this.root.querySelectorAll("button").forEach((btn) => {
      if ((btn as HTMLButtonElement).dataset.switchStay != null) return;
      (btn as HTMLButtonElement).disabled = busy;
    });
  }

  showError(message: string): void {
    this.busy = false;
    this.render(message);
  }

  handleClick(target: HTMLElement): SpotSwitchChoice | null {
    if (!this.isOpen || !this.pending) return null;
    if (target.closest("[data-switch-stay]")) {
      this.lastChoice = { kind: "stay" };
      return this.lastChoice;
    }
    if (this.busy) return null;
    if (target.closest("[data-switch-live]")) {
      this.lastChoice = { kind: "live" };
      return this.lastChoice;
    }
    if (target.closest("[data-switch-retry]")) {
      return this.lastChoice && this.lastChoice.kind !== "stay" ? this.lastChoice : { kind: "live" };
    }
    if (target.closest("[data-switch-continue]")) {
      this.lastChoice = { kind: "continue" };
      return this.lastChoice;
    }
    const swellBtn = target.closest("[data-swell]") as HTMLElement | null;
    if (swellBtn?.dataset.swell) {
      const event = swellsForSpot(this.pending.id).find((item) => item.id === swellBtn.dataset.swell);
      if (!event) return null;
      this.lastChoice = { kind: "historical", event };
      return this.lastChoice;
    }
    return null;
  }

  snapshot(): { open: boolean; spotId: string | null; error: string | null } {
    const err = this.root.querySelector("#spotSwitchError");
    return {
      open: this.isOpen,
      spotId: this.pending?.id ?? null,
      error: this.isOpen && err && !err.hasAttribute("hidden") ? err.textContent : null,
    };
  }

  private render(error?: string): void {
    const spot = this.pending;
    if (!spot) return;
    const swells = swellsForSpot(spot.id);
    const videos = videosForSpot(spot.id);
    const kindLabel = spot.track === "lake" ? "Lake Ontario wind swell" : "Ocean groundswell";
    this.root.innerHTML = `
      <div class="spot-switch-card panel">
        <div class="spot-switch-body">
          <p class="muted">${kindLabel}</p>
          <h2 id="spotSwitchTitle">Switch to ${spot.name}</h2>
          <p>The session is paused. Load live conditions, or ride a verified past swell for this spot.</p>
          <p class="muted">${spot.region}</p>
          <button class="preset" type="button" data-switch-live>Load live data</button>
          <h3>Notable past swells</h3>
          ${
            swells.length
              ? swells
                  .map(
                    (event) => `
            <button class="preset swell-choice" type="button" data-swell="${event.id}">
              <b>${event.date} · ${event.title}</b>
              <small>${event.hsM.toFixed(2)} m · ${event.tpS.toFixed(1)} s · ${event.fromDeg.toFixed(0)}°${
                event.reconstructed ? " · reconstructed" : ""
              }</small>
              <small>${event.heightNote}</small>
            </button>`,
                  )
                  .join("")
              : `<p class="muted">No verified past swell is listed for this spot.</p>`
          }
          <h3>Related videos</h3>
          ${
            videos.length
              ? `<ul class="spot-switch-videos">${videos
                  .map(
                    (video) =>
                      `<li><a href="${video.url}" target="_blank" rel="noopener noreferrer">${video.title}</a><small>${video.channel}</small></li>`,
                  )
                  .join("")}</ul>`
              : `<p class="muted">No verified related videos for this spot.</p>`
          }
        </div>
        <div class="spot-switch-actions">
          <p class="warn" id="spotSwitchError" ${error ? "" : "hidden"}>${error ?? ""}</p>
          <p class="muted" id="spotSwitchStatus"></p>
          <button class="preset" type="button" data-switch-retry ${error ? "" : "hidden"}>Retry</button>
          <button class="preset" type="button" data-switch-continue ${error ? "" : "hidden"}>Continue</button>
          <button class="preset" type="button" data-switch-stay>Stay at current spot</button>
        </div>
      </div>
    `;
  }
}
