import type { PlayerStats } from '../../shared/api.ts';

type Props = {
  readonly stats: PlayerStats;
  readonly authenticated: boolean;
  readonly username: string;
};

export const StatsPanel = ({ stats, authenticated, username }: Props) => {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
          {authenticated ? `u/${username}` : 'Guest Session'}
        </h3>
        {!authenticated ? (
          <span className="text-[11px] text-amber-400">
            Sign in to Reddit to save streaks
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-4 gap-2">
        <div className="rounded-lg border border-slate-800 bg-[#070a10] p-2.5 text-center">
          <div className="text-lg font-bold tabular-nums text-slate-100">
            {stats.currentStreak}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">
            Streak
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#070a10] p-2.5 text-center">
          <div className="text-lg font-bold tabular-nums text-slate-100">
            {stats.bestStreak}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">
            Best
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#070a10] p-2.5 text-center">
          <div className="text-lg font-bold tabular-nums text-slate-100">
            {stats.totalSolved}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">
            Solved
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#070a10] p-2.5 text-center">
          <div className="text-lg font-bold tabular-nums text-slate-100">
            {stats.bestScore}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">
            Top Score
          </div>
        </div>
      </div>

      {stats.recentHistory.length > 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#070a10] p-3">
          <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Recent Discoveries
          </div>
          <ul className="space-y-1.5">
            {stats.recentHistory.map((item) => (
              <li
                key={item.dateKey}
                className="flex items-center justify-between text-xs"
              >
                <span className="text-slate-300">
                  <span className="tabular-nums text-slate-500">
                    {item.dateKey}
                  </span>{' '}
                  · {item.puzzleTitle}
                </span>
                <span className="tabular-nums font-medium text-slate-100">
                  {item.totalScore}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-xs text-slate-400">
          Complete daily puzzles on consecutive UTC days to build your streak.
        </p>
      )}
    </div>
  );
};
