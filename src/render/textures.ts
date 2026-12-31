import * as THREE from "three";

function canvasTexture(size: number, paint: (ctx: CanvasRenderingContext2D, size: number) => void): THREE.Texture {
  if (typeof document === "undefined") {
    const data = new Uint8Array([180, 180, 180, 255]);
    const tex = new THREE.DataTexture(data, 1, 1);
    tex.needsUpdate = true;
    return tex;
  }
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is unavailable");
  paint(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function noise(ctx: CanvasRenderingContext2D, size: number, alpha: number, scale: number): void {
  const img = ctx.getImageData(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = Math.sin(x * 0.17 * scale + y * 0.11) * Math.cos(y * 0.13 * scale - x * 0.07);
      const v = (n * 0.5 + 0.5) * 255;
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i] * (1 - alpha) + v * alpha;
      img.data[i + 1] = img.data[i + 1] * (1 - alpha) + v * alpha;
      img.data[i + 2] = img.data[i + 2] * (1 - alpha) + v * alpha;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function sandTexture(base: string, fleck: string): THREE.Texture {
  return canvasTexture(1024, (ctx, size) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 18000; i++) {
      ctx.fillStyle = i % 3 === 0 ? fleck : "rgba(255,255,255,0.08)";
      ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    noise(ctx, size, 0.08, 1.4);
  });
}

export function rockTexture(base: string): THREE.Texture {
  return canvasTexture(1024, (ctx, size) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(20,18,16,${0.08 + Math.random() * 0.18})`;
      ctx.beginPath();
      ctx.ellipse(Math.random() * size, Math.random() * size, 8 + Math.random() * 40, 4 + Math.random() * 18, Math.random(), 0, Math.PI * 2);
      ctx.fill();
    }
    noise(ctx, size, 0.12, 0.8);
  });
}

export function neopreneTexture(hex: string): THREE.Texture {
  return canvasTexture(512, (ctx, size) => {
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, size, size);
    noise(ctx, size, 0.16, 2.2);
  });
}

export function boardDeckTexture(): THREE.Texture {
  return canvasTexture(1024, (ctx, size) => {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, "#f4efe4");
    g.addColorStop(0.5, "#e7dcc8");
    g.addColorStop(1, "#f7f3ea");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "rgba(40, 70, 78, 0.55)";
    ctx.fillRect(size * 0.485, 0, size * 0.03, size);
    noise(ctx, size, 0.05, 1.1);
  });
}
