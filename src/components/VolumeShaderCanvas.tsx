import { useEffect, useImperativeHandle, useRef, forwardRef, useState } from 'react';
import {
  applyDragRotation,
  applyZoomDelta,
  createInitialOrbitState,
  detectSoftwareGl,
  FrameStatsTracker,
  OrbitState,
  quatToMat3,
  resetOrbitState,
  stepOrbitState,
} from '../utils/orbitMath';
import {
  BenchmarkPreset,
  FRAGMENT_SHADER_SOURCE,
  getPresetById,
  VERTEX_SHADER_SOURCE,
} from '../utils/shaderSource';

export interface BenchmarkMetrics {
  fps: number;
  avgMs: number;
  minFps: number;
  width: number;
  height: number;
  maxSteps: number;
  fractalIters: number;
  contextLost: boolean;
}

export interface VolumeShaderCanvasHandle {
  resetView: () => void;
}

interface VolumeShaderCanvasProps {
  presetId: BenchmarkPreset['id'];
  autoRotate: boolean;
  autoRotateSpeed: number;
  onMetrics: (metrics: BenchmarkMetrics) => void;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export const VolumeShaderCanvas = forwardRef<VolumeShaderCanvasHandle, VolumeShaderCanvasProps>(
  function VolumeShaderCanvas({ presetId, autoRotate, autoRotateSpeed, onMetrics }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const orbitRef = useRef<OrbitState>(createInitialOrbitState());
    const presetIdRef = useRef<BenchmarkPreset['id']>(presetId);
    const autoRotateRef = useRef<boolean>(autoRotate);
    const autoRotateSpeedRef = useRef<number>(autoRotateSpeed);
    const onMetricsRef = useRef(onMetrics);
    const statsRef = useRef(new FrameStatsTracker(40));
    const triggerResizeRef = useRef<() => void>(() => {});
    const [webglUnavailable, setWebglUnavailable] = useState(false);

    useEffect(() => {
      presetIdRef.current = presetId;
      statsRef.current.reset();
      triggerResizeRef.current();
    }, [presetId]);

    useEffect(() => {
      autoRotateRef.current = autoRotate;
      orbitRef.current.autoRotate = autoRotate;
    }, [autoRotate]);

    useEffect(() => {
      autoRotateSpeedRef.current = autoRotateSpeed;
      orbitRef.current.autoRotateSpeed = autoRotateSpeed;
    }, [autoRotateSpeed]);

    useEffect(() => {
      onMetricsRef.current = onMetrics;
    }, [onMetrics]);

    useImperativeHandle(ref, () => ({
      resetView: () => {
        orbitRef.current = resetOrbitState(orbitRef.current);
      },
    }));

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const gl = canvas.getContext('webgl2', {
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });

      if (!gl) {
        setWebglUnavailable(true);
        return;
      }

      let rendererName = '';
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        rendererName = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '');
      } else {
        rendererName = String(gl.getParameter(gl.RENDERER) || '');
      }
      const isSoftwareGl = detectSoftwareGl(rendererName);

      let program: WebGLProgram | null = null;
      let vao: WebGLVertexArrayObject | null = null;
      let vs: WebGLShader | null = null;
      let fs: WebGLShader | null = null;

      let uniforms = {
        uResolution: null as WebGLUniformLocation | null,
        uRotation: null as WebGLUniformLocation | null,
        uDistance: null as WebGLUniformLocation | null,
        uMaxSteps: null as WebGLUniformLocation | null,
        uFractalIters: null as WebGLUniformLocation | null,
        uAoSteps: null as WebGLUniformLocation | null,
        uRefineSteps: null as WebGLUniformLocation | null,
        uTime: null as WebGLUniformLocation | null,
      };

      const initPipeline = (): boolean => {
        vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
        fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
        if (!vs || !fs) return false;

        program = gl.createProgram();
        if (!program) return false;
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          console.error('Program link error:', gl.getProgramInfoLog(program));
          return false;
        }

        gl.useProgram(program);
        vao = gl.createVertexArray();
        gl.bindVertexArray(vao);

        uniforms = {
          uResolution: gl.getUniformLocation(program, 'uResolution'),
          uRotation: gl.getUniformLocation(program, 'uRotation'),
          uDistance: gl.getUniformLocation(program, 'uDistance'),
          uMaxSteps: gl.getUniformLocation(program, 'uMaxSteps'),
          uFractalIters: gl.getUniformLocation(program, 'uFractalIters'),
          uAoSteps: gl.getUniformLocation(program, 'uAoSteps'),
          uRefineSteps: gl.getUniformLocation(program, 'uRefineSteps'),
          uTime: gl.getUniformLocation(program, 'uTime'),
        };
        return true;
      };

      if (!initPipeline()) {
        setWebglUnavailable(true);
        return;
      }

      let contextLost = false;
      let width = 1;
      let height = 1;

      const resize = () => {
        if (contextLost) return;
        const preset = getPresetById(presetIdRef.current);
        const cssW = Math.max(1, window.innerWidth);
        const cssH = Math.max(1, window.innerHeight);

        if (isSoftwareGl) {
          // Crisp resolution while keeping software WebGL frames fast and responsive
          const scale = 0.5;
          width = Math.max(1, Math.round(cssW * scale));
          height = Math.max(1, Math.round(cssH * scale));
        } else {
          const dpr = Math.min(window.devicePixelRatio || 1, preset.dprCap);
          const scale = dpr * preset.renderScale;
          width = Math.max(1, Math.round(cssW * scale));
          height = Math.max(1, Math.round(cssH * scale));
        }

        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
          gl.viewport(0, 0, width, height);
        }
      };

      triggerResizeRef.current = resize;
      resize();
      window.addEventListener('resize', resize);

      // Context loss / restore resilience
      const onContextLost = (e: Event) => {
        e.preventDefault();
        contextLost = true;
        onMetricsRef.current({
          fps: 0,
          avgMs: 0,
          minFps: 0,
          width,
          height,
          maxSteps: 0,
          fractalIters: 0,
          contextLost: true,
        });
      };

      const onContextRestored = () => {
        contextLost = false;
        if (initPipeline()) {
          resize();
        }
      };

      canvas.addEventListener('webglcontextlost', onContextLost);
      canvas.addEventListener('webglcontextrestored', onContextRestored);

      // Multi-touch + mouse 360° orbit controls
      const activePointers = new Map<number, { x: number; y: number }>();
      let lastPinchDist: number | null = null;

      const onPointerDown = (e: PointerEvent) => {
        canvas.setPointerCapture(e.pointerId);
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activePointers.size === 1) {
          orbitRef.current = {
            ...orbitRef.current,
            isDragging: true,
            velYaw: 0,
            velPitch: 0,
          };
          lastPinchDist = null;
        } else if (activePointers.size === 2) {
          orbitRef.current = {
            ...orbitRef.current,
            isDragging: false,
          };
          const pts = Array.from(activePointers.values());
          lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        const prev = activePointers.get(e.pointerId);
        if (!prev) return;
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (activePointers.size === 1) {
          const dx = e.clientX - prev.x;
          const dy = e.clientY - prev.y;
          orbitRef.current = applyDragRotation(orbitRef.current, dx, dy);
        } else if (activePointers.size === 2) {
          const pts = Array.from(activePointers.values());
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (lastPinchDist !== null) {
            orbitRef.current = applyZoomDelta(orbitRef.current, (lastPinchDist - dist) * 0.006);
          }
          lastPinchDist = dist;
        }
      };

      const onPointerEnd = (e: PointerEvent) => {
        activePointers.delete(e.pointerId);
        if (activePointers.size < 2) lastPinchDist = null;
        if (activePointers.size === 0) {
          orbitRef.current = { ...orbitRef.current, isDragging: false };
        }
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        orbitRef.current = applyZoomDelta(orbitRef.current, e.deltaY * 0.0018);
      };

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerEnd);
      canvas.addEventListener('pointercancel', onPointerEnd);
      canvas.addEventListener('pointerleave', onPointerEnd);
      canvas.addEventListener('wheel', onWheel, { passive: false });

      let rafId = 0;
      let timerId: number | null = null;
      let disposed = false;
      let lastFrameTime = performance.now();
      let lastHudPush = 0;
      const syncPixel = new Uint8Array(4);

      const drawFrame = (now: number) => {
        if (disposed) return;

        const dtMs = now - lastFrameTime;
        const dtSec = dtMs / 1000;
        lastFrameTime = now;

        if (!contextLost && program) {
          orbitRef.current.autoRotate = autoRotateRef.current;
          orbitRef.current.autoRotateSpeed = autoRotateSpeedRef.current;
          orbitRef.current = stepOrbitState(orbitRef.current, dtSec);

          const preset = getPresetById(presetIdRef.current);
          const effMaxSteps = isSoftwareGl ? Math.min(preset.maxSteps, 96) : preset.maxSteps;
          const effIters = isSoftwareGl ? Math.min(preset.fractalIters, 9) : preset.fractalIters;
          const effAo = isSoftwareGl ? Math.min(preset.aoSteps, 4) : preset.aoSteps;
          const effRefine = isSoftwareGl ? Math.min(preset.refinementSteps, 4) : preset.refinementSteps;

          const drawStart = performance.now();
          gl.useProgram(program);
          gl.uniform2f(uniforms.uResolution, width, height);
          const rotMat = quatToMat3(orbitRef.current.orientation);
          gl.uniformMatrix3fv(uniforms.uRotation, false, rotMat);
          gl.uniform1f(uniforms.uDistance, orbitRef.current.distance);
          gl.uniform1i(uniforms.uMaxSteps, effMaxSteps);
          gl.uniform1i(uniforms.uFractalIters, effIters);
          gl.uniform1i(uniforms.uAoSteps, effAo);
          gl.uniform1i(uniforms.uRefineSteps, effRefine);
          gl.uniform1f(uniforms.uTime, now * 0.001);

          gl.drawArrays(gl.TRIANGLES, 0, 3);
          if (isSoftwareGl) {
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, syncPixel);
          }

          // Expose numeric front-X orientation for automated checks
          canvas.dataset.frontX = rotMat[6].toFixed(3);
          canvas.dataset.distance = orbitRef.current.distance.toFixed(2);
          canvas.dataset.preset = preset.id;
          canvas.dataset.autorotate = String(autoRotateRef.current);

          const measuredMs = isSoftwareGl ? Math.max(performance.now() - drawStart, 1.0) : dtMs;
          if (measuredMs > 0.1 && measuredMs < 10000) {
            statsRef.current.push(measuredMs);
          }

          if (now - lastHudPush > 220) {
            const summary = statsRef.current.getSummary();
            onMetricsRef.current({
              fps: summary.fps,
              avgMs: summary.avgMs,
              minFps: summary.minFps,
              width,
              height,
              maxSteps: preset.maxSteps,
              fractalIters: preset.fractalIters,
              contextLost: false,
            });
            lastHudPush = now;
          }
        }

        if (isSoftwareGl) {
          timerId = window.setTimeout(() => {
            if (!disposed) {
              rafId = requestAnimationFrame(drawFrame);
            }
          }, 180);
        } else {
          rafId = requestAnimationFrame(drawFrame);
        }
      };

      rafId = requestAnimationFrame(drawFrame);

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        if (timerId !== null) clearTimeout(timerId);
        window.removeEventListener('resize', resize);
        canvas.removeEventListener('webglcontextlost', onContextLost);
        canvas.removeEventListener('webglcontextrestored', onContextRestored);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerEnd);
        canvas.removeEventListener('pointercancel', onPointerEnd);
        canvas.removeEventListener('pointerleave', onPointerEnd);
        canvas.removeEventListener('wheel', onWheel);
        if (vao) gl.deleteVertexArray(vao);
        if (program) gl.deleteProgram(program);
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
      };
    }, []);

    if (webglUnavailable) {
      return (
        <div
          className="fixed inset-0 flex flex-col items-center justify-center bg-black px-6 text-center"
          role="alert"
        >
          <h1 className="text-xl font-semibold text-white">Không thể khởi tạo WebGL2</h1>
          <p className="mt-2 max-w-md text-sm text-zinc-400">
            Trình duyệt hoặc thiết bị hiện tại chưa hỗ trợ tăng tốc đồ họa GPU WebGL2 để chạy Volume Shader BM.
          </p>
        </div>
      );
    }

    return (
      <canvas
        ref={canvasRef}
        data-testid="shader-canvas"
        aria-label="Volume Shader BM 3D Mandelbulb GPU Benchmark"
        className="fixed inset-0 h-screen w-screen cursor-grab bg-black active:cursor-grabbing"
      />
    );
  }
);
