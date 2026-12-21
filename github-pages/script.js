(() => {
  'use strict';

  const PRESETS = {
  "light": {
    "maxSteps": 96,
    "fractalIters": 8,
    "aoSteps": 3,
    "dprCap": 1,
    "renderScale": 0.75,
    "refinementSteps": 3
  },
  "heavy": {
    "maxSteps": 160,
    "fractalIters": 9,
    "aoSteps": 5,
    "dprCap": 1.5,
    "renderScale": 1,
    "refinementSteps": 5
  },
  "ultra": {
    "maxSteps": 240,
    "fractalIters": 11,
    "aoSteps": 6,
    "dprCap": 2,
    "renderScale": 1,
    "refinementSteps": 6
  },
  "extreme": {
    "maxSteps": 360,
    "fractalIters": 14,
    "aoSteps": 8,
    "dprCap": 2.5,
    "renderScale": 1.25,
    "refinementSteps": 8
  }
};
  const MIN_DISTANCE = 1.65;
  const MAX_DISTANCE = 4.6;
  const DEFAULT_DISTANCE = 2.68;
  const AUTO_ROTATE_SPEED = 0.16; // rad/s sang trái

  const VERTEX_SHADER = `#version 300 es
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
  const FRAGMENT_SHADER = `#version 300 es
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

  // --- Quaternion 360° orbit math ---
  function quatNormalize(q) {
    const len = Math.hypot(q.x, q.y, q.z, q.w) || 1;
    return { x: q.x / len, y: q.y / len, z: q.z / len, w: q.w / len };
  }

  function quatMultiply(a, b) {
    return quatNormalize({
      w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
      x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
      y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
      z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    });
  }

  function quatFromAxisAngle(ax, ay, az, angle) {
    const len = Math.hypot(ax, ay, az) || 1;
    const h = angle * 0.5;
    const s = Math.sin(h) / len;
    return { x: ax * s, y: ay * s, z: az * s, w: Math.cos(h) };
  }

  function quatFromEulerYXZ(yaw, pitch, roll) {
    const qy = quatFromAxisAngle(0, 1, 0, yaw);
    const qx = quatFromAxisAngle(1, 0, 0, pitch);
    const qz = quatFromAxisAngle(0, 0, 1, roll);
    return quatMultiply(quatMultiply(qy, qx), qz);
  }

  function quatToMat3(q) {
    const n = quatNormalize(q);
    const { x, y, z, w } = n;
    const xx = x * x, yy = y * y, zz = z * z;
    const xy = x * y, xz = x * z, yz = y * z;
    const wx = w * x, wy = w * y, wz = w * z;
    return new Float32Array([
      1 - 2 * (yy + zz), 2 * (xy + wz),     2 * (xz - wy),
      2 * (xy - wz),     1 - 2 * (xx + zz), 2 * (yz + wx),
      2 * (xz + wy),     2 * (yz - wx),     1 - 2 * (xx + yy),
    ]);
  }

  function initialOrientation() {
    return quatFromEulerYXZ(1.38, 0.12, 0.06);
  }

  // --- DOM references ---
  const canvas = document.getElementById('gl-canvas');
  const errorBox = document.getElementById('webgl-error');
  const fpsEl = document.getElementById('fps-value');
  const msEl = document.getElementById('ms-value');
  const resEl = document.getElementById('res-value');
  const autoRotateBtn = document.getElementById('btn-autorotate');
  const resetBtn = document.getElementById('btn-reset');
  const fullscreenBtn = document.getElementById('btn-fullscreen');
  const presetButtons = Array.from(document.querySelectorAll('[data-preset]'));

  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });

  if (!gl) {
    errorBox.hidden = false;
    return;
  }

  function compileShader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vs || !fs) {
    errorBox.hidden = false;
    return;
  }

  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Program link error:', gl.getProgramInfoLog(program));
    errorBox.hidden = false;
    return;
  }

  gl.useProgram(program);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const uniforms = {
    uResolution: gl.getUniformLocation(program, 'uResolution'),
    uRotation: gl.getUniformLocation(program, 'uRotation'),
    uDistance: gl.getUniformLocation(program, 'uDistance'),
    uMaxSteps: gl.getUniformLocation(program, 'uMaxSteps'),
    uFractalIters: gl.getUniformLocation(program, 'uFractalIters'),
    uAoSteps: gl.getUniformLocation(program, 'uAoSteps'),
    uRefineSteps: gl.getUniformLocation(program, 'uRefineSteps'),
    uTime: gl.getUniformLocation(program, 'uTime'),
  };

  let currentPresetId = 'extreme';
  let orientation = initialOrientation();
  let velYaw = 0;
  let velPitch = 0;
  let distance = DEFAULT_DISTANCE;
  let targetDistance = DEFAULT_DISTANCE;
  let autoRotate = true;
  let dragging = false;

  const activePointers = new Map();
  let lastPinchDist = null;

  function resize() {
    const preset = PRESETS[currentPresetId] || PRESETS.extreme;
    const dpr = Math.min(window.devicePixelRatio || 1, preset.dprCap);
    const scale = dpr * preset.renderScale;
    const width = Math.max(1, Math.round(window.innerWidth * scale));
    const height = Math.max(1, Math.round(window.innerHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      resEl.textContent = width + '×' + height;
    }
  }

  window.addEventListener('resize', resize);
  resize();

  // --- Pointer / Touch 360° Controls ---
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 1) {
      dragging = true;
      velYaw = 0;
      velPitch = 0;
      lastPinchDist = null;
    } else if (activePointers.size === 2) {
      dragging = false;
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const prev = activePointers.get(e.pointerId);
    if (!prev) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 1) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      const dYaw = dx * 0.0055;
      const dPitch = dy * 0.0055;
      const qYaw = quatFromAxisAngle(0, 1, 0, dYaw);
      const qPitch = quatFromAxisAngle(1, 0, 0, dPitch);
      orientation = quatMultiply(quatMultiply(qYaw, qPitch), orientation);
      velYaw = dYaw;
      velPitch = dPitch;
    } else if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist !== null) {
        const delta = (lastPinchDist - dist) * 0.006;
        targetDistance = Math.max(MIN_DISTANCE, Math.min(MAX_DISTANCE, targetDistance + delta));
      }
      lastPinchDist = dist;
    }
  });

  function endPointer(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = null;
    if (activePointers.size === 0) dragging = false;
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', endPointer);

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      targetDistance = Math.max(MIN_DISTANCE, Math.min(MAX_DISTANCE, targetDistance + e.deltaY * 0.0018));
    },
    { passive: false }
  );

  // --- Controls ---
  presetButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-preset');
      if (!PRESETS[id]) return;
      currentPresetId = id;
      presetButtons.forEach((b) => b.classList.toggle('active', b === btn));
      resize();
      frameSamples.length = 0;
    });
  });

  autoRotateBtn.addEventListener('click', () => {
    autoRotate = !autoRotate;
    autoRotateBtn.setAttribute('aria-pressed', String(autoRotate));
    autoRotateBtn.textContent = autoRotate ? 'Tự xoay trái: Bật' : 'Tự xoay trái: Tắt';
  });

  resetBtn.addEventListener('click', () => {
    orientation = initialOrientation();
    velYaw = 0;
    velPitch = 0;
    targetDistance = DEFAULT_DISTANCE;
  });

  fullscreenBtn.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  document.addEventListener('fullscreenchange', () => {
    fullscreenBtn.textContent = document.fullscreenElement ? 'Thoát toàn màn hình' : 'Toàn màn hình';
  });

  // --- Render Loop & Real GPU Benchmark Metrics ---
  const frameSamples = [];
  let lastTime = performance.now();
  let lastHudUpdate = 0;

  function render(now) {
    const dtMs = now - lastTime;
    const dt = Math.min(Math.max(dtMs / 1000, 0), 0.1);
    lastTime = now;

    if (!dragging) {
      const damp = Math.exp(-5.5 * dt);
      if (Math.abs(velYaw) > 1e-5 || Math.abs(velPitch) > 1e-5) {
        const qYaw = quatFromAxisAngle(0, 1, 0, velYaw);
        const qPitch = quatFromAxisAngle(1, 0, 0, velPitch);
        orientation = quatMultiply(quatMultiply(qYaw, qPitch), orientation);
        velYaw *= damp;
        velPitch *= damp;
      } else {
        velYaw = 0;
        velPitch = 0;
      }

      if (autoRotate) {
        // Âm yaw giúp mặt trước của fractal xoay mượt sang BÊN TRÁI
        const qAuto = quatFromAxisAngle(0, 1, 0, -AUTO_ROTATE_SPEED * dt);
        orientation = quatMultiply(qAuto, orientation);
      }
    }

    distance += (targetDistance - distance) * (1 - Math.exp(-10 * dt));

    const preset = PRESETS[currentPresetId] || PRESETS.extreme;
    gl.useProgram(program);
    gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
    gl.uniformMatrix3fv(uniforms.uRotation, false, quatToMat3(orientation));
    gl.uniform1f(uniforms.uDistance, distance);
    gl.uniform1i(uniforms.uMaxSteps, preset.maxSteps);
    gl.uniform1i(uniforms.uFractalIters, preset.fractalIters);
    gl.uniform1i(uniforms.uAoSteps, preset.aoSteps);
    gl.uniform1i(uniforms.uRefineSteps, preset.refinementSteps);
    gl.uniform1f(uniforms.uTime, now * 0.001);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (dtMs > 0 && dtMs < 10000) {
      frameSamples.push(dtMs);
      if (frameSamples.length > 40) frameSamples.shift();
    }

    if (now - lastHudUpdate > 200 && frameSamples.length > 0) {
      let sum = 0;
      for (let i = 0; i < frameSamples.length; i++) sum += frameSamples[i];
      const avgMs = sum / frameSamples.length;
      const fps = 1000 / avgMs;
      fpsEl.textContent = fps.toFixed(1) + ' FPS';
      msEl.textContent = avgMs.toFixed(1) + ' ms';
      lastHudUpdate = now;
    }

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();
