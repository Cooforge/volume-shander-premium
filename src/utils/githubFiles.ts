import {
  BENCHMARK_PRESETS,
  DEFAULT_PRESET_ID,
  FRAGMENT_SHADER_SOURCE,
  VERTEX_SHADER_SOURCE,
} from './shaderSource';
import {
  DEFAULT_AUTO_ROTATE_SPEED,
  DEFAULT_DISTANCE,
  MAX_DISTANCE,
  MIN_DISTANCE,
} from './orbitMath';

export interface GitHubFileSpec {
  filename: 'index.html' | 'style.css' | 'script.js';
  language: 'html' | 'css' | 'javascript';
  description: string;
  content: string;
}

export function buildGitHubIndexHtml(): string {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Volume Shader BM — GPU Benchmark</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <canvas id="gl-canvas" aria-label="Volume Shader BM 3D Mandelbulb GPU Benchmark"></canvas>

  <div class="hud hud-top-left" aria-live="polite">
    <div class="hud-title">Volume Shader BM</div>
    <div class="hud-metrics">
      <span id="fps-value">0.0 FPS</span>
      <span class="sep">·</span>
      <span id="ms-value">0.0 ms</span>
      <span class="sep">·</span>
      <span id="res-value">0×0</span>
    </div>
  </div>

  <div class="hud hud-top-right">
    <div class="preset-group" role="group" aria-label="Mức tải GPU">
      <button type="button" data-preset="light">Nhẹ</button>
      <button type="button" data-preset="heavy">Nặng</button>
      <button type="button" data-preset="ultra">Cực nặng</button>
      <button type="button" data-preset="extreme" class="active">Siêu nặng</button>
    </div>
  </div>

  <div class="hud hud-bottom-left">
    <span>Kéo chuột hoặc chạm tay xoay 360° · Cuộn / chụm để phóng to</span>
  </div>

  <div class="hud hud-bottom-right">
    <button type="button" id="btn-autorotate" aria-pressed="true">Tự xoay trái: Bật</button>
    <button type="button" id="btn-reset">Đặt lại góc</button>
    <button type="button" id="btn-fullscreen">Toàn màn hình</button>
  </div>

  <div id="webgl-error" class="error-overlay" hidden>
    <h1>Không thể khởi tạo WebGL2</h1>
    <p>Trình duyệt hoặc thiết bị này chưa hỗ trợ tăng tốc GPU WebGL2.</p>
  </div>

  <script src="script.js"></script>
</body>
</html>
`;
}

export function buildGitHubStyleCss(): string {
  return `*,
*::before,
*::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html,
body {
  width: 100%;
  height: 100%;
  overflow: hidden;
  background-color: #000000;
  color: #f4f4f5;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
  overscroll-behavior: none;
}

#gl-canvas {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  display: block;
  cursor: grab;
  background-color: #000000;
}

#gl-canvas:active {
  cursor: grabbing;
}

.hud {
  position: fixed;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 8px;
}

.hud-top-left {
  top: 16px;
  left: 16px;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 10px 14px;
  border-radius: 10px;
  background-color: rgba(10, 10, 14, 0.82);
  border: 1px solid rgba(255, 255, 255, 0.14);
  pointer-events: none;
}

.hud-title {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: #ffffff;
}

.hud-metrics {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: #d4d4d8;
  display: flex;
  align-items: center;
  gap: 6px;
}

.hud-metrics .sep {
  color: rgba(255, 255, 255, 0.35);
}

.hud-top-right {
  top: 16px;
  right: 16px;
}

.preset-group {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 10px;
  background-color: rgba(10, 10, 14, 0.82);
  border: 1px solid rgba(255, 255, 255, 0.14);
}

.hud-bottom-left {
  bottom: 16px;
  left: 16px;
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 12px;
  color: rgba(228, 228, 231, 0.82);
  background-color: rgba(10, 10, 14, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.12);
  pointer-events: none;
}

.hud-bottom-right {
  bottom: 16px;
  right: 16px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

button {
  appearance: none;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background-color: rgba(14, 14, 18, 0.86);
  color: #e4e4e7;
  font-size: 12px;
  font-weight: 500;
  padding: 8px 12px;
  border-radius: 8px;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}

button:hover {
  background-color: rgba(39, 39, 46, 0.94);
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.28);
}

button:focus-visible {
  outline: 2px solid #22c55e;
  outline-offset: 2px;
}

.preset-group button {
  border: none;
  background: transparent;
  padding: 7px 11px;
  border-radius: 7px;
  color: #a1a1aa;
}

.preset-group button:hover {
  color: #ffffff;
  background-color: rgba(255, 255, 255, 0.08);
}

.preset-group button.active {
  background-color: #ffffff;
  color: #09090b;
}

#btn-autorotate[aria-pressed="true"] {
  background-color: rgba(22, 163, 74, 0.22);
  border-color: rgba(74, 222, 128, 0.45);
  color: #bbf7d0;
}

.error-overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 24px;
  text-align: center;
  background-color: #000000;
  color: #f4f4f5;
}

.error-overlay[hidden] {
  display: none;
}

@media (max-width: 720px) {
  .hud-bottom-left {
    display: none;
  }

  .hud-top-left {
    top: 10px;
    left: 10px;
    padding: 8px 10px;
  }

  .hud-top-right {
    top: 10px;
    right: 10px;
  }

  .hud-bottom-right {
    bottom: 10px;
    right: 10px;
    left: 10px;
    justify-content: center;
  }

  button {
    padding: 10px 12px;
    min-height: 40px;
  }

  .preset-group button {
    padding: 7px 8px;
    font-size: 11px;
  }
}
`;
}

export function buildGitHubScriptJs(): string {
  const presetsJson = JSON.stringify(
    Object.fromEntries(
      BENCHMARK_PRESETS.map((p) => [
        p.id,
        {
          maxSteps: p.maxSteps,
          fractalIters: p.fractalIters,
          aoSteps: p.aoSteps,
          dprCap: p.dprCap,
          renderScale: p.renderScale,
          refinementSteps: p.refinementSteps,
        },
      ])
    ),
    null,
    2
  );

  return `(() => {
  'use strict';

  const PRESETS = ${presetsJson};
  const MIN_DISTANCE = ${MIN_DISTANCE};
  const MAX_DISTANCE = ${MAX_DISTANCE};
  const DEFAULT_DISTANCE = ${DEFAULT_DISTANCE};
  const AUTO_ROTATE_SPEED = ${DEFAULT_AUTO_ROTATE_SPEED}; // rad/s sang trái

  const VERTEX_SHADER = \`${VERTEX_SHADER_SOURCE.replace(/`/g, '\\`')}\`;
  const FRAGMENT_SHADER = \`${FRAGMENT_SHADER_SOURCE.replace(/`/g, '\\`')}\`;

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

  let currentPresetId = '${DEFAULT_PRESET_ID}';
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
`;
}

export function getGitHubPagesFiles(): GitHubFileSpec[] {
  return [
    {
      filename: 'index.html',
      language: 'html',
      description: 'Cấu trúc trang toàn màn hình và các nút điều khiển cho GitHub Pages.',
      content: buildGitHubIndexHtml(),
    },
    {
      filename: 'style.css',
      language: 'css',
      description: 'Giao diện nền đen tuyệt đối, tối ưu cả máy tính lẫn màn hình cảm ứng.',
      content: buildGitHubStyleCss(),
    },
    {
      filename: 'script.js',
      language: 'javascript',
      description: 'Shader thể tích Mandelbulb WebGL2 siêu nặng, xoay 360° và tự xoay trái.',
      content: buildGitHubScriptJs(),
    },
  ];
}
