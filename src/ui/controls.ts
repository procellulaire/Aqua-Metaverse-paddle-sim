export type ControlScheme = "keys" | "touch";

export const KEY_CONTROL_ROWS: { keys: string; action: string }[] = [
  { keys: "W / ↑", action: "Hold to paddle" },
  { keys: "Space / click", action: "Paddle stroke, then pop up on the face" },
  { keys: "A D / ← →", action: "Turn and trim" },
  { keys: "S / ↓", action: "Stall" },
  { keys: "Enter", action: "Pop up when the face stands up" },
  { keys: "Shift", action: "Pump, or throttle with power on" },
  { keys: "Ctrl", action: "Duck dive" },
  { keys: "Q", action: "Cutback" },
  { keys: "Mouse", action: "Look around" },
  { keys: "Wheel", action: "Zoom" },
  { keys: "V", action: "Change view" },
  { keys: "R", action: "Return to the lineup" },
  { keys: "Tab", action: "Play options" },
];

export const TOUCH_CONTROL_ROWS: { keys: string; action: string }[] = [
  { keys: "Paddle", action: "Tap or hold to stroke" },
  { keys: "Left / Right", action: "Turn and trim" },
  { keys: "Pop up", action: "Tap or hold to take off" },
  { keys: "Stall", action: "Slow for the pocket" },
  { keys: "Pump", action: "Compress for speed" },
  { keys: "Duck", action: "Shows in whitewater" },
  { keys: "Cutback", action: "Shows while riding" },
  { keys: "Drag water", action: "Look around" },
  { keys: "View", action: "Change camera" },
  { keys: "Lineup", action: "Return to the lineup" },
  { keys: "Play options", action: "Spots, board, conditions" },
];

export const CONTROL_ROWS = KEY_CONTROL_ROWS;

export function controlRows(scheme: ControlScheme = "keys"): { keys: string; action: string }[] {
  return scheme === "touch" ? TOUCH_CONTROL_ROWS : KEY_CONTROL_ROWS;
}

export function controlsMarkup(scheme: ControlScheme = "keys"): string {
  return controlRows(scheme)
    .map((row) => `<div class="ctrl-row"><kbd>${row.keys}</kbd><span>${row.action}</span></div>`)
    .join("");
}

export function flyToward(from: DOMRect, to: DOMRect): { x: number; y: number; scale: number } {
  const x = to.left + to.width / 2 - (from.left + from.width / 2);
  const y = to.top + to.height / 2 - (from.top + from.height / 2);
  const scale = Math.max(0.08, Math.min(to.width / Math.max(1, from.width), 0.22));
  return { x, y, scale };
}

export class ControlCoach {
  private flashed = false;
  private flying = false;
  private timer = 0;
  private scheme: ControlScheme = "keys";

  constructor(
    private flash: HTMLElement,
    private panel: HTMLElement,
    private button: HTMLElement,
  ) {
    this.render();
  }

  setScheme(scheme: ControlScheme): void {
    if (this.scheme === scheme) return;
    this.scheme = scheme;
    this.render();
  }

  private render(): void {
    const title = this.scheme === "touch" ? "Tap Paddle" : "Hold W or press Space";
    const detail =
      this.scheme === "touch"
        ? "Left and Right steer. Pop up when the face stands up."
        : "A and D steer. Space or Enter pops up when the face stands up.";
    this.flash.innerHTML = `<p class="coach-kicker">Paddle out</p><h2>${title}</h2><p>${detail}</p>`;
    this.panel.innerHTML = `<h2>Controls</h2>${controlsMarkup(this.scheme)}`;
  }

  start(): void {
    if (this.flashed) return;
    this.flashed = true;
    this.flash.hidden = false;
    this.flash.classList.add("show");
  }

  dismiss(): void {
    if (this.flying || this.flash.hidden) return;
    window.clearTimeout(this.timer);
    this.flying = true;
    const from = this.flash.getBoundingClientRect();
    const to = this.button.getBoundingClientRect();
    const fly = flyToward(from, to);
    this.flash.style.transform = `translate(${fly.x}px, ${fly.y}px) scale(${fly.scale})`;
    this.flash.style.opacity = "0";
    window.setTimeout(() => {
      this.flash.hidden = true;
      this.flash.classList.remove("show");
      this.flash.style.transform = "";
      this.flash.style.opacity = "";
      this.flying = false;
      this.button.classList.add("pulse");
      window.setTimeout(() => this.button.classList.remove("pulse"), 1400);
    }, 720);
  }

  toggle(): void {
    this.dismiss();
    this.panel.hidden = !this.panel.hidden;
    this.button.classList.toggle("active", !this.panel.hidden);
  }

  close(): void {
    this.panel.hidden = true;
    this.button.classList.remove("active");
  }
}
