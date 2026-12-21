export interface BenchmarkPreset {
  id: 'light' | 'heavy' | 'ultra' | 'extreme';
  label: string;
  sublabel: string;
  maxSteps: number;
  fractalIters: number;
  aoSteps: number;
  dprCap: number;
  renderScale: number;
  refinementSteps: number;
}

export const BENCHMARK_PRESETS: BenchmarkPreset[] = [
  {
    id: 'light',
    label: 'Nhẹ',
    sublabel: '96 bước · 8 lặp',
    maxSteps: 96,
    fractalIters: 8,
    aoSteps: 3,
    dprCap: 1.0,
    renderScale: 0.75,
    refinementSteps: 3,
  },
  {
    id: 'heavy',
    label: 'Nặng',
    sublabel: '160 bước · 9 lặp',
    maxSteps: 160,
    fractalIters: 9,
    aoSteps: 5,
    dprCap: 1.5,
    renderScale: 1.0,
    refinementSteps: 5,
  },
  {
    id: 'ultra',
    label: 'Cực nặng',
    sublabel: '240 bước · 11 lặp',
    maxSteps: 240,
    fractalIters: 11,
    aoSteps: 6,
    dprCap: 2.0,
    renderScale: 1.0,
    refinementSteps: 6,
  },
  {
    id: 'extreme',
    label: 'Siêu nặng',
    sublabel: '360 bước · 14 lặp',
    maxSteps: 360,
    fractalIters: 14,
    aoSteps: 8,
    dprCap: 2.5,
    renderScale: 1.25,
    refinementSteps: 8,
  },
];

export const DEFAULT_PRESET_ID: BenchmarkPreset['id'] = 'extreme';

export function getPresetById(id: BenchmarkPreset['id']): BenchmarkPreset {
  return BENCHMARK_PRESETS.find((p) => p.id === id) ?? BENCHMARK_PRESETS[BENCHMARK_PRESETS.length - 1];
}

export const VERTEX_SHADER_SOURCE = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
void main() {
  gl_Position = vec4(POS[gl_VertexID], 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;

out vec4 fragColor;

uniform vec2  uResolution;
uniform mat3  uRotation;
uniform float uDistance;
uniform int   uMaxSteps;
uniform int   uFractalIters;
uniform int   uAoSteps;
uniform int   uRefineSteps;
uniform float uTime;

// Authentic luminous Volume Shader BM concentric rainbow palette matching reference:
// emerald tips -> cyan -> cobalt -> electric violet -> magenta -> crimson -> orange -> lime
vec3 spectralPalette(float t) {
  // Smooth continuous HSV-like cosine/multi-stop spectrum tuned to exact reference hues
  float x = fract(t);
  vec3 c0 = vec3(0.03, 0.88, 0.36); // Vivid emerald green (outer fronds & center crown)
  vec3 c1 = vec3(0.00, 0.68, 0.90); // Bright teal cyan
  vec3 c2 = vec3(0.09, 0.24, 0.96); // Deep royal cobalt blue
  vec3 c3 = vec3(0.54, 0.04, 0.90); // Electric indigo violet (vertical ridge)
  vec3 c4 = vec3(0.90, 0.04, 0.48); // Vivid magenta crimson
  vec3 c5 = vec3(0.96, 0.38, 0.02); // Warm burnt orange / amber (inner collars)
  vec3 c6 = vec3(0.52, 0.92, 0.05); // Luminous chartreuse lime (terraced canyons)

  float seg = x * 7.0;
  if (seg < 1.0) return mix(c0, c1, smoothstep(0.0, 1.0, seg));
  if (seg < 2.0) return mix(c1, c2, smoothstep(0.0, 1.0, seg - 1.0));
  if (seg < 3.0) return mix(c2, c3, smoothstep(0.0, 1.0, seg - 2.0));
  if (seg < 4.0) return mix(c3, c4, smoothstep(0.0, 1.0, seg - 3.0));
  if (seg < 5.0) return mix(c4, c5, smoothstep(0.0, 1.0, seg - 4.0));
  if (seg < 6.0) return mix(c5, c6, smoothstep(0.0, 1.0, seg - 5.0));
  return mix(c6, c0, smoothstep(0.0, 1.0, seg - 6.0));
}

// Power-8 Mandelbulb Distance Estimator + orbit trap telemetry
// Returns vec4(distance, trapRad, trapAngle, trapAxis)
vec4 mandelbulbDE(vec3 pos, int iters) {
  vec3 z = pos;
  float dr = 1.0;
  float r = 0.0;
  float power = 8.0;

  float trapMin = 1000.0;
  float trapZ = 1000.0;
  float iterFrac = 0.0;
  vec3 trapPos = abs(pos);

  for (int i = 0; i < 16; i++) {
    if (i >= iters) break;
    r = length(z);
    if (r > 2.2) break;

    float invR = 1.0 / max(r, 1e-6);
    float theta = acos(clamp(z.z * invR, -1.0, 1.0));
    float phi = atan(z.y, z.x);
    dr = pow(max(r, 1e-6), power - 1.0) * power * dr + 1.0;

    float zr = pow(max(r, 1e-6), power);
    float nt = theta * power;
    float np = phi * power;
    float st = sin(nt);

    z = zr * vec3(st * cos(np), st * sin(np), cos(nt)) + pos;

    float lr = length(z);
    if (lr < trapMin) {
      trapMin = lr;
      trapPos = abs(z);
    }
    trapZ = min(trapZ, abs(z.z));
    iterFrac = float(i) / float(max(iters, 1));
  }

  float dist = 0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6);
  float axisCol = clamp(dot(trapPos, vec3(0.35, 0.35, 0.30)), 0.0, 2.0);
  return vec4(dist, trapMin, trapZ, clamp(axisCol * 0.65 + iterFrac * 0.35, 0.0, 2.0));
}

// Fast bounding-sphere intersection so empty rays exit immediately
vec2 intersectSphere(vec3 ro, vec3 rd, float radius) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - radius * radius;
  float h = b * b - c;
  if (h < 0.0) return vec2(-1.0);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

// High-precision tetrahedral normal estimation
vec3 calcNormal(vec3 p, float eps, int iters) {
  vec2 e = vec2(1.0, -1.0) * eps;
  return normalize(
    e.xyy * mandelbulbDE(p + e.xyy, iters).x +
    e.yyx * mandelbulbDE(p + e.yyx, iters).x +
    e.yxy * mandelbulbDE(p + e.yxy, iters).x +
    e.xxx * mandelbulbDE(p + e.xxx, iters).x
  );
}

// Multi-tap volumetric ambient occlusion
float calcAO(vec3 p, vec3 n, int aoSteps, int iters) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 8; i++) {
    if (i >= aoSteps) break;
    float h = 0.010 + 0.050 * float(i);
    float d = mandelbulbDE(p + n * h, iters).x;
    occ += (h - d) * sca;
    sca *= 0.70;
  }
  return clamp(1.0 - 2.15 * occ, 0.06, 1.0);
}

// Vivid radial + orbital rainbow shading closely matching the reference image
vec3 shadeFractal(vec3 p, vec3 n, vec3 rd, vec4 trap, float stepRatio, int aoSteps, int iters) {
  float rad = length(p);

  // Power-8 Mandelbulb surface radius spans tightly from ~0.70 (deep terraced valleys)
  // to ~1.18 (outermost lacy emerald fronds). Mapping directly across [0.70, 1.16]
  // spreads the FULL spectrum (lime -> orange -> crimson -> magenta -> violet -> cobalt
  // -> cyan -> emerald) evenly across every visible lobe just like the reference image!
  float radNorm = clamp((rad - 0.70) / 0.46, 0.0, 1.0);
  // 0.0 (deep valley) -> chartreuse lime, 0.22 -> orange, 0.42 -> magenta,
  // 0.58 -> violet, 0.72 -> cobalt/cyan, 1.0 (outer tips) -> emerald green
  float paletteT = 0.88 - radNorm * 0.88;
  // Subtle organic variance per lobe so adjacent ridges shimmer richly
  paletteT += (trap.y - 0.52) * 0.16 + 0.04 * sin(p.y * 3.8 + p.x * 2.4);

  vec3 albedo = spectralPalette(paletteT);

  // Deep terraced canyon floors -> vivid chartreuse / emerald-lime
  float valleyMask = 1.0 - smoothstep(0.05, 0.34, radNorm);
  vec3 valleyLime = mix(vec3(0.14, 0.88, 0.28), vec3(0.58, 0.90, 0.06), smoothstep(0.06, 0.36, trap.z));
  albedo = mix(albedo, valleyLime, valleyMask * 0.65);

  // Inner collars around broccoli lobes -> rich warm burnt orange/amber
  float collarMask = smoothstep(0.18, 0.32, radNorm) * (1.0 - smoothstep(0.40, 0.56, radNorm));
  albedo = mix(albedo, vec3(0.92, 0.36, 0.03), collarMask * 0.46);

  // Protruding coral buds & outer tips -> unmistakable emerald green & teal
  float tipMask = smoothstep(0.76, 0.98, radNorm);
  vec3 emeraldTip = mix(vec3(0.02, 0.72, 0.78), vec3(0.06, 0.90, 0.34), smoothstep(0.84, 1.02, radNorm));
  albedo = mix(albedo, emeraldTip, tipMask * 0.68);

  // Rich luminous lighting with velvety black crevice AO (no muddy midtones)
  float ao = calcAO(p, n, aoSteps, iters);
  vec3 lightDir1 = normalize(vec3(-0.45, 0.55, 0.82));
  vec3 lightDir2 = normalize(vec3(0.72, -0.25, 0.62));
  vec3 lightDir3 = normalize(vec3(-0.2, -0.65, 0.70));

  float diff1 = max(dot(n, lightDir1), 0.0);
  float diff2 = max(dot(n, lightDir2), 0.0);
  float diff3 = max(dot(n, lightDir3), 0.0);

  vec3 halfVec = normalize(lightDir1 - rd);
  float spec = pow(max(dot(n, halfVec), 0.0), 22.0);
  float fresnel = pow(clamp(1.0 + dot(n, rd), 0.0, 1.0), 2.5);

  float glowAO = clamp(1.0 - stepRatio * 1.12, 0.20, 1.0);
  float shade = (0.42 + 0.56 * diff1 + 0.28 * diff2 + 0.16 * diff3) * pow(ao, 0.98) * (0.55 + 0.45 * glowAO);

  vec3 col = albedo * shade * 1.28;
  col += albedo * fresnel * 0.32 * ao;
  col += albedo * spec * 0.14 * ao;

  // Boost chroma cleanly so colors pop vividly against #000000 like the reference
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, 1.26);

  return max(col, vec3(0.0));
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution.xy) / min(uResolution.x, uResolution.y);

  // Slightly closer framing so the Mandelbulb fills ~88% of viewport height like the reference
  vec3 roWorld = vec3(0.0, 0.0, uDistance);
  vec3 rdWorld = normalize(vec3(uv * 0.96, -1.0));

  mat3 invRot = transpose(uRotation);
  vec3 ro = invRot * roWorld;
  vec3 rd = invRot * rdWorld;

  vec2 hit = intersectSphere(ro, rd, 1.36);
  if (hit.y < 0.0) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  float t = max(hit.x, 0.0);
  float tMax = hit.y;
  float minEps = max(0.00055, 0.0009 * (uDistance / 2.68));

  bool found = false;
  int stepsTaken = 0;
  vec4 lastRes = vec4(0.0);

  for (int i = 0; i < 400; i++) {
    if (i >= uMaxSteps) break;
    stepsTaken = i;

    vec3 p = ro + rd * t;
    vec4 res = mandelbulbDE(p, uFractalIters);
    float d = res.x;
    lastRes = res;

    float eps = minEps * (1.0 + t * 0.35);
    if (d < eps) {
      found = true;
      break;
    }

    t += max(d * 0.78, eps * 0.5);
    if (t > tMax) break;
  }

  if (!found) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  float tBack = max(t - minEps * 6.0, max(hit.x, 0.0));
  float tFront = t;
  for (int j = 0; j < 10; j++) {
    if (j >= uRefineSteps) break;
    float mid = 0.5 * (tBack + tFront);
    vec4 mr = mandelbulbDE(ro + rd * mid, uFractalIters);
    if (mr.x < minEps * (1.0 + mid * 0.25)) {
      tFront = mid;
      lastRes = mr;
    } else {
      tBack = mid;
    }
  }

  vec3 pHit = ro + rd * tFront;
  float normalEps = max(minEps * 0.85, 0.00065);
  vec3 nLocal = calcNormal(pHit, normalEps, uFractalIters);

  float stepRatio = float(stepsTaken) / float(max(uMaxSteps, 1));
  vec3 color = shadeFractal(pHit, nLocal, rd, lastRes, stepRatio, uAoSteps, uFractalIters);

  // Soft highlight compression without darkening vibrant midtones
  color = color / (1.0 + color * 0.36);
  color = pow(clamp(color, 0.0, 1.0), vec3(0.90));

  fragColor = vec4(color, 1.0);
}
`;
