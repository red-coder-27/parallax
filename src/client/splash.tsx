import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { DailyInitResponse } from '../shared/api.ts';

type SplashSummary = {
  readonly dayNumber: number;
  readonly difficulty: string;
  readonly accentHex: string;
  readonly contributorCount: number;
  readonly solved: boolean;
  readonly score?: number;
};

export const Splash = () => {
  const [summary, setSummary] = useState<SplashSummary | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch('/api/daily');
        if (!res.ok) return;
        const data = (await res.json()) as DailyInitResponse;
        if (!active) return;
        setSummary({
          dayNumber: data.dayNumber,
          difficulty: data.puzzle.difficulty,
          accentHex: data.puzzle.accentHex,
          contributorCount: data.dailyCanvas.contributorCount,
          solved: Boolean(data.completion),
          ...(data.completion
            ? { score: data.completion.scoreBreakdown.totalScore }
            : {}),
        });
      } catch {
        // Keep splash instantaneous even if summary fetch is unavailable
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const accent = summary?.accentHex ?? '#38BDF8';

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#080b12] px-5 py-6 text-slate-100">
      {/* Ambient radial studio glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          background: `radial-gradient(circle at 50% 42%, ${accent}44, transparent 62%)`,
        }}
      />

      <div className="relative z-10 flex w-full max-w-md flex-col items-center text-center">
        {/* Live daily pill */}
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-slate-800 bg-[#0f1420] px-3 py-1 text-[11px] font-medium tracking-wider text-slate-300 uppercase">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: accent }}
          />
          {summary ? (
            <span className="tabular-nums">
              Day #{summary.dayNumber} · {summary.difficulty} ·{' '}
              {summary.contributorCount} solved
            </span>
          ) : (
            <span>Daily Spatial Perspective Puzzle</span>
          )}
        </div>

        {/* Geometric Impossible Tribar Emblem */}
        <div className="relative mb-4 flex h-28 w-28 items-center justify-center">
          <svg
            viewBox="0 0 120 120"
            className="h-28 w-28 drop-shadow-[0_0_24px_rgba(56,189,248,0.22)]"
            aria-hidden="true"
          >
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke="rgba(148,163,184,0.14)"
              strokeWidth="1"
              strokeDasharray="3 5"
            />
            <polygon
              points="60,16 22,82 32,90 65,32"
              fill="rgba(226,232,240,0.9)"
              stroke={accent}
              strokeWidth="1.2"
            />
            <polygon
              points="22,82 98,82 92,94 28,94"
              fill="rgba(148,163,184,0.85)"
              stroke={accent}
              strokeWidth="1.2"
            />
            <polygon
              points="98,82 60,16 54,28 84,82"
              fill={accent}
              fillOpacity="0.88"
              stroke="#f8fafc"
              strokeWidth="1.1"
            />
          </svg>
        </div>

        <h1 className="text-3xl font-bold tracking-[0.18em] text-white sm:text-4xl">
          PARALLAX
        </h1>
        <p className="mt-1.5 text-sm text-slate-400">
          Reality is a matter of perspective.
        </p>

        <p className="mt-3 max-w-xs text-xs leading-relaxed text-slate-400">
          {summary?.solved && summary.score !== undefined
            ? `Today's object aligned (${summary.score}/1000). View your reveal, leaderboard rank, and today's Daily Canvas.`
            : 'Orbit and tilt floating 3D fragments to discover the hidden object concealed in plain sight.'}
        </p>

        <button
          type="button"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
          className="mt-5 inline-flex items-center justify-center rounded-full px-6 py-2.5 text-sm font-semibold text-slate-950 shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          style={{ backgroundColor: accent }}
        >
          {summary?.solved ? 'View Daily Reveal' : 'Discover Today’s Object'}
        </button>

        <div className="mt-4 text-[11px] text-slate-500">
          {context.username ? `Playing as u/${context.username}` : 'Tap to enter 3D instrument'}
        </div>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
