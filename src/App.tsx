import { useCallback, useEffect, useRef, useState } from 'react';
import { Code2, Maximize2, Minimize2, Pause, Play, RotateCcw } from 'lucide-react';
import {
  BenchmarkMetrics,
  VolumeShaderCanvas,
  VolumeShaderCanvasHandle,
} from './components/VolumeShaderCanvas';
import { GitHubFilesDrawer } from './components/GitHubFilesDrawer';
import { BENCHMARK_PRESETS, BenchmarkPreset, DEFAULT_PRESET_ID } from './utils/shaderSource';
import { DEFAULT_AUTO_ROTATE_SPEED } from './utils/orbitMath';

const INITIAL_METRICS: BenchmarkMetrics = {
  fps: 0,
  avgMs: 0,
  minFps: 0,
  width: 0,
  height: 0,
  maxSteps: 360,
  fractalIters: 14,
  contextLost: false,
};

export default function App() {
  const canvasHandleRef = useRef<VolumeShaderCanvasHandle | null>(null);
  const [presetId, setPresetId] = useState<BenchmarkPreset['id']>(DEFAULT_PRESET_ID);
  const [autoRotate, setAutoRotate] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [metrics, setMetrics] = useState<BenchmarkMetrics>(INITIAL_METRICS);

  const handleMetrics = useCallback((next: BenchmarkMetrics) => {
    setMetrics(next);
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false);
      } else if (e.key === ' ' && !drawerOpen && document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
        setAutoRotate((prev) => !prev);
      } else if ((e.key === 'r' || e.key === 'R') && !drawerOpen) {
        canvasHandleRef.current?.resetView();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside sandboxed iframe
    }
  };

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-black">
      <VolumeShaderCanvas
        ref={canvasHandleRef}
        presetId={presetId}
        autoRotate={autoRotate}
        autoRotateSpeed={DEFAULT_AUTO_ROTATE_SPEED}
        onMetrics={handleMetrics}
      />

      {/* Top HUD: stacks cleanly on mobile, splits left/right on desktop */}
      <div className="pointer-events-none fixed inset-x-3 top-3 z-20 flex flex-col gap-2 sm:inset-x-4 sm:top-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="hud-surface flex w-fit flex-col gap-0.5 rounded-lg px-3.5 py-2">
          <h1 className="text-sm font-semibold tracking-tight text-white">Volume Shader BM</h1>
          <div
            className="flex items-center gap-1.5 font-mono text-xs tabular-nums text-zinc-300"
            aria-live="polite"
          >
            <span>{metrics.fps > 0 ? `${metrics.fps.toFixed(1)} FPS` : '— FPS'}</span>
            <span aria-hidden="true" className="text-white/30">·</span>
            <span>{metrics.avgMs > 0 ? `${metrics.avgMs.toFixed(1)} ms` : '— ms'}</span>
            <span aria-hidden="true" className="hidden text-white/30 sm:inline">·</span>
            <span className="hidden sm:inline">
              {metrics.width > 0 ? `${metrics.width}×${metrics.height}` : '—'}
            </span>
          </div>
        </div>

        <div
          className="hud-surface pointer-events-auto flex w-fit items-center gap-1 rounded-lg p-1"
          role="group"
          aria-label="Mức tải GPU"
        >
          {BENCHMARK_PRESETS.map((preset) => {
            const active = preset.id === presetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setPresetId(preset.id)}
                title={preset.sublabel}
                aria-pressed={active}
                className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-emerald-400 sm:px-3 ${
                  active
                    ? 'bg-white text-zinc-950'
                    : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom-left: Quiet interaction hint */}
      <div className="hud-surface pointer-events-none fixed bottom-4 left-4 z-20 hidden rounded-lg px-3 py-2 text-xs text-zinc-300 md:block">
        Kéo chuột hoặc chạm tay xoay 360° · Cuộn / chụm để phóng to
      </div>

      {/* Bottom-right: Core controls + GitHub 3 files export */}
      <div className="fixed right-4 bottom-4 left-4 z-20 flex flex-wrap items-center justify-center gap-2 md:left-auto md:justify-end">
        <button
          type="button"
          onClick={() => setAutoRotate((prev) => !prev)}
          aria-pressed={autoRotate}
          className={`flex min-h-10 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-emerald-400 ${
            autoRotate
              ? 'border-emerald-400/45 bg-emerald-950/85 text-emerald-200 hover:bg-emerald-900/90'
              : 'hud-surface text-zinc-200 hover:bg-zinc-800/90 hover:text-white'
          }`}
        >
          {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{autoRotate ? 'Tự xoay trái: Bật' : 'Tự xoay trái: Tắt'}</span>
        </button>

        <button
          type="button"
          onClick={() => canvasHandleRef.current?.resetView()}
          aria-label="Đặt lại góc nhìn"
          className="hud-surface flex min-h-10 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800/90 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Đặt lại</span>
        </button>

        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
          className="hud-surface flex min-h-10 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800/90 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{isFullscreen ? 'Thoát' : 'Toàn màn hình'}</span>
        </button>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex min-h-10 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-white/20 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-emerald-400"
        >
          <Code2 className="h-3.5 w-3.5" />
          <span>3 File GitHub</span>
        </button>
      </div>

      {metrics.contextLost && (
        <div
          className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-black/90 px-6 text-center"
          role="alert"
        >
          <p className="text-base font-semibold text-white">GPU tạm mất ngữ cảnh WebGL</p>
          <p className="mt-1 text-sm text-zinc-400">
            Mức tải hiện tại vượt quá khả năng xử lý hoặc hệ thống đang khôi phục trình điều khiển GPU.
          </p>
        </div>
      )}

      <GitHubFilesDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </main>
  );
}
