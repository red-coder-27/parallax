import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import type {
  ApiErrorResponse,
  CompletionRecord,
  HintRequest,
  ShareCommentRequest,
  ShareCommentResponse,
  SubmitRequest,
} from '../../shared/api.ts';
import {
  formatUtcDateKey,
  getDailyPuzzleForDateKey,
} from '../../shared/puzzles/schedule.ts';
import {
  buildShareCommentText,
  getDailyState,
  requestHint,
  submitCompletion,
} from '../core/dailyService.ts';
import type { RedisStore } from '../core/storage.ts';

export const api = new Hono();

const devvitRedisStore: RedisStore = redis;

const isRecord = (val: unknown): val is Record<string, unknown> =>
  typeof val === 'object' && val !== null;

const resolveIdentity = async () => {
  const { postId, userId } = context;
  let username = 'guest';
  if (userId) {
    try {
      username = (await reddit.getCurrentUsername()) ?? 'Redditor';
    } catch {
      username = 'Redditor';
    }
  }
  return {
    postId: postId ?? 'local',
    userId,
    username,
  };
};

api.get('/daily', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'postId is required in Devvit context.' },
      400
    );
  }

  try {
    const identity = await resolveIdentity();
    const state = await getDailyState(devvitRedisStore, identity);
    console.log(
      `[parallax] GET /api/daily date=${state.dateKey} auth=${state.authenticated} solved=${Boolean(state.completion)} contributors=${state.dailyCanvas.contributorCount}`
    );
    return c.json(state, 200);
  } catch (error) {
    console.error('GET /api/daily failed:', error);
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message: 'Failed to load daily challenge.',
      },
      500
    );
  }
});

api.post('/hint', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'postId is required in Devvit context.' },
      400
    );
  }

  try {
    const raw: unknown = await c.req.json();
    if (!isRecord(raw)) {
      return c.json<ApiErrorResponse>(
        { status: 'error', message: 'Invalid JSON request body.' },
        400
      );
    }

    const body: HintRequest = {
      dateKey: typeof raw.dateKey === 'string' ? raw.dateKey : '',
      hintLevel:
        raw.hintLevel === 1 || raw.hintLevel === 2 || raw.hintLevel === 3
          ? raw.hintLevel
          : (0 as 1),
      yawDeg: typeof raw.yawDeg === 'number' ? raw.yawDeg : Number.NaN,
      pitchDeg: typeof raw.pitchDeg === 'number' ? raw.pitchDeg : Number.NaN,
    };

    const identity = await resolveIdentity();
    const result = await requestHint(devvitRedisStore, identity, body);
    if (!result.ok) {
      console.log(
        `[parallax] POST /api/hint rejected status=${result.status} msg=${result.message}`
      );
      return c.json<ApiErrorResponse>(
        { status: 'error', message: result.message },
        result.status
      );
    }
    console.log(
      `[parallax] POST /api/hint ok level=${body.hintLevel} auth=${Boolean(identity.userId)} dir=${result.data.hints.directionUsed} elev=${result.data.hints.elevationUsed} ghost=${result.data.hints.ghostBoostUsed}`
    );
    return c.json(result.data, 200);
  } catch (error) {
    console.error('POST /api/hint failed:', error);
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Failed to process hint request.' },
      500
    );
  }
});

api.post('/submit', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'postId is required in Devvit context.' },
      400
    );
  }

  try {
    const raw: unknown = await c.req.json();
    if (!isRecord(raw)) {
      return c.json<ApiErrorResponse>(
        { status: 'error', message: 'Invalid JSON request body.' },
        400
      );
    }

    const body: SubmitRequest = {
      dateKey: typeof raw.dateKey === 'string' ? raw.dateKey : '',
      yawDeg: typeof raw.yawDeg === 'number' ? raw.yawDeg : Number.NaN,
      pitchDeg: typeof raw.pitchDeg === 'number' ? raw.pitchDeg : Number.NaN,
      adjustmentCount:
        typeof raw.adjustmentCount === 'number'
          ? raw.adjustmentCount
          : Number.NaN,
      elapsedSeconds:
        typeof raw.elapsedSeconds === 'number' ? raw.elapsedSeconds : Number.NaN,
    };

    const identity = await resolveIdentity();
    const result = await submitCompletion(devvitRedisStore, identity, body);
    if (!result.ok) {
      if (result.status === 422) {
        console.log(
          `[parallax] POST /api/submit rejected 422 rms=${result.data.rmsError.toFixed(4)} align=${result.data.alignmentScore.toFixed(3)}`
        );
        return c.json(result.data, 422);
      }
      console.log(
        `[parallax] POST /api/submit error status=${result.status} msg=${result.message}`
      );
      return c.json<ApiErrorResponse>(
        { status: 'error', message: result.message },
        result.status
      );
    }
    console.log(
      `[parallax] POST /api/submit solved auth=${Boolean(identity.userId)} already=${result.data.alreadyCompleted} score=${result.data.completion.scoreBreakdown.totalScore} slot=${result.data.completion.tileSlot}`
    );
    return c.json(result.data, 200);
  } catch (error) {
    console.error('POST /api/submit failed:', error);
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Failed to verify submission.' },
      500
    );
  }
});

api.post('/share-comment', async (c) => {
  const { postId, userId } = context;
  if (!postId || !userId) {
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message: 'Sign in to Reddit to post a comment.',
      },
      401
    );
  }

  try {
    const raw: unknown = await c.req.json();
    if (!isRecord(raw)) {
      return c.json<ApiErrorResponse>(
        { status: 'error', message: 'Invalid JSON request body.' },
        400
      );
    }

    const body: ShareCommentRequest = {
      dateKey: typeof raw.dateKey === 'string' ? raw.dateKey : '',
      ...(typeof raw.note === 'string' ? { note: raw.note } : {}),
    };

    const activeDateKey = formatUtcDateKey();
    if (body.dateKey !== activeDateKey) {
      return c.json<ApiErrorResponse>(
        { status: 'error', message: 'Can only share today’s verified solve.' },
        400
      );
    }

    const completionRaw = await redis.get(
      `parallax:v1:completion:${activeDateKey}:${userId}`
    );
    if (!completionRaw) {
      return c.json<ApiErrorResponse>(
        {
          status: 'error',
          message: 'Complete today’s puzzle before sharing to the thread.',
        },
        403
      );
    }

    const completion = JSON.parse(completionRaw) as CompletionRecord;
    const statsRaw = await redis.get(`parallax:v1:stats:${userId}`);
    const parsedStats = statsRaw
      ? (JSON.parse(statsRaw) as { currentStreak?: number })
      : null;
    const streak = parsedStats?.currentStreak ?? 1;
    const { dayNumber } = getDailyPuzzleForDateKey(activeDateKey);

    const text = buildShareCommentText(completion, dayNumber, streak, body.note);
    const comment = await reddit.submitComment({
      id: postId,
      text,
      runAs: 'USER',
    });
    console.log(
      `[parallax] POST /api/share-comment posted date=${activeDateKey} hasNote=${Boolean(body.note?.trim())}`
    );

    return c.json<ShareCommentResponse>(
      {
        status: 'posted',
        ...(comment.permalink ? { commentUrl: comment.permalink } : {}),
      },
      200
    );
  } catch (error) {
    console.error('POST /api/share-comment failed:', error);
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message: 'Could not post comment to Reddit thread.',
      },
      500
    );
  }
});
