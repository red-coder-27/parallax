import { reddit } from '@devvit/web/server';
import {
  formatUtcDateKey,
  getDailyPuzzleForDateKey,
} from '../../shared/puzzles/schedule.ts';

/**
 * Create a new PARALLAX daily interactive custom post in the current subreddit.
 */
export const createDailyPost = async (now: Date = new Date()) => {
  const dateKey = formatUtcDateKey(now);
  const { dayNumber, puzzle } = getDailyPuzzleForDateKey(dateKey);

  return await reddit.submitCustomPost({
    title: `PARALLAX #${dayNumber} — ${dateKey} (${puzzle.difficulty})`,
    entry: 'default',
  });
};
