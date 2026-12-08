import './index.css';

import { showToast } from '@devvit/web/client';
import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type {
  DailyInitResponse,
  HintLevel,
  HintResponse,
  SubmitSuccessResponse,
} from '../shared/api.ts';
import { MAX_PITCH_DEG, MIN_PITCH_DEG } from '../shared/geometry/camera.ts';
import { HINT_PENALTIES } from '../shared/puzzles/scoring.ts';
import { DailyCanvasPanel } from './components/DailyCanvasPanel.tsx';
import { HelpModal } from './components/HelpModal.tsx';
import { LeaderboardPanel } from './components/LeaderboardPanel.tsx';
import { RevealPanel } from './components/RevealPanel.tsx';
import { StatsPanel } from './components/StatsPanel.tsx';
import { STEPPER_STEP_DEG } from './game/cameraInput.ts';
import { useParallaxController } from './game/useParallaxController.ts';

type DrawerTab = 'canvas' | 'ranks' | 'stats' | null;

const formatCountdown = (targetMs: number, nowMs: number): string => {
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hrs = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const secs = String(diffSec % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
};

export const App = () => {
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const [daily, setDaily] = useState<DailyInitResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [drawer, setDrawer] = useState<DrawerTab>(null);
  const [showHelp, setShowHelp] = useState<boolean>(false);
  const [showRevealSheet, setShowRevealSheet] = useState<boolean>(false);
  const [showHintsDrawer, setShowHintsDrawer] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadDailyData = useCallback(async () => {
    try {
      const res = await fetch('/api/daily');
      if (!res.ok) {
        throw new Error(`Server returned ${res.status}`);
      }
      const data = (await res.json()) as DailyInitResponse;
      setDaily(data);
      if (data.completion && data.revealed) {
        setShowRevealSheet(true);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load today’s puzzle.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/daily')
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Server returned ${res.status}`);
        }
        return (await res.json()) as DailyInitResponse;
      })
      .then((data) => {
        if (!active) return;
        setDaily(data);
        if (data.completion && data.revealed) {
          setShowRevealSheet(true);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load today’s puzzle.'
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRetry = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    void loadDailyData();
  }, [loadDailyData]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleSolved = useCallback((res: SubmitSuccessResponse) => {
    setDaily((prev) =>
      prev
        ? {
            ...prev,
            completion: res.completion,
            revealed: res.revealed,
            rank: res.rank,
            totalPlayers: res.totalPlayers,
            stats: res.stats,
            leaderboard: res.leaderboard,
            dailyCanvas: res.dailyCanvas,
          }
        : prev
    );
    setShowHintsDrawer(false);
    setDrawer(null);
    window.setTimeout(() => {
      setShowRevealSheet(true);
    }, 520);
  }, []);

  const handleHintUnlocked = useCallback((res: HintResponse) => {
    setDaily((prev) => (prev ? { ...prev, hints: res.hints } : prev));
  }, []);

  const handleError = useCallback((message: string) => {
    try {
      showToast(message);
    } catch {
      // Fallback if running outside Devvit host
    }
  }, []);

  const controller = useParallaxController({
    canvasEl,
    daily,
    onSolved: handleSolved,
    onHintUnlocked: handleHintUnlocked,
    onError: handleError,
  });

  if (loading) {
    return (
      <div className="flex h-screen flex-col items-center justify-center bg-[#080b12] text-slate-200">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-700 border-t-sky-400" />
        <p className="mt-3 text-xs tracking-wider text-slate-400 uppercase">
          Calibrating Perspective Engine...
        </p>
      </div>
    );
  }

  if (loadError || !daily) {
    return (
      <div className="flex h-screen flex-col items-center justify-center bg-[#080b12] px-6 text-center text-slate-200">
        <h1 className="text-lg font-bold tracking-widest uppercase">
          PARALLAX
        </h1>
        <p className="mt-2 max-w-xs text-xs text-slate-400">
          {loadError ?? 'Failed to initialize today’s challenge.'}
        </p>
        <button
          type="button"
          onClick={handleRetry}
          className="mt-4 rounded-full bg-sky-400 px-5 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  const isSolved = Boolean(daily.completion && daily.revealed);
  const isPlayable = !isSolved || controller.isPracticeMode;
  const activeHints = controller.isPracticeMode
    ? controller.practiceHints
    : daily.hints;
  const accent = daily.puzzle.accentHex;
  const resonancePct = Math.round(controller.hud.alignmentScore * 100);
  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference * (1 - Math.max(0, Math.min(1, controller.hud.alignmentScore)));

  const triggerHint = (level: HintLevel) => {
    void controller.requestHintLevel(level);
  };

  return (
    <div className="relative flex h-screen w-full flex-col overflow-hidden bg-[#080b12] text-slate-100 select-none">
      {/* Top Instrument Header */}
      <header className="z-20 flex shrink-0 items-center justify-between gap-1.5 sm:gap-2 border-b border-slate-800/80 bg-[#0b0f18]/95 px-2.5 py-2 sm:px-4">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: accent }}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="text-xs font-bold tracking-[0.14em] sm:tracking-[0.18em] text-white sm:text-sm">
                PARALLAX
              </span>
              <span className="rounded border border-slate-700/80 bg-slate-900 px-1 sm:px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-slate-300">
                #{daily.dayNumber}
              </span>
              <span className="hidden sm:inline text-[11px] text-slate-400">
                {daily.puzzle.difficulty}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-400 tabular-nums truncate">
              <span className="truncate">
                {isSolved && daily.revealed
                  ? daily.revealed.title
                  : daily.puzzle.category}
              </span>
              <span className="shrink-0">·</span>
              <span className="shrink-0">
                <span className="hidden sm:inline">Next </span>
                {formatCountdown(daily.nextResetAtMs, nowMs)}
                <span className="hidden sm:inline"> UTC</span>
              </span>
            </div>
          </div>
        </div>

        <nav className="flex shrink-0 items-center gap-1 sm:gap-1.5" aria-label="Game Panels">
          <button
            type="button"
            onClick={() => setDrawer(drawer === 'canvas' ? null : 'canvas')}
            className={`rounded-lg border px-1.5 sm:px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              drawer === 'canvas'
                ? 'border-slate-500 bg-slate-800 text-white'
                : 'border-slate-800 bg-[#0f1420] text-slate-300 hover:border-slate-700'
            }`}
          >
            Canvas{' '}
            <span className="tabular-nums text-slate-400">
              {daily.dailyCanvas.contributorCount}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setDrawer(drawer === 'ranks' ? null : 'ranks')}
            className={`rounded-lg border px-1.5 sm:px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              drawer === 'ranks'
                ? 'border-slate-500 bg-slate-800 text-white'
                : 'border-slate-800 bg-[#0f1420] text-slate-300 hover:border-slate-700'
            }`}
          >
            Ranks
          </button>
          <button
            type="button"
            onClick={() => setDrawer(drawer === 'stats' ? null : 'stats')}
            className={`rounded-lg border px-1.5 sm:px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              drawer === 'stats'
                ? 'border-slate-500 bg-slate-800 text-white'
                : 'border-slate-800 bg-[#0f1420] text-slate-300 hover:border-slate-700'
            }`}
          >
            Stats
          </button>
          <button
            type="button"
            onClick={() => setShowHelp(true)}
            className="rounded-lg border border-slate-800 bg-[#0f1420] px-1.5 sm:px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-slate-700 cursor-pointer"
            aria-label="How to play"
          >
            ?
          </button>
        </nav>
      </header>

      {/* Main 3D Viewport */}
      <main className="relative flex-1 overflow-hidden">
        <canvas
          ref={setCanvasEl}
          style={{ touchAction: 'none' }}
          className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
          aria-label="PARALLAX 3D perspective sculpture. Drag to orbit and tilt."
        />

        {/* Top-Left Camera Pose Telemetry */}
        <div className="pointer-events-none absolute top-3 left-3 flex max-w-[calc(100%-136px)] flex-col items-start gap-1.5">
          <div className="pointer-events-auto flex items-center gap-2 sm:gap-2.5 rounded-xl border border-slate-800/90 bg-[#0b0f18]/85 px-2.5 sm:px-3 py-1.5 text-[11px] tabular-nums">
            <div>
              <span className="text-slate-500">Orbit </span>
              <span className="font-semibold text-slate-200">
                {controller.hud.yawDeg}°
              </span>
            </div>
            <span className="text-slate-700">|</span>
            <div>
              <span className="text-slate-500">Tilt </span>
              <span className="font-semibold text-slate-200">
                {controller.hud.pitchDeg}°
              </span>
              {Math.abs(controller.hud.pitchDeg) >= MAX_PITCH_DEG ? (
                <span
                  className="ml-1 text-[10px] text-amber-400"
                  title="Polar tilt limit (±75° prevents gimbal inversion)"
                >
                  Limit
                </span>
              ) : null}
            </div>
            {isPlayable ? (
              <>
                <span className="text-slate-700">|</span>
                <button
                  type="button"
                  onClick={controller.resetCamera}
                  className="text-slate-400 hover:text-white cursor-pointer"
                  title="Reset camera (R)"
                >
                  Reset
                </button>
              </>
            ) : null}
          </div>
          {controller.isPracticeMode ? (
            <span className="rounded-full border border-slate-700 bg-[#0b0f18]/85 px-2.5 py-1 text-[10px] font-medium text-slate-300">
              Practice Replay · Official score preserved
            </span>
          ) : null}
        </div>

        {/* Top-Right Alignment Resonance Ring */}
        <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-2.5 rounded-xl border border-slate-800/90 bg-[#0b0f18]/85 px-3 py-1.5">
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              {controller.isVerifying
                ? 'Locking...'
                : !isPlayable
                  ? 'Aligned'
                  : 'Resonance'}
            </div>
            <div
              className="text-xs font-bold tabular-nums"
              style={{ color: !isPlayable ? '#34D399' : accent }}
            >
              {!isPlayable ? '100%' : `${resonancePct}%`}
            </div>
          </div>
          <svg
            viewBox="0 0 44 44"
            className="h-9 w-9 -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="22"
              cy="22"
              r={ringRadius}
              fill="none"
              stroke="rgba(148,163,184,0.16)"
              strokeWidth="3"
            />
            <circle
              cx="22"
              cy="22"
              r={ringRadius}
              fill="none"
              stroke={!isPlayable ? '#34D399' : accent}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={!isPlayable ? 0 : ringOffset}
            />
          </svg>
        </div>

        {/* Active Directional Hint Banner */}
        {isPlayable &&
        controller.activeCue &&
        (activeHints.directionUsed || activeHints.elevationUsed) ? (
          <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 max-w-[calc(100%-24px)]">
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full border border-slate-700/80 bg-[#0f1420]/95 px-3.5 py-1 text-xs shadow-lg">
              {activeHints.directionUsed ? (
                <span className="text-slate-200 whitespace-nowrap">
                  Orbit:{' '}
                  <strong style={{ color: accent }}>
                    {controller.activeCue.horizontal === 'aligned'
                      ? 'On Target'
                      : controller.activeCue.horizontal === 'right'
                        ? 'Orbit + (→)'
                        : 'Orbit - (←)'}
                  </strong>
                </span>
              ) : null}
              {activeHints.elevationUsed ? (
                <span className="text-slate-200 whitespace-nowrap">
                  Tilt:{' '}
                  <strong style={{ color: accent }}>
                    {controller.activeCue.vertical === 'aligned'
                      ? 'On Target'
                      : controller.activeCue.vertical === 'up'
                        ? 'Tilt + (↑)'
                        : 'Tilt - (↓)'}
                  </strong>
                </span>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Concise First-Visit Onboarding Pill */}
        {isPlayable && !controller.hasInteracted ? (
          <div className="pointer-events-none absolute bottom-22 left-1/2 w-[90%] max-w-sm -translate-x-1/2 text-center">
            <div className="rounded-full border border-slate-700/70 bg-[#0f1420]/92 px-4 py-2 text-xs text-slate-200 shadow-lg">
              Drag to <strong style={{ color: accent }}>orbit &amp; tilt</strong>{' '}
              until the shards align into one object
            </div>
          </div>
        ) : null}

        {/* Bottom Controls Bar (Pre-Solve or Practice Replay) */}
        {isPlayable ? (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
            {/* Accessible Precision Stepper */}
            <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-slate-800/90 bg-[#0b0f18]/90 p-1">
              <button
                type="button"
                onClick={() => controller.nudgeCamera(-STEPPER_STEP_DEG, 0)}
                className="h-9 w-9 sm:h-8 sm:w-8 rounded-lg text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
                aria-label="Orbit Left (-)"
                title="Orbit -2.5° (Left Arrow)"
              >
                ←
              </button>
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  disabled={controller.hud.pitchDeg >= MAX_PITCH_DEG}
                  onClick={() => controller.nudgeCamera(0, STEPPER_STEP_DEG)}
                  className="h-7 w-9 sm:h-6 sm:w-8 rounded-md text-[11px] font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Tilt Up (+)"
                  title={
                    controller.hud.pitchDeg >= MAX_PITCH_DEG
                      ? `Maximum tilt (${MAX_PITCH_DEG}°)`
                      : 'Tilt +2.5° (Up Arrow)'
                  }
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={controller.hud.pitchDeg <= MIN_PITCH_DEG}
                  onClick={() => controller.nudgeCamera(0, -STEPPER_STEP_DEG)}
                  className="h-7 w-9 sm:h-6 sm:w-8 rounded-md text-[11px] font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Tilt Down (-)"
                  title={
                    controller.hud.pitchDeg <= MIN_PITCH_DEG
                      ? `Minimum tilt (${MIN_PITCH_DEG}°)`
                      : 'Tilt -2.5° (Down Arrow)'
                  }
                >
                  ↓
                </button>
              </div>
              <button
                type="button"
                onClick={() => controller.nudgeCamera(STEPPER_STEP_DEG, 0)}
                className="h-9 w-9 sm:h-8 sm:w-8 rounded-lg text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
                aria-label="Orbit Right (+)"
                title="Orbit +2.5° (Right Arrow)"
              >
                →
              </button>
            </div>

            {/* Ghost View + Progressive Hints */}
            <div className="pointer-events-auto flex flex-col items-end gap-2">
              {showHintsDrawer ? (
                <div className="absolute right-3 bottom-22 sm:static z-30 w-[min(17rem,calc(100vw-24px))] rounded-xl border border-slate-700/80 bg-[#0f1420]/95 p-3 shadow-2xl space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <span>Progressive Hints</span>
                    <button
                      type="button"
                      onClick={() => setShowHintsDrawer(false)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      Done
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => triggerHint(1)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-[#080b12] px-2.5 py-2 text-left text-xs hover:border-slate-700 cursor-pointer"
                  >
                    <span className="text-slate-200">
                      1. Orbit Direction{' '}
                      {activeHints.directionUsed ? '(Active)' : ''}
                    </span>
                    <span className="tabular-nums text-[11px] text-amber-400">
                      {activeHints.directionUsed
                        ? 'Refresh'
                        : `-${HINT_PENALTIES.direction}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => triggerHint(2)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-[#080b12] px-2.5 py-2 text-left text-xs hover:border-slate-700 cursor-pointer"
                  >
                    <span className="text-slate-200">
                      2. Tilt Elevation{' '}
                      {activeHints.elevationUsed ? '(Active)' : ''}
                    </span>
                    <span className="tabular-nums text-[11px] text-amber-400">
                      {activeHints.elevationUsed
                        ? 'Refresh'
                        : `-${HINT_PENALTIES.elevation}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={activeHints.ghostBoostUsed}
                    onClick={() => triggerHint(3)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-[#080b12] px-2.5 py-2 text-left text-xs hover:border-slate-700 disabled:opacity-60 cursor-pointer"
                  >
                    <span className="text-slate-200">
                      3. Ghost Preview{' '}
                      {activeHints.ghostBoostUsed ? '(Active)' : ''}
                    </span>
                    <span className="tabular-nums text-[11px] text-amber-400">
                      {activeHints.ghostBoostUsed
                        ? 'Unlocked'
                        : `-${HINT_PENALTIES.ghostBoost}`}
                    </span>
                  </button>
                </div>
              ) : null}

              <div className="flex items-center gap-1.5 rounded-xl border border-slate-800/90 bg-[#0b0f18]/90 p-1.5">
                <button
                  type="button"
                  onClick={controller.toggleGhostView}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    controller.showGhostView
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                  title="Toggle Ghost View silhouette (G)"
                >
                  Ghost {controller.showGhostView ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowHintsDrawer((v) => !v)}
                  className="rounded-lg border border-slate-700/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  Hints
                  {activeHints.directionUsed ||
                  activeHints.elevationUsed ||
                  activeHints.ghostBoostUsed
                    ? ` (${
                        Number(activeHints.directionUsed) +
                        Number(activeHints.elevationUsed) +
                        Number(activeHints.ghostBoostUsed)
                      }/3)`
                    : ''}
                </button>
              </div>
            </div>
          </div>
        ) : !showRevealSheet ? (
          /* Floating button to reopen Reveal Sheet while inspecting solved object */
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2">
            <button
              type="button"
              onClick={() => setShowRevealSheet(true)}
              className="rounded-full px-5 py-2 text-xs font-semibold text-slate-950 shadow-xl cursor-pointer"
              style={{ backgroundColor: accent }}
            >
              Show Discovery Summary
            </button>
          </div>
        ) : null}

        {/* Post-Solve Reveal Overlay */}
        {isSolved && showRevealSheet && daily.completion && daily.revealed ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-3 sm:p-4">
            <RevealPanel
              dayNumber={daily.dayNumber}
              dateKey={daily.dateKey}
              accentHex={accent}
              authenticated={daily.authenticated}
              completion={daily.completion}
              revealed={daily.revealed}
              rank={daily.rank}
              totalPlayers={daily.totalPlayers}
              stats={daily.stats}
              leaderboard={daily.leaderboard}
              dailyCanvas={daily.dailyCanvas}
              onInspectObject={() => setShowRevealSheet(false)}
              onReplayPuzzle={() => {
                setShowRevealSheet(false);
                controller.startPracticeReplay();
              }}
            />
          </div>
        ) : null}

        {/* Top-Bar Community/Stats Drawer */}
        {drawer ? (
          <div
            className="absolute inset-0 z-40 flex items-start justify-end bg-black/60 p-3 sm:p-4"
            onClick={() => setDrawer(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0f1420] p-4 shadow-2xl max-h-[85vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setDrawer(null)}
                  className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Close
                </button>
              </div>
              {drawer === 'canvas' ? (
                <DailyCanvasPanel
                  canvas={daily.dailyCanvas}
                  isSolved={isSolved}
                />
              ) : drawer === 'ranks' ? (
                <LeaderboardPanel
                  entries={daily.leaderboard}
                  totalPlayers={daily.totalPlayers}
                  userRank={daily.rank}
                  accentHex={accent}
                />
              ) : (
                <StatsPanel
                  stats={daily.stats}
                  authenticated={daily.authenticated}
                  username={daily.username}
                />
              )}
            </div>
          </div>
        ) : null}
      </main>

      {showHelp ? <HelpModal onClose={() => setShowHelp(false)} /> : null}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
