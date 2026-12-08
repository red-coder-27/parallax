import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DailyInitResponse,
  HintLevel,
  HintResponse,
  SubmitRejectedResponse,
  SubmitSuccessResponse,
} from '../../shared/api.ts';
import type { DirectionalCue } from '../../shared/geometry/alignment.ts';
import { evaluateAlignment } from '../../shared/geometry/alignment.ts';
import {
  createCameraBasis,
  interpolatePose,
  sanitizePose,
} from '../../shared/geometry/camera.ts';
import type { CameraPose, ViewportSize } from '../../shared/geometry/types.ts';
import type { HintState } from '../../shared/puzzles/types.ts';
import { renderParallaxScene } from '../rendering/renderer.ts';
import {
  applyCameraStep,
  attachCanvasPointerHandlers,
  type CameraInputState,
  cancelPointerDrag,
  createCameraInputState,
  KEYBOARD_FINE_STEP_DEG,
  KEYBOARD_STEP_DEG,
  stepCameraInertia,
} from './cameraInput.ts';

export type HudSnapshot = {
  readonly yawDeg: number;
  readonly pitchDeg: number;
  readonly alignmentScore: number;
  readonly isAligned: boolean;
  readonly elapsedSeconds: number;
  readonly adjustmentCount: number;
};

export type ParallaxControllerState = {
  readonly hud: HudSnapshot;
  readonly showGhostView: boolean;
  readonly toggleGhostView: () => void;
  readonly hasInteracted: boolean;
  readonly isVerifying: boolean;
  readonly isRevealing: boolean;
  readonly isPracticeMode: boolean;
  readonly practiceHints: HintState;
  readonly activeCue: DirectionalCue | null;
  readonly nudgeCamera: (deltaYawDeg: number, deltaPitchDeg: number) => void;
  readonly resetCamera: () => void;
  readonly requestHintLevel: (level: HintLevel) => Promise<void>;
  readonly startPracticeReplay: () => void;
};

const EMPTY_PRACTICE_HINTS: HintState = {
  directionUsed: false,
  elevationUsed: false,
  ghostBoostUsed: false,
};

const ALIGN_SETTLE_MS = 180;
const REVEAL_DURATION_MS = 650;

export const useParallaxController = (params: {
  readonly canvasEl: HTMLCanvasElement | null;
  readonly daily: DailyInitResponse | null;
  readonly onSolved: (res: SubmitSuccessResponse) => void;
  readonly onHintUnlocked: (res: HintResponse) => void;
  readonly onError: (message: string) => void;
}): ParallaxControllerState => {
  const { canvasEl, daily, onSolved, onHintUnlocked, onError } = params;

  const inputStateRef = useRef<CameraInputState>(
    createCameraInputState({ yawDeg: 0, pitchDeg: 0, radius: 10 })
  );
  const startTimeRef = useRef<number>(0);
  const adjustmentCountRef = useRef<number>(0);
  const alignedSinceRef = useRef<number | null>(null);
  const verifyingRef = useRef<boolean>(false);
  const solvedRef = useRef<boolean>(false);
  const practiceModeRef = useRef<boolean>(false);
  const initializedKeyRef = useRef<string | null>(null);
  const revealAnimRef = useRef<{
    active: boolean;
    startMs: number;
    fromPose: CameraPose;
    toPose: CameraPose;
    progress: number;
  }>({
    active: false,
    startMs: 0,
    fromPose: { yawDeg: 0, pitchDeg: 0, radius: 10 },
    toPose: { yawDeg: 0, pitchDeg: 0, radius: 10 },
    progress: 0,
  });

  const [showGhostView, setShowGhostView] = useState<boolean>(true);
  const [hasInteracted, setHasInteracted] = useState<boolean>(false);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [isRevealing, setIsRevealing] = useState<boolean>(false);
  const [isPracticeMode, setIsPracticeMode] = useState<boolean>(false);
  const [practiceHints, setPracticeHints] = useState<HintState>(
    EMPTY_PRACTICE_HINTS
  );
  const [activeCue, setActiveCue] = useState<DirectionalCue | null>(null);
  const [hud, setHud] = useState<HudSnapshot>({
    yawDeg: 0,
    pitchDeg: 0,
    alignmentScore: 0,
    isAligned: false,
    elapsedSeconds: 0,
    adjustmentCount: 0,
  });

  const reducedMotionRef = useRef<boolean>(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;
    const listener = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  // Initialize camera & state once per daily puzzle (never reset on hint/completion updates)
  useEffect(() => {
    if (!daily) {
      return;
    }
    const initKey = `${daily.dateKey}:${daily.puzzle.id}`;
    if (initializedKeyRef.current === initKey) {
      return;
    }
    initializedKeyRef.current = initKey;

    const alreadySolved = Boolean(daily.completion && daily.revealed);
    solvedRef.current = alreadySolved;
    verifyingRef.current = false;
    alignedSinceRef.current = null;

    if (alreadySolved && daily.revealed) {
      inputStateRef.current = createCameraInputState(
        daily.revealed.solutionPose
      );
      revealAnimRef.current = {
        active: false,
        startMs: 0,
        fromPose: daily.revealed.solutionPose,
        toPose: daily.revealed.solutionPose,
        progress: 1,
      };
    } else {
      inputStateRef.current = createCameraInputState(daily.puzzle.startPose);
      revealAnimRef.current = {
        active: false,
        startMs: 0,
        fromPose: daily.puzzle.startPose,
        toPose: daily.puzzle.startPose,
        progress: 0,
      };
      startTimeRef.current = Date.now();
      adjustmentCountRef.current = 0;
    }
  }, [daily]);

  const submitAlignment = useCallback(async () => {
    if (!daily || verifyingRef.current || solvedRef.current) {
      return;
    }
    verifyingRef.current = true;
    setIsVerifying(true);
    inputStateRef.current = cancelPointerDrag(inputStateRef.current).next;
    const pose = inputStateRef.current.pose;
    const elapsedSeconds = Math.max(
      1,
      Math.round((Date.now() - startTimeRef.current) / 1000)
    );

    try {
      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateKey: daily.dateKey,
          yawDeg: pose.yawDeg,
          pitchDeg: pose.pitchDeg,
          adjustmentCount: Math.max(1, adjustmentCountRef.current),
          elapsedSeconds,
        }),
      });

      if (res.status === 422) {
        const rejected = (await res.json()) as SubmitRejectedResponse;
        alignedSinceRef.current = null;
        if (rejected.alignmentScore < 0.9) {
          onError('Almost there — refine the angle slightly to lock alignment.');
        }
        return;
      }

      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as {
          message?: string;
        } | null;
        onError(err?.message ?? 'Could not verify alignment.');
        return;
      }

      const data = (await res.json()) as SubmitSuccessResponse;
      solvedRef.current = true;
      practiceModeRef.current = false;
      setIsPracticeMode(false);
      inputStateRef.current = createCameraInputState(pose);
      setIsRevealing(true);
      revealAnimRef.current = {
        active: true,
        startMs: performance.now(),
        fromPose: { ...pose },
        toPose: sanitizePose(data.revealed.solutionPose),
        progress: reducedMotionRef.current ? 1 : 0,
      };
      onSolved(data);
    } catch {
      onError('Network error while verifying completion.');
    } finally {
      verifyingRef.current = false;
      setIsVerifying(false);
    }
  }, [daily, onError, onSolved]);

  const markInteraction = useCallback(() => {
    setHasInteracted(true);
    adjustmentCountRef.current += 1;
  }, []);

  const nudgeCamera = useCallback(
    (deltaYawDeg: number, deltaPitchDeg: number) => {
      if (solvedRef.current || verifyingRef.current) {
        return;
      }
      markInteraction();
      const cleared = cancelPointerDrag(inputStateRef.current).next;
      inputStateRef.current = applyCameraStep(
        cleared,
        deltaYawDeg,
        deltaPitchDeg
      );
    },
    [markInteraction]
  );

  const resetCamera = useCallback(() => {
    if (!daily || solvedRef.current || verifyingRef.current) {
      return;
    }
    markInteraction();
    alignedSinceRef.current = null;
    inputStateRef.current = createCameraInputState(daily.puzzle.startPose);
  }, [daily, markInteraction]);

  const toggleGhostView = useCallback(() => {
    setShowGhostView((prev) => !prev);
  }, []);

  const startPracticeReplay = useCallback(() => {
    if (!daily) {
      return;
    }
    solvedRef.current = false;
    verifyingRef.current = false;
    practiceModeRef.current = true;
    alignedSinceRef.current = null;
    startTimeRef.current = Date.now();
    adjustmentCountRef.current = 0;
    inputStateRef.current = createCameraInputState(daily.puzzle.startPose);
    revealAnimRef.current = {
      active: false,
      startMs: 0,
      fromPose: daily.puzzle.startPose,
      toPose: daily.puzzle.startPose,
      progress: 0,
    };
    setActiveCue(null);
    setPracticeHints(EMPTY_PRACTICE_HINTS);
    setHasInteracted(false);
    setIsRevealing(false);
    setIsPracticeMode(true);
  }, [daily]);

  const requestHintLevel = useCallback(
    async (level: HintLevel) => {
      if (!daily || solvedRef.current) {
        return;
      }
      try {
        const pose = inputStateRef.current.pose;
        const res = await fetch('/api/hint', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dateKey: daily.dateKey,
            hintLevel: level,
            yawDeg: pose.yawDeg,
            pitchDeg: pose.pitchDeg,
          }),
        });
        if (!res.ok) {
          onError('Failed to unlock hint.');
          return;
        }
        const data = (await res.json()) as HintResponse;
        setActiveCue(data.cue);
        if (practiceModeRef.current) {
          setPracticeHints((prev) => ({
            directionUsed: prev.directionUsed || level === 1,
            elevationUsed: prev.elevationUsed || level === 2,
            ghostBoostUsed: prev.ghostBoostUsed || level === 3,
          }));
          if (level === 3) {
            setShowGhostView(true);
          }
        } else if (data.ghostBoostAuthorized) {
          setShowGhostView(true);
        }
        onHintUnlocked(data);
      } catch {
        onError('Network error while requesting hint.');
      }
    },
    [daily, onError, onHintUnlocked]
  );

  // Attach unified Pointer Events whenever the actual <canvas> DOM element mounts
  useEffect(() => {
    if (!canvasEl) {
      return;
    }

    return attachCanvasPointerHandlers(
      canvasEl,
      {
        getState: () => inputStateRef.current,
        setState: (next) => {
          inputStateRef.current = next;
        },
        isLocked: () => solvedRef.current || verifyingRef.current,
        onDragStart: markInteraction,
      },
      window
    );
  }, [canvasEl, markInteraction]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const step = e.shiftKey ? KEYBOARD_FINE_STEP_DEG : KEYBOARD_STEP_DEG;
      switch (e.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          e.preventDefault();
          nudgeCamera(-step, 0);
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          e.preventDefault();
          nudgeCamera(step, 0);
          break;
        case 'ArrowUp':
        case 'w':
        case 'W':
          e.preventDefault();
          nudgeCamera(0, step);
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          e.preventDefault();
          nudgeCamera(0, -step);
          break;
        case 'r':
        case 'R':
          e.preventDefault();
          resetCamera();
          break;
        case 'g':
        case 'G':
          e.preventDefault();
          toggleGhostView();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nudgeCamera, resetCamera, toggleGhostView]);

  // Main requestAnimationFrame render + alignment loop bound to mounted canvasEl
  useEffect(() => {
    if (!daily || !canvasEl) {
      return;
    }
    let rafId = 0;
    let lastHudSync = 0;

    const tick = (nowMs: number) => {
      if (!solvedRef.current) {
        inputStateRef.current = stepCameraInertia(inputStateRef.current);
      }

      if (revealAnimRef.current.active) {
        const rawT = reducedMotionRef.current
          ? 1
          : Math.min(
              1,
              (nowMs - revealAnimRef.current.startMs) / REVEAL_DURATION_MS
            );
        const eased = 1 - Math.pow(1 - rawT, 3);
        const nextPose = interpolatePose(
          revealAnimRef.current.fromPose,
          revealAnimRef.current.toPose,
          eased
        );
        inputStateRef.current = {
          ...inputStateRef.current,
          pose: nextPose,
        };
        revealAnimRef.current.progress = eased;
        if (rawT >= 1) {
          revealAnimRef.current.active = false;
          setIsRevealing(false);
        }
      }

      // Resize canvas sharply for devicePixelRatio
      const rect = canvasEl.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = Math.max(1, Math.round(rect.width));
      const cssH = Math.max(1, Math.round(rect.height));
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);
      if (canvasEl.width !== targetW || canvasEl.height !== targetH) {
        canvasEl.width = targetW;
        canvasEl.height = targetH;
      }

      const ctx = canvasEl.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const viewport: ViewportSize = { width: cssW, height: cssH };
        const currentPose = inputStateRef.current.pose;
        const basis = createCameraBasis(currentPose);
        const alignment = evaluateAlignment(
          daily.fragments,
          basis,
          daily.revealed?.solutionPose ?? {
            yawDeg: 0,
            pitchDeg: 0,
            radius: daily.puzzle.startPose.radius,
          },
          daily.puzzle.tolerance,
          daily.puzzle.projection
        );

        renderParallaxScene({
          ctx,
          viewport,
          fragments: daily.fragments,
          cameraBasis: basis,
          alignment,
          accentHex: daily.puzzle.accentHex,
          projection: daily.puzzle.projection,
          showGhostView,
          ghostBoostAuthorized: daily.hints.ghostBoostUsed,
          revealProgress: revealAnimRef.current.progress,
          timeMs: nowMs,
          reducedMotion: reducedMotionRef.current,
        });

        // Check alignment settle & submit to server
        if (
          alignment.isAligned &&
          !solvedRef.current &&
          !verifyingRef.current
        ) {
          if (alignedSinceRef.current === null) {
            alignedSinceRef.current = nowMs;
          }
          const heldMs = nowMs - alignedSinceRef.current;
          if (
            inputStateRef.current.phase !== 'DRAGGING' ||
            heldMs >= ALIGN_SETTLE_MS
          ) {
            void submitAlignment();
          }
        } else if (!alignment.isAligned) {
          alignedSinceRef.current = null;
        }

        // Throttled HUD sync (~15fps)
        if (nowMs - lastHudSync >= 66) {
          lastHudSync = nowMs;
          setHud({
            yawDeg: Math.round(currentPose.yawDeg),
            pitchDeg: Math.round(currentPose.pitchDeg),
            alignmentScore: alignment.alignmentScore,
            isAligned: alignment.isAligned,
            elapsedSeconds: solvedRef.current
              ? (daily.completion?.elapsedSeconds ??
                Math.max(
                  1,
                  Math.round((Date.now() - startTimeRef.current) / 1000)
                ))
              : Math.max(
                  0,
                  Math.round((Date.now() - startTimeRef.current) / 1000)
                ),
            adjustmentCount: adjustmentCountRef.current,
          });
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [canvasEl, daily, showGhostView, submitAlignment]);

  return {
    hud,
    showGhostView,
    toggleGhostView,
    hasInteracted,
    isVerifying,
    isRevealing,
    isPracticeMode,
    practiceHints,
    activeCue,
    nudgeCamera,
    resetCamera,
    requestHintLevel,
    startPracticeReplay,
  };
};
