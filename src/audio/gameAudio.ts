import * as THREE from "three";

export class GameAudio {
  muted = false;
  started = false;
  wavePlaying = false;
  private listener: THREE.AudioListener | null = null;
  private ambient: THREE.Audio | null = null;
  private paddle: THREE.Audio | null = null;
  private wave: THREE.PositionalAudio | null = null;
  private unlocked = false;

  attach(camera: THREE.Camera, waveAnchor: THREE.Object3D): void {
    this.listener = new THREE.AudioListener();
    camera.add(this.listener);
    this.ambient = new THREE.Audio(this.listener);
    this.paddle = new THREE.Audio(this.listener);
    this.wave = new THREE.PositionalAudio(this.listener);
    this.wave.setRefDistance(8);
    this.wave.setRolloffFactor(1.1);
    this.wave.setDistanceModel("inverse");
    this.wave.setVolume(0.9);
    waveAnchor.add(this.wave);
    this.ambient.setLoop(true);
    this.ambient.setVolume(0.22);
    this.paddle.setVolume(0.7);
    this.ambient.setBuffer(noiseBuffer(this.listener.context, 2.4, 0.18, 0.35));
    this.paddle.setBuffer(paddleBuffer(this.listener.context));
    this.wave.setBuffer(waveBuffer(this.listener.context));
    this.wave.setLoop(true);
  }

  async unlock(): Promise<void> {
    if (!this.listener) return;
    const ctx = this.listener.context;
    if (ctx.state !== "running") {
      try {
        await ctx.resume();
      } catch {
        return;
      }
    }
    this.unlocked = ctx.state === "running";
    if (!this.unlocked) return;
    this.started = true;
    this.applyMute();
    if (!this.muted && this.ambient && !this.ambient.isPlaying) this.ambient.play();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMute();
    if (!this.started) return;
    if (muted) {
      this.wavePlaying = false;
      this.ambient?.pause();
      this.wave?.pause();
    } else if (this.unlocked) {
      if (this.ambient && !this.ambient.isPlaying) this.ambient.play();
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  playPaddle(): void {
    if (!this.started || this.muted || !this.paddle) return;
    if (this.paddle.isPlaying) this.paddle.stop();
    this.paddle.play();
  }

  setWaveBreak(breaking: boolean, intensity: number): void {
    if (!this.wave) return;
    this.wavePlaying = breaking && this.started && !this.muted;
    if (!this.started || this.muted) {
      if (this.wave.isPlaying) this.wave.pause();
      return;
    }
    this.wave.setVolume(0.15 + Math.min(1, intensity) * 0.85);
    if (breaking) {
      if (!this.wave.isPlaying) this.wave.play();
    } else if (this.wave.isPlaying) {
      this.wave.pause();
    }
  }

  snapshot(): { muted: boolean; started: boolean; wavePlaying: boolean } {
    return { muted: this.muted, started: this.started, wavePlaying: this.wavePlaying };
  }

  private applyMute(): void {
    if (!this.listener) return;
    this.listener.setMasterVolume(this.muted ? 0 : 1);
  }
}

function noiseBuffer(ctx: AudioContext, seconds: number, amp: number, rumble: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.floor(rate * seconds), rate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.96 + white * 0.04;
    const env = 0.65 + 0.35 * Math.sin((i / rate) * Math.PI * 2 * 0.18);
    data[i] = (white * amp * 0.35 + last * rumble) * env;
  }
  return buffer;
}

function paddleBuffer(ctx: AudioContext): AudioBuffer {
  const rate = ctx.sampleRate;
  const seconds = 0.38;
  const buffer = ctx.createBuffer(1, Math.floor(rate * seconds), rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    const splash = Math.exp(-t * 14) * (Math.random() * 2 - 1) * 0.55;
    const knock = Math.sin(t * 90 * Math.PI * 2) * Math.exp(-t * 22) * 0.25;
    const drip = Math.sin(t * 420 * Math.PI * 2) * Math.exp(-t * 18) * 0.08;
    data[i] = splash + knock + drip;
  }
  return buffer;
}

function waveBuffer(ctx: AudioContext): AudioBuffer {
  const rate = ctx.sampleRate;
  const seconds = 1.6;
  const buffer = ctx.createBuffer(1, Math.floor(rate * seconds), rate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    const white = Math.random() * 2 - 1;
    last = last * 0.9 + white * 0.1;
    const crash = Math.exp(-Math.max(0, t - 0.08) * 1.8) * (t < 0.08 ? t / 0.08 : 1);
    data[i] = (white * 0.22 + last * 0.7) * crash;
  }
  return buffer;
}
