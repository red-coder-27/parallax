import { showShareSheet, showToast } from '@devvit/web/client';
import { useState } from 'react';
import type {
  CompletionRecord,
  DailyCanvasState,
  LeaderboardEntry,
  PlayerStats,
  RevealedPuzzleInfo,
} from '../../shared/api.ts';
import { DailyCanvasPanel } from './DailyCanvasPanel.tsx';
import { LeaderboardPanel } from './LeaderboardPanel.tsx';

type Props = {
  readonly dayNumber: number;
  readonly dateKey: string;
  readonly accentHex: string;
  readonly authenticated: boolean;
  readonly completion: CompletionRecord;
  readonly revealed: RevealedPuzzleInfo;
  readonly rank: number | null;
  readonly totalPlayers: number;
  readonly stats: PlayerStats;
  readonly leaderboard: readonly LeaderboardEntry[];
  readonly dailyCanvas: DailyCanvasState;
  readonly onInspectObject: () => void;
  readonly onReplayPuzzle: () => void;
};

type RevealTab = 'summary' | 'canvas' | 'ranks';

export const RevealPanel = ({
  dayNumber,
  dateKey,
  accentHex,
  authenticated,
  completion,
  revealed,
  rank,
  totalPlayers,
  stats,
  leaderboard,
  dailyCanvas,
  onInspectObject,
  onReplayPuzzle,
}: Props) => {
  const [tab, setTab] = useState<RevealTab>('summary');
  const [note, setNote] = useState<string>('');
  const [postingComment, setPostingComment] = useState<boolean>(false);
  const [commentPosted, setCommentPosted] = useState<boolean>(false);

  const { scoreBreakdown } = completion;
  const shareText = `PARALLAX #${dayNumber} (${dateKey}) — ${scoreBreakdown.totalScore}/1000 · ${completion.elapsedSeconds}s · ${scoreBreakdown.hintsUsedCount} hints`;

  const handleCopyOrShare = async () => {
    let shared = false;
    try {
      await showShareSheet({
        title: `PARALLAX #${dayNumber}`,
        text: shareText,
        data: shareText,
      });
      shared = true;
    } catch {
      // Fallback to clipboard inside non-Devvit preview
    }

    if (!shared) {
      try {
        await navigator.clipboard.writeText(shareText);
        showToast('Result copied to clipboard.');
      } catch {
        showToast(shareText);
      }
    }
  };

  const handlePostComment = async () => {
    if (!authenticated || postingComment || commentPosted) {
      return;
    }
    setPostingComment(true);
    try {
      const res = await fetch('/api/share-comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateKey,
          note: note.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as {
          message?: string;
        } | null;
        showToast(err?.message ?? 'Could not post comment.');
        return;
      }
      setCommentPosted(true);
      showToast('Posted your solve to the Reddit thread!');
    } catch {
      showToast('Network error while posting comment.');
    } finally {
      setPostingComment(false);
    }
  };

  return (
    <div className="w-full max-w-lg max-h-[calc(100%-8px)] overflow-y-auto rounded-2xl border border-slate-700/80 bg-[#0f1420]/95 p-3.5 sm:p-5 shadow-2xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: accentHex }}
            />
            <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
              Perspective Discovered · Day #{dayNumber}
            </span>
          </div>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-50">
            {revealed.title}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">{revealed.description}</p>
        </div>

        <div className="flex shrink-0 gap-1.5">
          <button
            type="button"
            onClick={onReplayPuzzle}
            className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
            title="Reset and play again in practice mode (official score preserved)"
          >
            Replay
          </button>
          <button
            type="button"
            onClick={onInspectObject}
            className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            Inspect
          </button>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div
        className="mt-4 grid grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-[#080b12] p-1"
        role="tablist"
      >
        {(
          [
            ['summary', 'Result'],
            ['canvas', `Canvas (${dailyCanvas.contributorCount})`],
            ['ranks', `Ranks (${totalPlayers})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-lg py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === key
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {tab === 'summary' ? (
          <div className="space-y-3">
            {/* Score & Stats Row */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-slate-800 bg-[#080b12] p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Final Score
                </div>
                <div
                  className="mt-0.5 text-2xl font-bold tabular-nums"
                  style={{ color: accentHex }}
                >
                  {scoreBreakdown.totalScore}
                  <span className="text-xs font-normal text-slate-500">
                    /1000
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#080b12] p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Rank · Time
                </div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-slate-100">
                  {rank !== null ? `#${rank}` : 'Guest'}{' '}
                  <span className="text-xs font-normal text-slate-400">
                    · {completion.elapsedSeconds}s
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#080b12] p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Streak · Hints
                </div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-slate-100">
                  {stats.currentStreak}d{' '}
                  <span className="text-xs font-normal text-slate-400">
                    · {scoreBreakdown.hintsUsedCount}h
                  </span>
                </div>
              </div>
            </div>

            {/* Transparent breakdown */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#080b12] px-3 py-2 text-[11px] tabular-nums text-slate-400">
              <span>Base {scoreBreakdown.basePoints}</span>
              <span>+ Accuracy {scoreBreakdown.accuracyBonus}</span>
              <span>+ Efficiency {scoreBreakdown.efficiencyBonus}</span>
              <span
                className={
                  scoreBreakdown.hintPenalty > 0
                    ? 'text-amber-400'
                    : 'text-emerald-400'
                }
              >
                - Hints {scoreBreakdown.hintPenalty}
              </span>
            </div>

            {/* Community prompt & Reddit thread comment */}
            <div className="rounded-xl border border-slate-800 bg-[#080b12] p-3 space-y-2">
              <div className="text-[11px] font-medium text-slate-300">
                Thread Prompt: {revealed.discussionPrompt}
              </div>
              {authenticated ? (
                <>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={240}
                    placeholder="Optional note for the thread (no spoilers)..."
                    disabled={commentPosted}
                    className="w-full rounded-lg border border-slate-800 bg-[#0f1420] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handlePostComment()}
                      disabled={postingComment || commentPosted}
                      className="flex-1 rounded-lg py-2 text-xs font-semibold text-slate-950 transition-opacity disabled:opacity-50 cursor-pointer"
                      style={{ backgroundColor: accentHex }}
                    >
                      {commentPosted
                        ? 'Posted to Thread'
                        : postingComment
                          ? 'Posting...'
                          : 'Post Result to Comments'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyOrShare()}
                      className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      Share
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleCopyOrShare()}
                  className="w-full rounded-lg border border-slate-700 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  Copy Result Summary
                </button>
              )}
            </div>
          </div>
        ) : tab === 'canvas' ? (
          <DailyCanvasPanel canvas={dailyCanvas} isSolved={true} />
        ) : (
          <LeaderboardPanel
            entries={leaderboard}
            totalPlayers={totalPlayers}
            userRank={rank}
            accentHex={accentHex}
          />
        )}
      </div>
    </div>
  );
};
