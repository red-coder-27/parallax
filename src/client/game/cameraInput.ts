import {
  clampPitchDeg,
  sanitizePose,
  wrapAngleDeg,
} from '../../shared/geometry/camera.ts';
import type { CameraPose } from '../../shared/geometry/types.ts';

export const DRAG_SENSITIVITY_DEG_PER_PX = 0.36;
export const INERTIA_VELOCITY_SCALE = 0.55;
export const INERTIA_DAMPING = 0.84;
export const INERTIA_STOP_THRESHOLD = 0.015;
export const KEYBOARD_STEP_DEG = 2.5;
export const KEYBOARD_FINE_STEP_DEG = 0.6;
export const STEPPER_STEP_DEG = 2.5;

export type PointerPhase = 'IDLE' | 'DRAGGING';

export type CameraInputState = {
  readonly phase: PointerPhase;
  readonly activePointerId: number | null;
  readonly lastX: number;
  readonly lastY: number;
  readonly pose: CameraPose;
  readonly velocity: { readonly vx: number; readonly vy: number };
};

export type PointerDownInput = {
  readonly pointerId: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly pointerType?: string;
  readonly button?: number;
  readonly locked?: boolean;
};

export type PointerMoveInput = {
  readonly pointerId: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly locked?: boolean;
};

export type PointerTargetLike = {
  addEventListener: (
    type: string,
    listener: EventListenerOrEventListenerObject
  ) => void;
  removeEventListener: (
    type: string,
    listener: EventListenerOrEventListenerObject
  ) => void;
  setPointerCapture?: (pointerId: number) => void;
  releasePointerCapture?: (pointerId: number) => void;
  hasPointerCapture?: (pointerId: number) => boolean;
};

export const createCameraInputState = (pose: CameraPose): CameraInputState => ({
  phase: 'IDLE',
  activePointerId: null,
  lastX: 0,
  lastY: 0,
  pose: sanitizePose(pose),
  velocity: { vx: 0, vy: 0 },
});

/**
 * Transition IDLE -> DRAGGING on primary pointer down.
 * Ignores secondary mouse buttons and additional fingers while a drag is active.
 */
export const beginPointerDrag = (
  state: CameraInputState,
  input: PointerDownInput
): { readonly next: CameraInputState; readonly accepted: boolean } => {
  if (input.locked || state.phase === 'DRAGGING') {
    return { next: state, accepted: false };
  }
  if (
    input.pointerType === 'mouse' &&
    input.button !== undefined &&
    input.button !== 0
  ) {
    return { next: state, accepted: false };
  }
  if (!Number.isFinite(input.clientX) || !Number.isFinite(input.clientY)) {
    return { next: state, accepted: false };
  }

  return {
    accepted: true,
    next: {
      ...state,
      phase: 'DRAGGING',
      activePointerId: input.pointerId,
      lastX: input.clientX,
      lastY: input.clientY,
      velocity: { vx: 0, vy: 0 },
    },
  };
};

/**
 * Apply relative pointer displacement to spherical Orbit (wrapped [-180, 180))
 * and Tilt (clamped [-75, 75]) when the active pointer moves.
 */
export const movePointerDrag = (
  state: CameraInputState,
  input: PointerMoveInput
): { readonly next: CameraInputState; readonly moved: boolean } => {
  if (
    input.locked ||
    state.phase !== 'DRAGGING' ||
    state.activePointerId !== input.pointerId
  ) {
    return { next: state, moved: false };
  }
  if (!Number.isFinite(input.clientX) || !Number.isFinite(input.clientY)) {
    return { next: state, moved: false };
  }

  const dx = input.clientX - state.lastX;
  const dy = input.clientY - state.lastY;
  const dYaw = -dx * DRAG_SENSITIVITY_DEG_PER_PX;
  const dPitch = dy * DRAG_SENSITIVITY_DEG_PER_PX;

  return {
    moved: true,
    next: {
      ...state,
      lastX: input.clientX,
      lastY: input.clientY,
      pose: {
        ...state.pose,
        yawDeg: wrapAngleDeg(state.pose.yawDeg + dYaw),
        pitchDeg: clampPitchDeg(state.pose.pitchDeg + dPitch),
      },
      velocity: {
        vx: dYaw * INERTIA_VELOCITY_SCALE,
        vy: dPitch * INERTIA_VELOCITY_SCALE,
      },
    },
  };
};

/**
 * Transition DRAGGING -> IDLE on pointerup, clearing active pointer & stale coordinates.
 */
export const endPointerDrag = (
  state: CameraInputState,
  pointerId?: number
): { readonly next: CameraInputState; readonly released: boolean } => {
  if (state.phase !== 'DRAGGING') {
    return { next: state, released: false };
  }
  if (pointerId !== undefined && state.activePointerId !== pointerId) {
    return { next: state, released: false };
  }
  return {
    released: true,
    next: {
      ...state,
      phase: 'IDLE',
      activePointerId: null,
      lastX: 0,
      lastY: 0,
    },
  };
};

/**
 * Transition DRAGGING -> IDLE on pointercancel, lostpointercapture, or mode reset,
 * clearing both stale coordinates and residual inertia velocity.
 */
export const cancelPointerDrag = (
  state: CameraInputState,
  pointerId?: number
): { readonly next: CameraInputState; readonly cancelled: boolean } => {
  if (state.phase !== 'DRAGGING') {
    return { next: state, cancelled: false };
  }
  if (pointerId !== undefined && state.activePointerId !== pointerId) {
    return { next: state, cancelled: false };
  }
  return {
    cancelled: true,
    next: {
      ...state,
      phase: 'IDLE',
      activePointerId: null,
      lastX: 0,
      lastY: 0,
      velocity: { vx: 0, vy: 0 },
    },
  };
};

/**
 * Apply deterministic keyboard or stepper delta with uniform wrapping/clamping.
 */
export const applyCameraStep = (
  state: CameraInputState,
  deltaYawDeg: number,
  deltaPitchDeg: number
): CameraInputState => ({
  ...state,
  pose: {
    ...state.pose,
    yawDeg: wrapAngleDeg(state.pose.yawDeg + deltaYawDeg),
    pitchDeg: clampPitchDeg(state.pose.pitchDeg + deltaPitchDeg),
  },
  velocity: { vx: 0, vy: 0 },
});

/**
 * Advance post-drag inertial damping when IDLE.
 */
export const stepCameraInertia = (state: CameraInputState): CameraInputState => {
  if (state.phase === 'DRAGGING') {
    return state;
  }
  const { vx, vy } = state.velocity;
  if (
    Math.abs(vx) <= INERTIA_STOP_THRESHOLD &&
    Math.abs(vy) <= INERTIA_STOP_THRESHOLD
  ) {
    if (vx === 0 && vy === 0) {
      return state;
    }
    return { ...state, velocity: { vx: 0, vy: 0 } };
  }
  return {
    ...state,
    pose: {
      ...state.pose,
      yawDeg: wrapAngleDeg(state.pose.yawDeg + vx),
      pitchDeg: clampPitchDeg(state.pose.pitchDeg + vy),
    },
    velocity: {
      vx: vx * INERTIA_DAMPING,
      vy: vy * INERTIA_DAMPING,
    },
  };
};

export const safeSetPointerCapture = (
  target: PointerTargetLike,
  pointerId: number
): void => {
  try {
    target.setPointerCapture?.(pointerId);
  } catch {
    // Ignore if browser rejects capture on synthetic or already-ended pointers
  }
};

export const safeReleasePointerCapture = (
  target: PointerTargetLike,
  pointerId: number
): void => {
  try {
    if (target.hasPointerCapture?.(pointerId)) {
      target.releasePointerCapture?.(pointerId);
    }
  } catch {
    // Ignore if browser already released capture
  }
};

export type PointerAttachmentCallbacks = {
  readonly getState: () => CameraInputState;
  readonly setState: (next: CameraInputState) => void;
  readonly isLocked: () => boolean;
  readonly onDragStart: () => void;
};

/**
 * Attach unified Pointer Events lifecycle (pointerdown, pointermove, pointerup,
 * pointercancel, lostpointercapture) to a mounted canvas element and return a
 * cleanup disposer.
 */
export const attachCanvasPointerHandlers = (
  target: PointerTargetLike,
  callbacks: PointerAttachmentCallbacks,
  blurTarget?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>
): (() => void) => {
  const onPointerDown = (rawEvent: Event) => {
    const e = rawEvent as PointerEvent;
    const { next, accepted } = beginPointerDrag(callbacks.getState(), {
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      pointerType: e.pointerType,
      button: e.button,
      locked: callbacks.isLocked(),
    });
    if (!accepted) {
      return;
    }
    callbacks.setState(next);
    safeSetPointerCapture(target, e.pointerId);
    callbacks.onDragStart();
  };

  const onPointerMove = (rawEvent: Event) => {
    const e = rawEvent as PointerEvent;
    const { next, moved } = movePointerDrag(callbacks.getState(), {
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      locked: callbacks.isLocked(),
    });
    if (moved) {
      callbacks.setState(next);
    }
  };

  const onPointerUp = (rawEvent: Event) => {
    const e = rawEvent as PointerEvent;
    const { next, released } = endPointerDrag(callbacks.getState(), e.pointerId);
    if (released) {
      callbacks.setState(next);
      safeReleasePointerCapture(target, e.pointerId);
    }
  };

  const onPointerCancel = (rawEvent: Event) => {
    const e = rawEvent as PointerEvent;
    const { next, cancelled } = cancelPointerDrag(
      callbacks.getState(),
      e.pointerId
    );
    if (cancelled) {
      callbacks.setState(next);
      safeReleasePointerCapture(target, e.pointerId);
    }
  };

  const onLostPointerCapture = (rawEvent: Event) => {
    const e = rawEvent as PointerEvent;
    const { next, cancelled } = cancelPointerDrag(
      callbacks.getState(),
      e.pointerId
    );
    if (cancelled) {
      callbacks.setState(next);
    }
  };

  const onWindowBlur = () => {
    const current = callbacks.getState();
    if (current.phase === 'DRAGGING') {
      const pid = current.activePointerId;
      const { next } = cancelPointerDrag(current);
      callbacks.setState(next);
      if (pid !== null) {
        safeReleasePointerCapture(target, pid);
      }
    }
  };

  target.addEventListener('pointerdown', onPointerDown);
  target.addEventListener('pointermove', onPointerMove);
  target.addEventListener('pointerup', onPointerUp);
  target.addEventListener('pointercancel', onPointerCancel);
  target.addEventListener('lostpointercapture', onLostPointerCapture);
  blurTarget?.addEventListener('blur', onWindowBlur);

  return () => {
    const current = callbacks.getState();
    if (current.phase === 'DRAGGING' && current.activePointerId !== null) {
      safeReleasePointerCapture(target, current.activePointerId);
      const { next } = cancelPointerDrag(current);
      callbacks.setState(next);
    }
    target.removeEventListener('pointerdown', onPointerDown);
    target.removeEventListener('pointermove', onPointerMove);
    target.removeEventListener('pointerup', onPointerUp);
    target.removeEventListener('pointercancel', onPointerCancel);
    target.removeEventListener('lostpointercapture', onLostPointerCapture);
    blurTarget?.removeEventListener('blur', onWindowBlur);
  };
};
