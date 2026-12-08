import { PUZZLE_CATALOG } from './catalog.ts';
import type { PuzzleDefinition } from './types.ts';

/**
 * Epoch UTC date for PARALLAX Puzzle #1 (2026-12-01 UTC).
 * All daily rotations are computed strictly in UTC.
 */
export const DAILY_EPOCH_UTC = '2026-12-01';

const MS_PER_DAY = 86_400_000;

/**
 * Format a Date as a canonical UTC YYYY-MM-DD key.
 */
export const formatUtcDateKey = (date: Date = new Date()): string => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Parse a YYYY-MM-DD string into UTC midnight timestamp (ms), or null if invalid.
 */
export const parseUtcDateKey = (dateKey: string): number | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
};

/**
 * Compute deterministic day index (0-based from DAILY_EPOCH_UTC) for a UTC date key.
 */
export const getDayNumberForDateKey = (dateKey: string): number => {
  const epochMs = parseUtcDateKey(DAILY_EPOCH_UTC) ?? 0;
  const targetMs = parseUtcDateKey(dateKey) ?? epochMs;
  const diffDays = Math.floor((targetMs - epochMs) / MS_PER_DAY);
  return Math.max(0, diffDays);
};

/**
 * Deterministically select the official daily puzzle for a UTC date key.
 */
export const getDailyPuzzleForDateKey = (
  dateKey: string
): { readonly dayNumber: number; readonly puzzle: PuzzleDefinition } => {
  const dayNumber = getDayNumberForDateKey(dateKey);
  const index =
    ((dayNumber % PUZZLE_CATALOG.length) + PUZZLE_CATALOG.length) %
    PUZZLE_CATALOG.length;
  const puzzle = PUZZLE_CATALOG[index] ?? PUZZLE_CATALOG[0]!;
  return {
    dayNumber: dayNumber + 1,
    puzzle,
  };
};

/**
 * Look up a puzzle definition by stable ID.
 */
export const getPuzzleById = (id: string): PuzzleDefinition | undefined =>
  PUZZLE_CATALOG.find((p) => p.id === id);

/**
 * Compute milliseconds remaining until next UTC midnight rollover.
 */
export const getMsUntilNextUtcMidnight = (now: Date = new Date()): number => {
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  return Math.max(0, nextMidnight - now.getTime());
};
