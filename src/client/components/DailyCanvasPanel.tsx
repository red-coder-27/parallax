import { useState } from 'react';
import type { DailyCanvasState, DailyCanvasTile } from '../../shared/api.ts';

type Props = {
  readonly canvas: DailyCanvasState;
  readonly isSolved: boolean;
};

export const DailyCanvasPanel = ({ canvas, isSolved }: Props) => {
  const [selectedTile, setSelectedTile] = useState<DailyCanvasTile | null>(null);
  const tileMap = new Map<number, DailyCanvasTile>();
  for (const tile of canvas.tiles) {
    tileMap.set(tile.slot, tile);
  }

  const slots = Array.from({ length: canvas.totalSlots }, (_, i) => i);
  const overflowCount = Math.max(0, canvas.contributorCount - canvas.totalSlots);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
            The Daily Canvas
          </h3>
          <p className="text-xs text-slate-400">
            {canvas.contributorCount === 0
              ? 'No verified facets unlocked yet today. Be the first.'
              : `${canvas.contributorCount} verified solver${canvas.contributorCount === 1 ? '' : 's'} illuminated ${Math.min(canvas.contributorCount, canvas.totalSlots)}/${canvas.totalSlots} facets.`}
          </p>
        </div>
        {overflowCount > 0 ? (
          <span
            className="rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums"
            style={{
              borderColor: `${canvas.accentHex}55`,
              color: canvas.accentHex,
              backgroundColor: `${canvas.accentHex}15`,
            }}
          >
            +{overflowCount} resonance
          </span>
        ) : null}
      </div>

      <div
        className="grid grid-cols-6 gap-1.5 rounded-xl border border-slate-800 bg-[#070a10] p-3"
        role="grid"
        aria-label="Daily Canvas Community Mosaic"
      >
        {slots.map((slot) => {
          const tile = tileMap.get(slot);
          const isMine = canvas.userTileSlot === slot;
          const isSelected = selectedTile?.slot === slot;
          const row = Math.floor(slot / 6);
          const col = slot % 6;
          const isAlt = (row + col) % 2 === 0;

          if (!tile) {
            return (
              <div
                key={slot}
                className="aspect-square rounded-md border border-slate-800/80 bg-slate-900/40 flex items-center justify-center"
                title={`Facet #${slot + 1} — locked`}
              >
                <span className="h-1 w-1 rounded-full bg-slate-700/70" />
              </div>
            );
          }

          const intensity = Math.max(0.45, Math.min(1, tile.totalScore / 1000));
          return (
            <button
              key={slot}
              type="button"
              onClick={() => setSelectedTile(isSelected ? null : tile)}
              className="group relative aspect-square rounded-md border transition-transform hover:scale-105 cursor-pointer flex items-center justify-center overflow-hidden"
              style={{
                borderColor: isMine
                  ? '#f8fafc'
                  : isSelected
                    ? canvas.accentHex
                    : `${canvas.accentHex}66`,
                background: isAlt
                  ? `linear-gradient(135deg, ${canvas.accentHex}${Math.round(intensity * 180)
                      .toString(16)
                      .padStart(2, '0')}, rgba(15, 23, 42, 0.9))`
                  : `linear-gradient(225deg, ${canvas.accentHex}${Math.round(intensity * 155)
                      .toString(16)
                      .padStart(2, '0')}, rgba(30, 41, 59, 0.9))`,
              }}
              aria-label={`Facet ${slot + 1} unlocked by ${tile.username} with ${tile.totalScore} points`}
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 opacity-85"
                aria-hidden="true"
              >
                <polygon
                  points={isAlt ? '12,3 21,19 3,19' : '3,5 21,5 12,21'}
                  fill="none"
                  stroke={isMine ? '#ffffff' : '#e2e8f0'}
                  strokeWidth="1.6"
                />
              </svg>
              {isMine ? (
                <span className="absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-white" />
              ) : null}
            </button>
          );
        })}
      </div>

      {selectedTile ? (
        <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs">
          <span className="text-slate-200">
            Facet #{selectedTile.slot + 1} ·{' '}
            <strong className="font-semibold">u/{selectedTile.username}</strong>
          </span>
          <span className="tabular-nums text-slate-400">
            {selectedTile.totalScore}/1000 · {selectedTile.hintsUsedCount} hint
            {selectedTile.hintsUsedCount === 1 ? '' : 's'}
          </span>
        </div>
      ) : (
        <p className="text-[11px] text-slate-500">
          {isSolved
            ? canvas.userTileSlot !== null
              ? `Your verified tile (#${canvas.userTileSlot + 1}) is marked in white. Tap any lit facet to inspect.`
              : 'Tap any illuminated facet to inspect its contributor.'
            : 'Solve today’s perspective puzzle to claim and illuminate your verified facet.'}
        </p>
      )}
    </div>
  );
};
