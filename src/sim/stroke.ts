export const STROKE_FPS = 24;
export const STROKE_FRAMES = 32;
export const STROKE_DURATION = STROKE_FRAMES / STROKE_FPS;
export const CATCH_FRAME = 6;
export const POWER_START = 10;
export const POWER_END = 18;
export const EXIT_FRAME = 22;

export type StrokeSide = 1 | -1;

export type StrokeSample = {
  active: boolean;
  phase: number;
  frame: number;
  side: StrokeSide;
  catch: boolean;
  power: number;
  splash: boolean;
  justStarted: boolean;
};

export class StrokeClock {
  side: StrokeSide = 1;
  private t = -1;
  private queued = false;
  private splashArmed = false;
  strokes = 0;
  lastSplashAt = -1;

  get active(): boolean {
    return this.t >= 0;
  }

  request(side?: StrokeSide): boolean {
    if (side) this.side = side;
    if (this.t < 0) {
      this.begin();
      return true;
    }
    this.queued = true;
    return false;
  }

  setSide(side: StrokeSide): void {
    if (this.side === side) return;
    this.side = side;
  }

  update(dt: number): StrokeSample {
    const justStarted = this.t === 0;
    if (this.t >= 0) {
      this.t += dt;
      if (this.t >= STROKE_DURATION) {
        if (this.queued) {
          this.begin();
        } else {
          this.t = -1;
          this.splashArmed = false;
        }
      }
    }
    return this.sample(justStarted);
  }

  sample(justStarted = false): StrokeSample {
    if (this.t < 0) {
      return {
        active: false,
        phase: 0,
        frame: 0,
        side: this.side,
        catch: false,
        power: 0,
        splash: false,
        justStarted: false,
      };
    }
    const phase = Math.min(1, this.t / STROKE_DURATION);
    const frame = phase * STROKE_FRAMES;
    const catchNow = frame >= CATCH_FRAME && frame < CATCH_FRAME + 3;
    let splash = false;
    if (catchNow && this.splashArmed) {
      splash = true;
      this.splashArmed = false;
      this.lastSplashAt = this.strokes;
    }
    let power = 0;
    if (frame >= POWER_START && frame <= POWER_END) {
      const u = (frame - POWER_START) / (POWER_END - POWER_START);
      power = Math.sin(u * Math.PI);
    } else if (frame > POWER_END && frame < EXIT_FRAME) {
      power = 0.25;
    }
    return {
      active: true,
      phase,
      frame,
      side: this.side,
      catch: catchNow,
      power,
      splash,
      justStarted,
    };
  }

  private begin(): void {
    this.t = 0;
    this.queued = false;
    this.splashArmed = true;
    this.strokes += 1;
  }
}

export function strokeDrive(sample: StrokeSample, holding: boolean): number {
  if (sample.active) return 0.35 + sample.power * 1.35;
  return holding ? 0.55 : 0;
}
