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
  float x = pos.x;
  float z = pos.z;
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

  pos.y = height;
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
varying vec3 vWorld;
varying vec3 vNormal;
varying float vFoam;
varying float vDepth;
varying float vHeight;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorld);
  float ndv = max(dot(N, V), 0.0);
  float fres = pow(1.0 - ndv, 3.0);
  float shallow = clamp(1.0 - vDepth / 8.0, 0.0, 1.0);
  vec3 water = mix(uDeep, uShallow, shallow * 0.85);
  float spec = pow(max(dot(reflect(-uSunDir, N), V), 0.0), 48.0);
  float lighting = 0.38 + 0.62 * max(dot(N, normalize(uSunDir)), 0.0);
  vec3 col = mix(water, uSky, fres * 0.58) * lighting;
  float crest = clamp(vHeight * 1.15 + 0.22, 0.0, 1.0);
  col *= mix(0.62, 1.32, crest);
  col += vec3(0.04, 0.07, 0.08) * crest;
  col += spec * vec3(1.0, 0.96, 0.88) * 0.85;
  col = mix(col, vec3(0.94, 0.97, 0.98), clamp(vFoam * 1.2, 0.0, 1.0));
  col += vec3(0.08, 0.1, 0.1) * vFoam;
  float alpha = mix(0.78, 0.94, fres);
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
  vec3 dayTop = vec3(0.25, 0.48, 0.78);
  vec3 dayBot = vec3(0.72, 0.82, 0.9);
  vec3 nightTop = vec3(0.02, 0.03, 0.07);
  vec3 nightBot = vec3(0.08, 0.1, 0.16);
  vec3 top = mix(dayTop, nightTop, uNight);
  vec3 bot = mix(dayBot, nightBot, uNight);
  vec3 col = mix(bot, top, pow(h, 0.85));
  float sun = pow(max(dot(d, normalize(uSunDir)), 0.0), 180.0);
  col += vec3(1.0, 0.86, 0.62) * sun * (1.0 - uNight);
  float clouds = smoothstep(0.35, 0.8, uCloud) * (0.35 + 0.25 * sin(d.x * 8.0 + d.z * 5.0));
  col = mix(col, vec3(0.62, 0.66, 0.7), clouds * (1.0 - uNight * 0.4));
  col = mix(col, vec3(0.7, 0.78, 0.84), uCold * 0.18);
  gl_FragColor = vec4(col, 1.0);
}
`;
