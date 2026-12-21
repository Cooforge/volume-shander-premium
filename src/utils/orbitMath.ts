export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface Mat3Tuple {
  // Column-major 3x3 matrix for GLSL mat3 uniform
  elements: [
    number, number, number,
    number, number, number,
    number, number, number
  ];
}

export interface OrbitState {
  orientation: Quat;
  velYaw: number;
  velPitch: number;
  distance: number;
  targetDistance: number;
  autoRotate: boolean;
  autoRotateSpeed: number; // radians/sec (positive = rotate fractal to the left)
  isDragging: boolean;
}

export const MIN_DISTANCE = 1.65;
export const MAX_DISTANCE = 4.6;
export const DEFAULT_DISTANCE = 2.68;
export const DEFAULT_AUTO_ROTATE_SPEED = 0.16; // rad/s left

export function quatIdentity(): Quat {
  return { x: 0, y: 0, z: 0, w: 1 };
}

export function quatNormalize(q: Quat): Quat {
  const len = Math.hypot(q.x, q.y, q.z, q.w);
  if (len === 0) return quatIdentity();
  return {
    x: q.x / len,
    y: q.y / len,
    z: q.z / len,
    w: q.w / len,
  };
}

export function quatMultiply(a: Quat, b: Quat): Quat {
  return quatNormalize({
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  });
}

export function quatFromAxisAngle(ax: number, ay: number, az: number, angle: number): Quat {
  const len = Math.hypot(ax, ay, az);
  if (len === 0) return quatIdentity();
  const half = angle * 0.5;
  const s = Math.sin(half) / len;
  return {
    x: ax * s,
    y: ay * s,
    z: az * s,
    w: Math.cos(half),
  };
}

export function quatFromEulerYXZ(yaw: number, pitch: number, roll: number): Quat {
  const qy = quatFromAxisAngle(0, 1, 0, yaw);
  const qx = quatFromAxisAngle(1, 0, 0, pitch);
  const qz = quatFromAxisAngle(0, 0, 1, roll);
  return quatMultiply(quatMultiply(qy, qx), qz);
}

/**
 * Converts a unit quaternion to a column-major 3x3 rotation matrix
 * matching GLSL's mat3 constructor layout.
 */
export function quatToMat3(q: Quat): Float32Array {
  const n = quatNormalize(q);
  const { x, y, z, w } = n;
  const xx = x * x;
  const yy = y * y;
  const zz = z * z;
  const xy = x * y;
  const xz = x * z;
  const yz = y * z;
  const wx = w * x;
  const wy = w * y;
  const wz = w * z;

  return new Float32Array([
    1 - 2 * (yy + zz), 2 * (xy + wz),     2 * (xz - wy),
    2 * (xy - wz),     1 - 2 * (xx + zz), 2 * (yz + wx),
    2 * (xz + wy),     2 * (yz - wx),     1 - 2 * (xx + yy),
  ]);
}

/**
 * Default fractal orientation tuned to match the attached reference image:
 * central emerald/cyan broccoli lobe facing front-left, prominent violet/magenta
 * vertical ridge slicing slightly right of center, lime terraced canyons,
 * sweeping winged lobes left and right.
 */
export function createInitialOrientation(): Quat {
  return quatFromEulerYXZ(1.38, 0.12, 0.06);
}

export function createInitialOrbitState(): OrbitState {
  return {
    orientation: createInitialOrientation(),
    velYaw: 0,
    velPitch: 0,
    distance: DEFAULT_DISTANCE,
    targetDistance: DEFAULT_DISTANCE,
    autoRotate: true,
    autoRotateSpeed: DEFAULT_AUTO_ROTATE_SPEED,
    isDragging: false,
  };
}

/**
 * Applies screen-space drag rotation in full 360° without gimbal lock.
 * Moving mouse right (dx > 0) turns front face to the right (camera-intuitive trackball).
 */
export function applyDragRotation(state: OrbitState, dxPx: number, dyPx: number, sensitivity = 0.0055): OrbitState {
  const dYaw = dxPx * sensitivity;
  const dPitch = dyPx * sensitivity;
  const qYaw = quatFromAxisAngle(0, 1, 0, dYaw);
  const qPitch = quatFromAxisAngle(1, 0, 0, dPitch);
  return {
    ...state,
    orientation: quatMultiply(quatMultiply(qYaw, qPitch), state.orientation),
    velYaw: dYaw,
    velPitch: dPitch,
  };
}

export function applyZoomDelta(state: OrbitState, delta: number): OrbitState {
  const next = Math.max(MIN_DISTANCE, Math.min(MAX_DISTANCE, state.targetDistance + delta));
  return {
    ...state,
    targetDistance: next,
  };
}

/**
 * Advances orbit orientation and zoom using frame-rate-independent exponential damping.
 * When autoRotate is true and the user isn't dragging, the front of the fractal rotates
 * smoothly TO THE LEFT (negative screen-space yaw).
 */
export function stepOrbitState(state: OrbitState, dtSec: number): OrbitState {
  const dt = Math.min(Math.max(dtSec, 0), 0.1);
  let orientation = state.orientation;
  let velYaw = state.velYaw;
  let velPitch = state.velPitch;

  if (!state.isDragging) {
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

    if (state.autoRotate) {
      // Negative yaw moves the front face (+Z) toward the left (-X)
      const qAuto = quatFromAxisAngle(0, 1, 0, -state.autoRotateSpeed * dt);
      orientation = quatMultiply(qAuto, orientation);
    }
  }

  const zoomAlpha = 1 - Math.exp(-10 * dt);
  const distance = state.distance + (state.targetDistance - state.distance) * zoomAlpha;

  return {
    ...state,
    orientation,
    velYaw,
    velPitch,
    distance,
  };
}

export function resetOrbitState(state: OrbitState): OrbitState {
  return {
    ...state,
    orientation: createInitialOrientation(),
    velYaw: 0,
    velPitch: 0,
    targetDistance: DEFAULT_DISTANCE,
  };
}

export class FrameStatsTracker {
  private readonly samples: number[] = [];
  private readonly maxSamples: number;

  constructor(maxSamples = 45) {
    this.maxSamples = maxSamples;
  }

  push(frameMs: number): void {
    if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 10000) return;
    this.samples.push(frameMs);
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
  }

  getSummary(): { fps: number; avgMs: number; minFps: number; maxMs: number } {
    if (this.samples.length === 0) {
      return { fps: 0, avgMs: 0, minFps: 0, maxMs: 0 };
    }
    let sum = 0;
    let maxMs = 0;
    for (let i = 0; i < this.samples.length; i++) {
      sum += this.samples[i];
      if (this.samples[i] > maxMs) maxMs = this.samples[i];
    }
    const avgMs = sum / this.samples.length;
    const fps = avgMs > 0 ? 1000 / avgMs : 0;
    const minFps = maxMs > 0 ? 1000 / maxMs : 0;
    return {
      fps,
      avgMs,
      minFps,
      maxMs,
    };
  }

  reset(): void {
    this.samples.length = 0;
  }
}

export function detectSoftwareGl(rendererStr: string): boolean {
  return /swiftshader|llvmpipe|software|mesa offscreen|subzero/i.test(rendererStr);
}
