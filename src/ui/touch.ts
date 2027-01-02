export type TouchAction = "paddle" | "left" | "right" | "takeoff" | "stall" | "pump" | "duck" | "cutback";

export const TAKEOFF_BUFFER_MS = 900;

export function wantsTouchUi(
  width = typeof window === "undefined" ? 1280 : window.innerWidth,
  coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches,
  maxTouchPoints = typeof navigator === "undefined" ? 0 : navigator.maxTouchPoints,
): boolean {
  return coarse || width <= 820 || (maxTouchPoints > 0 && width <= 980);
}

export function takeoffActive(held: boolean, bufferedUntil: number, now: number): boolean {
  return held || now < bufferedUntil;
}

export class TouchControls {
  readonly held = new Set<TouchAction>();
  takeoffUntil = 0;

  constructor(private root: HTMLElement) {
    this.bind();
  }

  pressTakeoff(now = performance.now()): void {
    this.takeoffUntil = now + TAKEOFF_BUFFER_MS;
  }

  takeoffHeld(now = performance.now()): boolean {
    return takeoffActive(this.held.has("takeoff"), this.takeoffUntil, now);
  }

  setVisible(on: boolean): void {
    this.root.hidden = !on;
    this.root.setAttribute("aria-hidden", on ? "false" : "true");
  }

  setContext(opts: { foam: number; riding: boolean }): void {
    const duck = this.root.querySelector("#duckBtn") as HTMLElement | null;
    const cut = this.root.querySelector("#cutBtn") as HTMLElement | null;
    const popup = this.root.querySelector("[data-hold='takeoff']") as HTMLElement | null;
    if (duck) duck.hidden = opts.foam <= 0.32;
    if (cut) cut.hidden = !opts.riding;
    if (popup) popup.hidden = opts.riding;
  }

  private bind(): void {
    for (const btn of this.root.querySelectorAll<HTMLElement>("[data-hold]")) {
      const action = btn.dataset.hold as TouchAction;
      const down = (e: PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          /* capture is optional */
        }
        this.held.add(action);
        btn.classList.add("held");
        if (action === "takeoff") this.pressTakeoff();
      };
      const up = () => {
        this.held.delete(action);
        btn.classList.remove("held");
      };
      btn.addEventListener("pointerdown", down);
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointercancel", up);
      btn.addEventListener("lostpointercapture", up);
    }
  }
}
