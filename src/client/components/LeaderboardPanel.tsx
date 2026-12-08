import type { LeaderboardEntry } from '../../shared/api.ts';

type Props = {
  readonly entries: readonly LeaderboardEntry[];
  readonly totalPlayers: number;
  readonly userRank: number | null;
  readonly accentHex: string;
};

export const LeaderboardPanel = ({
  entries,
  totalPlayers,
  userRank,
  accentHex,
}: Props) => {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
          Daily Leaderboard
        </h3>
        <span className="text-xs tabular-nums text-slate-400">
          {totalPlayers} solver{totalPlayers === 1 ? '' : 's'}
          {userRank !== null ? ` · Your rank #${userRank}` : ''}
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#070a10] p-5 text-center text-xs text-slate-400">
          No verified completions recorded yet today. Lock the object to claim #1.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#070a10]">
          <div className="grid grid-cols-[44px_1fr_72px_56px] border-b border-slate-800/80 px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">
            <span>Rank</span>
            <span>Player</span>
            <span className="text-right">Score</span>
            <span className="text-right">Time</span>
          </div>
          <ul className="divide-y divide-slate-800/60 max-h-64 overflow-y-auto">
            {entries.map((row) => (
              <li
                key={`${row.rank}-${row.username}`}
                className="grid grid-cols-[44px_1fr_72px_56px] items-center px-3 py-2 text-xs"
                style={
                  row.isCurrentUser
                    ? { backgroundColor: `${accentHex}18` }
                    : undefined
                }
              >
                <span className="tabular-nums font-semibold text-slate-300">
                  #{row.rank}
                </span>
                <span className="truncate text-slate-100">
                  u/{row.username}
                  {row.isCurrentUser ? (
                    <span
                      className="ml-1.5 text-[10px] font-semibold uppercase"
                      style={{ color: accentHex }}
                    >
                      you
                    </span>
                  ) : null}
                </span>
                <span className="text-right tabular-nums font-semibold text-slate-100">
                  {row.totalScore}
                </span>
                <span className="text-right tabular-nums text-slate-400">
                  {row.elapsedSeconds}s
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
