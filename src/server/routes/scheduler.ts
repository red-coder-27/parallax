import { Hono } from 'hono';
import { context, redis } from '@devvit/web/server';
import { formatUtcDateKey } from '../../shared/puzzles/schedule.ts';
import { createDailyPost } from '../core/post.ts';

export const scheduler = new Hono();

scheduler.post('/daily-post', async (c) => {
  try {
    const dateKey = formatUtcDateKey();
    const guardKey = `parallax:v1:daily_post_created:${dateKey}`;
    const claimed = await redis.set(guardKey, '1', { nx: true });
    if (!claimed) {
      return c.json({ status: 'skipped', dateKey }, 200);
    }

    const post = await createDailyPost();
    return c.json(
      {
        status: 'ok',
        dateKey,
        subreddit: context.subredditName,
        postId: post.id,
      },
      200
    );
  } catch (error) {
    console.error('Scheduler daily-post failed:', error);
    return c.json({ status: 'error', message: String(error) }, 500);
  }
});
