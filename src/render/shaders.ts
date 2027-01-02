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
  float x = world0.x;
  float z = world0.z;
  vec2 uv = vec2((x + uHalf) / uSize, (z + uHalf) / uSize);
  float depth = texture2D(uDepth, uv).r * 40.0;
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
      float amp = amp0 * clamp(ks, 0.55, 2.6);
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

  float chop = sin(x * 1.15 + uTime * 1.15) * 0.16 + sin(z * 1.48 - uTime * 0.95) * 0.14
    + sin((x + z) * 2.2 - uTime * 1.55) * 0.08 + sin((x - z) * 3.4 + uTime * 1.8) * 0.055
    + sin(x * 5.1 - z * 3.7 + uTime * 2.2) * 0.036
    + sin(x * 0.42 + z * 0.31 - uTime * 0.55) * 0.38
    + sin(x * 0.18 - z * 0.22 + uTime * 0.32) * 0.34
    + sin(x * 0.07 + z * 0.05 - uTime * 0.22) * 0.42
    + sin(x * 0.035 - z * 0.028 + uTime * 0.16) * 0.36
    + sin(x * 0.016 + z * 0.012 - uTime * 0.11) * 0.30;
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

void main() {
  vec3 N = normalize(vNormal);
  float chop = sin(vWorld.x * 1.7 + uTime * 1.35) * sin(vWorld.z * 1.45 - uTime * 1.05);
  float chop2 = cos(vWorld.x * 2.3 - uTime * 0.8) * sin(vWorld.z * 2.1 + uTime);
  float chop3 = sin(vWorld.x * 3.4 + uTime * 1.8) * cos(vWorld.z * 3.1 - uTime * 1.2);
  N = normalize(N + vec3(chop * 0.42, 0.0, chop2 * 0.36) + vec3(chop3 * 0.24, 0.0, chop3 * 0.2));
  vec3 V = normalize(cameraPosition - vWorld);
  float ndv = max(dot(N, V), 0.0);
  float fres = pow(1.0 - ndv, 3.0);
  float shallow = clamp(1.0 - vDepth / 8.0, 0.0, 1.0);
  vec3 water = mix(uDeep, uShallow, shallow * 0.85);
  float spec = pow(max(dot(reflect(-uSunDir, N), V), 0.0), 42.0);
  float lighting = 0.38 + 0.62 * max(dot(N, normalize(uSunDir)), 0.0);
  vec3 col = mix(water, uSky, fres * 0.58) * lighting;
  float crest = clamp(vHeight * 1.45 + 0.18, 0.0, 1.0);
  col *= mix(0.52, 1.42, crest);
  col += vec3(0.05, 0.09, 0.1) * crest;
  col += spec * vec3(1.0, 0.96, 0.88) * 0.85;
  col = mix(col, vec3(0.94, 0.97, 0.98), clamp(vFoam * 1.2, 0.0, 1.0));
  col += vec3(0.08, 0.1, 0.1) * vFoam;
  float dist = length(vWorld.xz - cameraPosition.xz);
  float haze = smoothstep(28.0, 140.0, dist);
  vec3 horizon = vec3(0.50, 0.62, 0.64);
  col = mix(col, horizon, haze * 0.72);
  float fogDist = length(vWorld - cameraPosition);
  float fogFactor = 1.0 - exp(-pow(0.011 * fogDist, 1.18));
  col = mix(col, horizon, clamp(fogFactor, 0.0, 0.86));
  float graze = pow(1.0 - ndv, 1.35);
  col = mix(col, horizon, graze * 0.28);
  float alpha = mix(0.97, 1.0, fres);
  if (vDepth < 0.04) discard;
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
  vec3 dayTop = vec3(0.40, 0.56, 0.70);
  vec3 dayBot = vec3(0.50, 0.62, 0.64);
  vec3 nightTop = vec3(0.02, 0.03, 0.07);
  vec3 nightBot = vec3(0.08, 0.1, 0.16);
  vec3 top = mix(dayTop, nightTop, uNight);
  vec3 bot = mix(dayBot, nightBot, uNight);
  vec3 col = mix(bot, top, pow(h, 0.85));
  float horizon = pow(1.0 - abs(d.y), 1.15);
  col = mix(col, vec3(0.50, 0.62, 0.64), horizon * 0.98);
  float sun = pow(max(dot(d, normalize(uSunDir)), 0.0), 180.0);
  col += vec3(1.0, 0.86, 0.62) * sun * (1.0 - uNight);
  float clouds = smoothstep(0.35, 0.8, uCloud) * (0.35 + 0.25 * sin(d.x * 8.0 + d.z * 5.0));
  col = mix(col, vec3(0.62, 0.66, 0.7), clouds * (1.0 - uNight * 0.4));
  col = mix(col, vec3(0.7, 0.78, 0.84), uCold * 0.18);
  gl_FragColor = vec4(col, 1.0);
}
`;
