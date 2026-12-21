import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDragRotation,
  applyZoomDelta,
  createInitialOrbitState,
  detectSoftwareGl,
  FrameStatsTracker,
  MAX_DISTANCE,
  MIN_DISTANCE,
  quatToMat3,
  resetOrbitState,
  stepOrbitState,
} from './orbitMath';
import { BENCHMARK_PRESETS, FRAGMENT_SHADER_SOURCE, getPresetById } from './shaderSource';
import { getGitHubPagesFiles } from './githubFiles';

function transformFrontVector(mat: Float32Array): [number, number, number] {
  // Column-major 3x3 * (0, 0, 1) returns the 3rd column
  return [mat[6], mat[7], mat[8]];
}

test('auto-rotate moves the front face (+Z) toward the left (-X)', () => {
  const initial = createInitialOrbitState();
  // Start neutral so direction is unambiguous
  initial.orientation = { x: 0, y: 0, z: 0, w: 1 };
  initial.autoRotate = true;
  initial.isDragging = false;

  const stepped = stepOrbitState(initial, 0.1);
  const front = transformFrontVector(quatToMat3(stepped.orientation));

  assert.ok(front[0] < -0.01, `expected front X to move left (<0), got ${front[0]}`);
});

test('auto-rotate pauses when disabled or while dragging', () => {
  const base = createInitialOrbitState();
  base.orientation = { x: 0, y: 0, z: 0, w: 1 };
  base.autoRotate = false;

  const paused = stepOrbitState(base, 0.1);
  assert.deepEqual(paused.orientation, base.orientation);

  base.autoRotate = true;
  base.isDragging = true;
  const held = stepOrbitState(base, 0.1);
  assert.deepEqual(held.orientation, base.orientation);
});

test('360-degree drag rotation stays unit-normalized across full turns', () => {
  let state = createInitialOrbitState();
  for (let i = 0; i < 400; i++) {
    state = applyDragRotation(state, 18, 9);
  }
  const len = Math.hypot(
    state.orientation.x,
    state.orientation.y,
    state.orientation.z,
    state.orientation.w
  );
  assert.ok(Math.abs(len - 1) < 1e-5, `quaternion drifted from unit length: ${len}`);
});

test('zoom clamps cleanly within min and max distance bounds', () => {
  let state = createInitialOrbitState();
  state = applyZoomDelta(state, -100);
  assert.equal(state.targetDistance, MIN_DISTANCE);

  state = applyZoomDelta(state, 100);
  assert.equal(state.targetDistance, MAX_DISTANCE);
});

test('reset restores default orientation and target distance', () => {
  let state = createInitialOrbitState();
  const expectedOrientation = state.orientation;
  state = applyDragRotation(state, 140, -80);
  state = applyZoomDelta(state, -0.5);
  state = resetOrbitState(state);

  assert.deepEqual(state.orientation, expectedOrientation);
  assert.equal(state.targetDistance, createInitialOrbitState().targetDistance);
  assert.equal(state.velYaw, 0);
  assert.equal(state.velPitch, 0);
});

test('frame stats tracker computes accurate FPS and ms summaries', () => {
  const tracker = new FrameStatsTracker(10);
  tracker.push(16);
  tracker.push(20);
  tracker.push(24);
  const summary = tracker.getSummary();
  assert.equal(summary.avgMs, 20);
  assert.equal(summary.fps, 50);
  assert.equal(summary.maxMs, 24);
  assert.ok(Math.abs(summary.minFps - 1000 / 24) < 1e-6);
});

test('software GL detector matches SwiftShader and llvmpipe', () => {
  assert.equal(detectSoftwareGl('Google Inc. (Google) ANGLE SwiftShader'), true);
  assert.equal(detectSoftwareGl('llvmpipe (LLVM 15.0.7, 256 bits)'), true);
  assert.equal(detectSoftwareGl('NVIDIA GeForce RTX 4090 Direct3D11'), false);
  assert.equal(detectSoftwareGl('Apple M3 Max'), false);
});

test('benchmark presets scale monotonically in GPU load', () => {
  assert.equal(BENCHMARK_PRESETS.length, 4);
  for (let i = 1; i < BENCHMARK_PRESETS.length; i++) {
    assert.ok(BENCHMARK_PRESETS[i].maxSteps > BENCHMARK_PRESETS[i - 1].maxSteps);
    assert.ok(BENCHMARK_PRESETS[i].fractalIters > BENCHMARK_PRESETS[i - 1].fractalIters);
  }
  assert.equal(getPresetById('extreme').maxSteps, 360);
});

test('GitHub Pages bundle emits exactly index.html, style.css, and script.js', () => {
  const files = getGitHubPagesFiles();
  assert.deepEqual(
    files.map((f) => f.filename),
    ['index.html', 'style.css', 'script.js']
  );
  const html = files[0].content;
  const js = files[2].content;
  assert.ok(html.includes('href="style.css"'));
  assert.ok(html.includes('src="script.js"'));
  assert.ok(js.includes('mandelbulbDE'));
  assert.ok(FRAGMENT_SHADER_SOURCE.includes('spectralPalette'));
});
