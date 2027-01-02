export const waterVertex = /* glsl */ `
uniform float uTime;
uniform int uCount;
uniform vec4 uWaveA[24];
uniform vec4 uWaveB[24];
uniform sampler2D uDepth;
uniform float uSize;
uniform float uHalf;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vFoam;
varying float vDepth;
varying float vHeight;

float tanhApprox(float x) {
  float e = exp(clamp(x, -8.0, 8.0) * 2.0);
  return (e - 1.0) / (e + 1.0);
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise21(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * noise21(p);
    p = rot * p * 2.07 + vec2(17.2, 9.1);
    a *= 0.5;
  }
  return v;
}

float finiteK(float omega, float depth) {
  float h = max(depth, 0.18);
  float k = omega * omega / 9.80665;
  for (int i = 0; i < 6; i++) {
    float th = tanhApprox(k * h);
    float f = 9.80665 * k * th - omega * omega;
    float df = 9.80665 * th + 9.80665 * k * h * (1.0 - th * th);
    k -= f / max(df, 1e-4);
    k = max(k, 1e-4);
  }
  return k;
}

void main() {
  vec3 pos = position;
  vec4 world0 = modelMatrix * vec4(position, 1.0);
  float x0 = world0.x;
  float z0 = world0.z;
  vec2 fieldWarp = vec2(
    fbm(vec2(x0, z0) * 0.011 + uTime * 0.015) - 0.5,
    fbm(vec2(z0, x0) * 0.009 - uTime * 0.013) - 0.5
  );
  float x = x0 + fieldWarp.x * 46.0;
  float z = z0 + fieldWarp.y * 38.0;
  vec2 uv = vec2((x0 + uHalf) / uSize, (z0 + uHalf) / uSize);
  float depth = texture2D(uDepth, clamp(uv, 0.0, 1.0)).r * 40.0;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) depth = 14.0;
  vDepth = depth;
  float height = 0.0;
  float dx = 0.0;
  float dz = 0.0;
  float foam = 0.0;

  if (depth > 0.03) {
    for (int i = 0; i < 24; i++) {
      if (i >= uCount) break;
      float amp0 = uWaveA[i].x;
      float omega = uWaveA[i].y;
      float dirX = uWaveA[i].z;
      float dirZ = uWaveA[i].w;
      float phase0 = uWaveB[i].x;
      float steep = uWaveB[i].y;
      float k0 = uWaveB[i].z;
      float k = finiteK(omega, depth);
      float c0 = omega / max(k0, 1e-4);
      float c = omega / max(k, 1e-4);
      float ks = sqrt(clamp(c0 / max(c, 0.2), 0.35, 6.0));
      float irr = 0.62 + 0.70 * fbm(vec2(x0, z0) * 0.007 + vec2(float(i) * 1.9, uTime * 0.01));
      float amp = amp0 * clamp(ks, 0.55, 2.6) * irr;
      float breakAmp = 0.39 * max(depth, 0.18);
      amp = min(amp, breakAmp);
      float phase = k * (dirX * x + dirZ * z) - omega * uTime + phase0;
      float s = sin(phase);
      float cph = cos(phase);
      float q = clamp(steep / max(0.15, k * amp * 8.0), 0.05, 1.0);
      height += amp * s;
      dx += dirX * k * amp * cph;
      dz += dirZ * k * amp * cph;
      pos.x += -q * amp * dirX * s;
      pos.z += -q * amp * dirZ * s;
    }
  }

  vec2 warp = vec2(
    fbm(vec2(x, z) * 0.021 + uTime * 0.02) - 0.5,
    fbm(vec2(z * 0.9, x * 1.1) * 0.019 - uTime * 0.018) - 0.5
  );
  float wx = x + warp.x * 26.0;
  float wz = z + warp.y * 22.0;
  float n1 = fbm(vec2(wx, wz) * 0.017 + uTime * 0.016);
  float n2 = fbm(vec2(wx * 0.73 + wz * 0.41, wz * 0.68 - wx * 0.29) * 0.041 - uTime * 0.03);
  float n3 = fbm(vec2(wx * 0.51 - wz * 0.62, wz * 0.57 + wx * 0.33) * 0.09 + vec2(uTime * 0.05, -uTime * 0.04));
  float chop = (n1 - 0.5) * 0.48 + (n2 - 0.5) * 0.26 + (n3 - 0.5) * 0.16
    + sin(wx * 0.031 + wz * 0.017 + uTime * 0.21) * 0.05
    + sin(wx * 0.013 - wz * 0.027 - uTime * 0.14) * 0.06
    + (fbm(vec2(wx, wz) * 0.006 - uTime * 0.01) - 0.5) * 0.18;
  pos.y = height + chop * step(0.03, depth);
  float slope = length(vec2(dx, dz));
  float localH = abs(height) * 2.0;
  float breakIndex = localH / max(depth, 0.2);
  foam = clamp((breakIndex - 0.42) / 0.38, 0.0, 1.0) * clamp((slope - 0.055) / 0.28, 0.0, 1.0);
  if (height > 0.28 && slope > 0.07) foam = max(foam, clamp((height - 0.28) / 0.7, 0.0, 0.55));
  if (depth < 1.6) foam = max(foam, clamp((1.6 - depth) / 1.6, 0.0, 1.0) * 0.5);

  vec3 n = normalize(vec3(-dx, 1.0, -dz));
  vNormal = n;
  vFoam = foam;
  vHeight = height;
  vec4 world = modelMatrix * vec4(pos, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const waterFragment = /* glsl */ `
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uSky;
uniform vec3 uSunDir;
uniform float uLake;
uniform float uTime;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vFoam;
varying float vDepth;
varying float vHeight;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise21(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * noise21(p);
    p = rot * p * 2.07 + vec2(17.2, 9.1);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 N = normalize(vNormal);
  float nA = fbm(vWorld.xz * 0.028 + uTime * 0.018);
  float nB = fbm(vec2(vWorld.x * 0.73 + vWorld.z * 0.41, vWorld.z * 0.68 - vWorld.x * 0.29) * 0.055 - uTime * 0.03);
  float nC = fbm(vec2(vWorld.x * 1.11 - vWorld.z * 0.37, vWorld.z * 0.94 + vWorld.x * 0.22) * 0.12 + vec2(uTime * 0.05, -uTime * 0.04));
  float nD = fbm(vec2(vWorld.x * 0.19 - vWorld.z * 0.27, vWorld.z * 0.16 + vWorld.x * 0.11) * 0.42 + uTime * 0.012);
  N = normalize(N + vec3((nA - 0.5) * 0.42, 0.0, (nB - 0.5) * 0.38) + vec3((nC - 0.5) * 0.22, 0.0, (nA - nB) * 0.16) + vec3((nD - 0.5) * 0.18, 0.0, (nB - nD) * 0.14));
  vec3 V = normalize(cameraPosition - vWorld);
  float ndv = max(dot(N, V), 0.0);
  float fres = pow(1.0 - ndv, 3.0);
  float shallow = clamp(1.0 - vDepth / 8.0, 0.0, 1.0);
  vec3 water = mix(uDeep, uShallow, shallow * 0.85);
  float spec = pow(max(dot(reflect(-uSunDir, N), V), 0.0), 48.0);
  float lighting = 0.46 + 0.54 * max(dot(N, normalize(uSunDir)), 0.0);
  vec3 col = mix(water, uSky, fres * 0.42) * lighting;
  float crest = clamp(vHeight * 0.85 + 0.12, 0.0, 1.0);
  col *= mix(0.72, 1.18, crest);
  col += vec3(0.03, 0.06, 0.07) * crest;
  col += spec * vec3(1.0, 0.96, 0.88) * 0.55;
  col = mix(col, vec3(0.90, 0.95, 0.96), clamp(vFoam * 1.05, 0.0, 0.85));
  col += vec3(0.05, 0.07, 0.07) * vFoam;
  float dist = length(vWorld.xz - cameraPosition.xz);
  vec3 horizon = uSky;
  float fogDist = length(vWorld - cameraPosition);
  float fogFactor = 1.0 - exp(-pow(0.0016 * fogDist, 1.05));
  col = mix(col, horizon, clamp(fogFactor, 0.0, 0.98));
  float graze = pow(1.0 - ndv, 1.15);
  col = mix(col, horizon, graze * 0.48);
  float farFade = smoothstep(18.0, 180.0, dist);
  col = mix(col, horizon, farFade);
  float viewY = abs(normalize(vWorld - cameraPosition).y);
  float horizonBand = smoothstep(0.0, 0.72, viewY);
  col = mix(horizon, col, horizonBand);
  float alpha = 1.0;
  if (vDepth < 0.04 && dist < 420.0) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

export const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const skyFragment = /* glsl */ `
uniform vec3 uSunDir;
uniform float uCloud;
uniform float uNight;
uniform float uCold;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 dayTop = vec3(0.36, 0.52, 0.66);
  vec3 dayBot = vec3(0.50, 0.62, 0.64);
  vec3 nightTop = vec3(0.02, 0.03, 0.07);
  vec3 nightBot = vec3(0.08, 0.1, 0.16);
  vec3 top = mix(dayTop, nightTop, uNight);
  vec3 bot = mix(dayBot, nightBot, uNight);
  vec3 col = mix(bot, top, pow(h, 0.85));
  float horizon = pow(1.0 - abs(d.y), 0.18);
  col = mix(col, vec3(0.502, 0.620, 0.639), horizon);
  float sun = pow(max(dot(d, normalize(uSunDir)), 0.0), 180.0);
  col += vec3(1.0, 0.86, 0.62) * sun * (1.0 - uNight);
  float clouds = smoothstep(0.35, 0.8, uCloud) * (0.35 + 0.25 * sin(d.x * 8.0 + d.z * 5.0));
  col = mix(col, vec3(0.62, 0.66, 0.7), clouds * (1.0 - uNight * 0.4));
  col = mix(col, vec3(0.7, 0.78, 0.84), uCold * 0.18);
  gl_FragColor = vec4(col, 1.0);
}
`;
