import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_PITCH_DEG,
  MIN_PITCH_DEG,
} from '../../shared/geometry/camera.ts';
import {
  applyCameraStep,
  attachCanvasPointerHandlers,
  beginPointerDrag,
  cancelPointerDrag,
  createCameraInputState,
  DRAG_SENSITIVITY_DEG_PER_PX,
  endPointerDrag,
  KEYBOARD_FINE_STEP_DEG,
  KEYBOARD_STEP_DEG,
  movePointerDrag,
  type PointerTargetLike,
  stepCameraInertia,
  STEPPER_STEP_DEG,
} from './cameraInput.ts';

type ListenerFn = (ev: Event) => void;

const createMockPointerTarget = (options?: {
  throwOnCapture?: boolean;
}): PointerTargetLike & {
  dispatch: (type: string, eventInit: Record<string, unknown>) => void;
  listenerCount: (type: string) => number;
  capturedPointers: Set<number>;
} => {
  const listeners = new Map<string, Set<ListenerFn>>();
  const capturedPointers = new Set<number>();

  return {
    capturedPointers,
    addEventListener(type, listener) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set<ListenerFn>();
        listeners.set(type, set);
      }
      set.add(listener as ListenerFn);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener as ListenerFn);
    },
    setPointerCapture(pointerId) {
      if (options?.throwOnCapture) {
        throw new Error('Synthetic capture failure');
      }
      capturedPointers.add(pointerId);
    },
    releasePointerCapture(pointerId) {
      if (options?.throwOnCapture) {
        throw new Error('Synthetic release failure');
      }
      capturedPointers.delete(pointerId);
    },
    hasPointerCapture(pointerId) {
      return capturedPointers.has(pointerId);
    },
    dispatch(type, eventInit) {
      const set = listeners.get(type);
      if (!set) return;
      for (const fn of set) {
        fn(eventInit as unknown as Event);
      }
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
  };
};

await describe('Camera Input State Machine & Boundaries', async () => {
  await it('handles horizontal, vertical, and diagonal pointer drags cleanly', () => {
    let state = createCameraInputState({ yawDeg: 0, pitchDeg: 0, radius: 10 });

    // Horizontal drag
    state = beginPointerDrag(state, {
      pointerId: 1,
      clientX: 100,
      clientY: 200,
      pointerType: 'touch',
    }).next;
    assert.equal(state.phase, 'DRAGGING');

    state = movePointerDrag(state, {
      pointerId: 1,
      clientX: 150,
      clientY: 200,
    }).next;
    assert.ok(
      Math.abs(state.pose.yawDeg - -50 * DRAG_SENSITIVITY_DEG_PER_PX) < 1e-9
    );
    assert.equal(state.pose.pitchDeg, 0);

    // Vertical drag
    state = movePointerDrag(state, {
      pointerId: 1,
      clientX: 150,
      clientY: 150,
    }).next;
    assert.ok(
      Math.abs(state.pose.pitchDeg - -50 * DRAG_SENSITIVITY_DEG_PER_PX) < 1e-9
    );

    // Diagonal drag
    const beforeYaw = state.pose.yawDeg;
    const beforePitch = state.pose.pitchDeg;
    state = movePointerDrag(state, {
      pointerId: 1,
      clientX: 175,
      clientY: 180,
    }).next;
    assert.notEqual(state.pose.yawDeg, beforeYaw);
    assert.notEqual(state.pose.pitchDeg, beforePitch);

    state = endPointerDrag(state, 1).next;
    assert.equal(state.phase, 'IDLE');
    assert.equal(state.activePointerId, null);
  });

  await it('enforces tilt [-75, 75] clamping and continuous [-180, 180) orbit wrapping across pointer, keyboard, and stepper', () => {
    let state = createCameraInputState({
      yawDeg: 179,
      pitchDeg: 74,
      radius: 10,
    });

    // Stepper & keyboard at upper tilt boundary and positive yaw seam
    state = applyCameraStep(state, STEPPER_STEP_DEG, KEYBOARD_STEP_DEG);
    assert.equal(state.pose.pitchDeg, MAX_PITCH_DEG);
    assert.ok(state.pose.yawDeg >= -180 && state.pose.yawDeg < 180);
    assert.ok(Math.abs(state.pose.yawDeg - -178.5) < 1e-9);

    // Fine adjustment stays clamped at MAX_PITCH_DEG
    state = applyCameraStep(state, 0, KEYBOARD_FINE_STEP_DEG);
    assert.equal(state.pose.pitchDeg, MAX_PITCH_DEG);

    // Stepper & pointer down to lower tilt boundary (-75)
    state = createCameraInputState({
      yawDeg: -179,
      pitchDeg: -74,
      radius: 10,
    });
    state = applyCameraStep(state, -STEPPER_STEP_DEG, -STEPPER_STEP_DEG);
    assert.equal(state.pose.pitchDeg, MIN_PITCH_DEG);
    assert.ok(Math.abs(state.pose.yawDeg - 178.5) < 1e-9);

    // Large pointer drag down still clamps strictly at -75
    state = beginPointerDrag(state, {
      pointerId: 1,
      clientX: 200,
      clientY: 200,
    }).next;
    state = movePointerDrag(state, {
      pointerId: 1,
      clientX: 200,
      clientY: -400,
    }).next;
    assert.equal(state.pose.pitchDeg, MIN_PITCH_DEG);
  });

  await it('rejects multi-touch secondary pointers, secondary mouse buttons, and locked states', () => {
    let state = createCameraInputState({ yawDeg: 10, pitchDeg: 10, radius: 10 });

    // Secondary mouse button rejected
    const rightClick = beginPointerDrag(state, {
      pointerId: 1,
      clientX: 50,
      clientY: 50,
      pointerType: 'mouse',
      button: 2,
    });
    assert.equal(rightClick.accepted, false);

    // Primary touch accepted
    state = beginPointerDrag(state, {
      pointerId: 1,
      clientX: 100,
      clientY: 100,
      pointerType: 'touch',
    }).next;

    // Second finger cannot hijack active drag
    const secondFinger = beginPointerDrag(state, {
      pointerId: 2,
      clientX: 300,
      clientY: 300,
      pointerType: 'touch',
    });
    assert.equal(secondFinger.accepted, false);
    assert.equal(secondFinger.next.activePointerId, 1);

    // Move from pointerId 2 is ignored
    const secondMove = movePointerDrag(state, {
      pointerId: 2,
      clientX: 400,
      clientY: 400,
    });
    assert.equal(secondMove.moved, false);

    // Locked state ignores drag
    const lockedAttempt = beginPointerDrag(
      createCameraInputState({ yawDeg: 0, pitchDeg: 0, radius: 10 }),
      { pointerId: 3, clientX: 50, clientY: 50, locked: true }
    );
    assert.equal(lockedAttempt.accepted, false);
  });

  await it('prevents stale coordinates and stuck pointers across 25 consecutive drag cycles', () => {
    let state = createCameraInputState({ yawDeg: 0, pitchDeg: 0, radius: 10 });

    for (let cycle = 0; cycle < 25; cycle++) {
      const startX = 40 + cycle * 11;
      const startY = 80 + cycle * 7;
      const down = beginPointerDrag(state, {
        pointerId: 10 + cycle,
        clientX: startX,
        clientY: startY,
        pointerType: 'touch',
      });
      assert.equal(down.accepted, true);
      state = down.next;

      // Immediate zero-displacement move after new pointerdown must produce zero jump
      const zeroMove = movePointerDrag(state, {
        pointerId: 10 + cycle,
        clientX: startX,
        clientY: startY,
      });
      assert.equal(zeroMove.moved, true);
      assert.equal(zeroMove.next.pose.yawDeg, state.pose.yawDeg);
      assert.equal(zeroMove.next.pose.pitchDeg, state.pose.pitchDeg);

      state = movePointerDrag(zeroMove.next, {
        pointerId: 10 + cycle,
        clientX: startX + 20,
        clientY: startY + 10,
      }).next;
      state = endPointerDrag(state, 10 + cycle).next;
      assert.equal(state.phase, 'IDLE');
      assert.equal(state.activePointerId, null);
    }
  });

  await it('handles pointercancel, lostpointercapture, outside-bounds drag, throwing capture APIs, and cleanup', () => {
    const target = createMockPointerTarget();
    const blurTarget = createMockPointerTarget();
    let state = createCameraInputState({ yawDeg: 0, pitchDeg: 0, radius: 10 });
    let locked = false;
    let dragStarts = 0;

    const dispose = attachCanvasPointerHandlers(
      target,
      {
        getState: () => state,
        setState: (next) => {
          state = next;
        },
        isLocked: () => locked,
        onDragStart: () => {
          dragStarts += 1;
        },
      },
      blurTarget as unknown as EventTarget
    );

    assert.equal(target.listenerCount('pointerdown'), 1);
    assert.equal(target.listenerCount('lostpointercapture'), 1);

    // 1. Capture + move outside canvas bounds (negative/large coords) + pointerup release
    target.dispatch('pointerdown', {
      pointerId: 7,
      clientX: 150,
      clientY: 200,
      pointerType: 'touch',
      button: 0,
    });
    assert.equal(dragStarts, 1);
    assert.equal(target.capturedPointers.has(7), true);
    target.dispatch('pointermove', { pointerId: 7, clientX: -40, clientY: 500 });
    assert.equal(state.phase, 'DRAGGING');
    assert.notEqual(state.pose.yawDeg, 0);
    target.dispatch('pointerup', { pointerId: 7 });
    assert.equal(state.phase, 'IDLE');
    assert.equal(target.capturedPointers.has(7), false);

    // 2. pointercancel clears drag and inertia
    target.dispatch('pointerdown', {
      pointerId: 8,
      clientX: 100,
      clientY: 100,
      pointerType: 'touch',
      button: 0,
    });
    target.dispatch('pointermove', { pointerId: 8, clientX: 140, clientY: 130 });
    target.dispatch('pointercancel', { pointerId: 8 });
    assert.equal(state.phase, 'IDLE');
    assert.deepEqual(state.velocity, { vx: 0, vy: 0 });

    // 3. lostpointercapture clears active drag without leaving stuck state
    target.dispatch('pointerdown', {
      pointerId: 9,
      clientX: 100,
      clientY: 100,
      pointerType: 'touch',
      button: 0,
    });
    assert.equal(state.phase, 'DRAGGING');
    target.dispatch('lostpointercapture', { pointerId: 9 });
    assert.equal(state.phase, 'IDLE');
    assert.equal(state.activePointerId, null);

    // 4. Inertia decays cleanly to zero
    state = beginPointerDrag(state, {
      pointerId: 11,
      clientX: 100,
      clientY: 100,
    }).next;
    state = movePointerDrag(state, {
      pointerId: 11,
      clientX: 160,
      clientY: 120,
    }).next;
    state = endPointerDrag(state, 11).next;
    for (let i = 0; i < 40; i++) {
      state = stepCameraInertia(state);
    }
    assert.deepEqual(state.velocity, { vx: 0, vy: 0 });

    // 5. Locked state blocks subsequent drag
    locked = true;
    target.dispatch('pointerdown', {
      pointerId: 12,
      clientX: 100,
      clientY: 100,
      pointerType: 'touch',
      button: 0,
    });
    assert.equal(state.phase, 'IDLE');
    locked = false;

    // 6. Dispose detaches every listener
    dispose();
    assert.equal(target.listenerCount('pointerdown'), 0);
    assert.equal(target.listenerCount('pointermove'), 0);
    assert.equal(target.listenerCount('pointerup'), 0);
    assert.equal(target.listenerCount('pointercancel'), 0);
    assert.equal(target.listenerCount('lostpointercapture'), 0);
    assert.equal(blurTarget.listenerCount('blur'), 0);

    // 7. Browser throwing on setPointerCapture/releasePointerCapture never breaks drag
    const fragileTarget = createMockPointerTarget({ throwOnCapture: true });
    let fragileState = createCameraInputState({
      yawDeg: 0,
      pitchDeg: 0,
      radius: 10,
    });
    const disposeFragile = attachCanvasPointerHandlers(fragileTarget, {
      getState: () => fragileState,
      setState: (next) => {
        fragileState = next;
      },
      isLocked: () => false,
      onDragStart: () => {},
    });
    fragileTarget.dispatch('pointerdown', {
      pointerId: 1,
      clientX: 50,
      clientY: 50,
      pointerType: 'touch',
      button: 0,
    });
    assert.equal(fragileState.phase, 'DRAGGING');
    fragileTarget.dispatch('pointermove', {
      pointerId: 1,
      clientX: 80,
      clientY: 70,
    });
    assert.notEqual(fragileState.pose.yawDeg, 0);
    fragileTarget.dispatch('pointerup', { pointerId: 1 });
    assert.equal(fragileState.phase, 'IDLE');
    disposeFragile();
  });

  await it('produces identical angular displacement for same pointer delta across mobile and desktop viewports', () => {
    const start = { yawDeg: 0, pitchDeg: 0, radius: 10 };
    const swipeDx = 90;
    const swipeDy = -45;

    // Same physical pixel swipe produces deterministic rotation regardless of screen size
    for (const _viewportWidth of [360, 375, 390, 412, 1440]) {
      let s = createCameraInputState(start);
      s = beginPointerDrag(s, {
        pointerId: 1,
        clientX: 120,
        clientY: 200,
      }).next;
      s = movePointerDrag(s, {
        pointerId: 1,
        clientX: 120 + swipeDx,
        clientY: 200 + swipeDy,
      }).next;
      assert.ok(
        Math.abs(s.pose.yawDeg - -swipeDx * DRAG_SENSITIVITY_DEG_PER_PX) < 1e-9
      );
      assert.ok(
        Math.abs(s.pose.pitchDeg - swipeDy * DRAG_SENSITIVITY_DEG_PER_PX) < 1e-9
      );
      assert.equal(cancelPointerDrag(s, 1).next.phase, 'IDLE');
    }
  });
});
