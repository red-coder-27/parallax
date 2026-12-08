import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getDailyPuzzleForDateKey } from '../shared/puzzles/schedule.ts';
import {
  buildShareCommentText,
  DAILY_CANVAS_SLOTS,
  getDailyState,
  requestHint,
  submitCompletion,
  type UserIdentity,
} from './core/dailyService.ts';
import { createMemoryRedisStore } from './core/storage.ts';

const fixedDay1 = new Date(Date.UTC(2026, 11, 6, 14, 0, 0));
const fixedDay2 = new Date(Date.UTC(2026, 11, 7, 10, 0, 0));
const fixedDay4 = new Date(Date.UTC(2026, 11, 9, 10, 0, 0));

const userAlice: UserIdentity = {
  userId: 't2_alice',
  username: 'alice_reddit',
  postId: 't3_post1',
};

const userBob: UserIdentity = {
  userId: 't2_bob',
  username: 'bob_reddit',
  postId: 't3_post1',
};

const guestUser: UserIdentity = {
  userId: undefined,
  username: 'guest',
  postId: 't3_post1',
};

await describe('Server Daily Service & Security Boundary', async () => {
  await it('withholds puzzle title/solution before solve and provides authoritative daily fragments', async () => {
    const store = createMemoryRedisStore();
    const state = await getDailyState(store, userAlice, fixedDay1);

    assert.equal(state.dateKey, '2026-12-06');
    assert.equal(state.revealed, null);
    assert.equal(state.completion, null);
    assert.ok(state.fragments.length >= 4);
    assert.equal(state.dailyCanvas.totalSlots, DAILY_CANVAS_SLOTS);
    assert.equal(state.dailyCanvas.contributorCount, 0);
  });

  await it('rejects non-aligned poses, stale dates, and malformed payloads', async () => {
    const store = createMemoryRedisStore();
    const { puzzle } = getDailyPuzzleForDateKey('2026-12-06');

    const badDate = await submitCompletion(
      store,
      userAlice,
      {
        dateKey: '2026-12-05',
        yawDeg: puzzle.solutionPose.yawDeg,
        pitchDeg: puzzle.solutionPose.pitchDeg,
        adjustmentCount: 10,
        elapsedSeconds: 30,
      },
      fixedDay1
    );
    assert.equal(badDate.ok, false);
    if (!badDate.ok) {
      assert.equal(badDate.status, 400);
    }

    const notAligned = await submitCompletion(
      store,
      userAlice,
      {
        dateKey: '2026-12-06',
        yawDeg: puzzle.startPose.yawDeg,
        pitchDeg: puzzle.startPose.pitchDeg,
        adjustmentCount: 10,
        elapsedSeconds: 30,
      },
      fixedDay1
    );
    assert.equal(notAligned.ok, false);
    if (!notAligned.ok) {
      assert.equal(notAligned.status, 422);
    }
  });

  await it('records hints server-side and enforces hint penalties on final score', async () => {
    const store = createMemoryRedisStore();
    const { puzzle } = getDailyPuzzleForDateKey('2026-12-06');

    const hintRes = await requestHint(
      store,
      userAlice,
      {
        dateKey: '2026-12-06',
        hintLevel: 1,
        yawDeg: puzzle.startPose.yawDeg,
        pitchDeg: puzzle.startPose.pitchDeg,
      },
      fixedDay1
    );
    assert.equal(hintRes.ok, true);
    if (hintRes.ok) {
      assert.equal(hintRes.data.hints.directionUsed, true);
      assert.equal(hintRes.data.hints.elevationUsed, false);
    }

    const solveRes = await submitCompletion(
      store,
      userAlice,
      {
        dateKey: '2026-12-06',
        yawDeg: puzzle.solutionPose.yawDeg,
        pitchDeg: puzzle.solutionPose.pitchDeg,
        adjustmentCount: 8,
        elapsedSeconds: 25,
      },
      fixedDay1
    );
    assert.equal(solveRes.ok, true);
    if (solveRes.ok) {
      assert.equal(solveRes.data.completion.scoreBreakdown.hintPenalty, 75);
      assert.equal(solveRes.data.completion.scoreBreakdown.totalScore, 925);
      assert.equal(solveRes.data.revealed.title, puzzle.title);
      assert.equal(solveRes.data.dailyCanvas.contributorCount, 1);
      assert.equal(solveRes.data.completion.tileSlot, 0);
    }
  });

  await it('enforces idempotent duplicate submissions and concurrent leaderboard ranking', async () => {
    const store = createMemoryRedisStore();
    const { puzzle } = getDailyPuzzleForDateKey('2026-12-06');

    const [first, duplicate] = await Promise.all([
      submitCompletion(
        store,
        userAlice,
        {
          dateKey: '2026-12-06',
          yawDeg: puzzle.solutionPose.yawDeg,
          pitchDeg: puzzle.solutionPose.pitchDeg,
          adjustmentCount: 10,
          elapsedSeconds: 40,
        },
        fixedDay1
      ),
      submitCompletion(
        store,
        userAlice,
        {
          dateKey: '2026-12-06',
          yawDeg: puzzle.solutionPose.yawDeg,
          pitchDeg: puzzle.solutionPose.pitchDeg,
          adjustmentCount: 1,
          elapsedSeconds: 1,
        },
        fixedDay1
      ),
    ]);

    assert.equal(first.ok, true);
    assert.equal(duplicate.ok, true);

    const bobSolve = await submitCompletion(
      store,
      userBob,
      {
        dateKey: '2026-12-06',
        yawDeg: puzzle.solutionPose.yawDeg,
        pitchDeg: puzzle.solutionPose.pitchDeg,
        adjustmentCount: 10,
        elapsedSeconds: 20,
      },
      fixedDay1
    );
    assert.equal(bobSolve.ok, true);
    if (bobSolve.ok) {
      // Bob has equal score (1000) but faster time (20s vs 40s), so Bob ranks #1
      assert.equal(bobSolve.data.totalPlayers, 2);
      assert.equal(bobSolve.data.rank, 1);
      assert.equal(bobSolve.data.dailyCanvas.contributorCount, 2);
      assert.equal(bobSolve.data.dailyCanvas.tiles.length, 2);
    }
  });

  await it('tracks consecutive UTC streaks and resets when a day is missed', async () => {
    const store = createMemoryRedisStore();
    const day1Puzzle = getDailyPuzzleForDateKey('2026-12-06').puzzle;
    const day2Puzzle = getDailyPuzzleForDateKey('2026-12-07').puzzle;
    const day4Puzzle = getDailyPuzzleForDateKey('2026-12-09').puzzle;

    const r1 = await submitCompletion(
      store,
      userAlice,
      {
        dateKey: '2026-12-06',
        yawDeg: day1Puzzle.solutionPose.yawDeg,
        pitchDeg: day1Puzzle.solutionPose.pitchDeg,
        adjustmentCount: 10,
        elapsedSeconds: 30,
      },
      fixedDay1
    );
    assert.equal(r1.ok, true);
    if (r1.ok) assert.equal(r1.data.stats.currentStreak, 1);

    const r2 = await submitCompletion(
      store,
      userAlice,
      {
        dateKey: '2026-12-07',
        yawDeg: day2Puzzle.solutionPose.yawDeg,
        pitchDeg: day2Puzzle.solutionPose.pitchDeg,
        adjustmentCount: 10,
        elapsedSeconds: 30,
      },
      fixedDay2
    );
    assert.equal(r2.ok, true);
    if (r2.ok) {
      assert.equal(r2.data.stats.currentStreak, 2);
      assert.equal(r2.data.stats.bestStreak, 2);
    }

    // Skipped 2026-12-08, solved 2026-12-09 -> streak resets to 1, bestStreak remains 2
    const r4 = await submitCompletion(
      store,
      userAlice,
      {
        dateKey: '2026-12-09',
        yawDeg: day4Puzzle.solutionPose.yawDeg,
        pitchDeg: day4Puzzle.solutionPose.pitchDeg,
        adjustmentCount: 10,
        elapsedSeconds: 30,
      },
      fixedDay4
    );
    assert.equal(r4.ok, true);
    if (r4.ok) {
      assert.equal(r4.data.stats.currentStreak, 1);
      assert.equal(r4.data.stats.bestStreak, 2);
      assert.equal(r4.data.stats.totalSolved, 3);
    }
  });

  await it('allows logged-out guest verification without mutating verified leaderboard or canvas', async () => {
    const store = createMemoryRedisStore();
    const { puzzle } = getDailyPuzzleForDateKey('2026-12-06');

    const guestSolve = await submitCompletion(
      store,
      guestUser,
      {
        dateKey: '2026-12-06',
        yawDeg: puzzle.solutionPose.yawDeg,
        pitchDeg: puzzle.solutionPose.pitchDeg,
        adjustmentCount: 10,
        elapsedSeconds: 30,
      },
      fixedDay1
    );
    assert.equal(guestSolve.ok, true);
    if (guestSolve.ok) {
      assert.equal(guestSolve.data.completion.tileSlot, null);
      assert.equal(guestSolve.data.dailyCanvas.contributorCount, 0);
      assert.equal(guestSolve.data.totalPlayers, 0);

      const commentText = buildShareCommentText(
        guestSolve.data.completion,
        6,
        1,
        'Found the corner overlap!'
      );
      assert.ok(commentText.includes('PARALLAX #6'));
      assert.ok(commentText.includes('Found the corner overlap!'));
    }
  });

  await it('applies all three progressive hint penalties and rejects near-miss angles', async () => {
    const store = createMemoryRedisStore();
    const { puzzle } = getDailyPuzzleForDateKey('2026-12-06');

    const h1 = await requestHint(
      store,
      userAlice,
      {
        dateKey: '2026-12-06',
        hintLevel: 1,
        yawDeg: puzzle.startPose.yawDeg,
        pitchDeg: puzzle.startPose.pitchDeg,
      },
      fixedDay1
    );
    const h2 = await requestHint(
      store,
      userAlice,
      {
        dateKey: '2026-12-06',
        hintLevel: 2,
        yawDeg: puzzle.startPose.yawDeg,
        pitchDeg: puzzle.startPose.pitchDeg,
      },
      fixedDay1
    );
    const h3 = await requestHint(
      store,
      userAlice,
      {
        dateKey: '2026-12-06',
        hintLevel: 3,
        yawDeg: puzzle.startPose.yawDeg,
        pitchDeg: puzzle.startPose.pitchDeg,
      },
      fixedDay1
    );

    assert.equal(h1.ok && h2.ok && h3.ok, true);
    if (h3.ok) {
      assert.equal(h3.data.hints.directionUsed, true);
      assert.equal(h3.data.hints.elevationUsed, true);
      assert.equal(h3.data.hints.ghostBoostUsed, true);
      assert.equal(h3.data.ghostBoostAuthorized, true);
    }

    // Near-miss 8 degrees off should be rejected with 422
    const nearMiss = await submitCompletion(
      store,
      userAlice,
      {
        dateKey: '2026-12-06',
        yawDeg: puzzle.solutionPose.yawDeg + 8,
        pitchDeg: puzzle.solutionPose.pitchDeg,
        adjustmentCount: 10,
        elapsedSeconds: 30,
      },
      fixedDay1
    );
    assert.equal(nearMiss.ok, false);
    if (!nearMiss.ok) {
      assert.equal(nearMiss.status, 422);
    }

    // Exact solution after all 3 hints: 1000 - (75 + 100 + 150) = 675
    const solved = await submitCompletion(
      store,
      userAlice,
      {
        dateKey: '2026-12-06',
        yawDeg: puzzle.solutionPose.yawDeg,
        pitchDeg: puzzle.solutionPose.pitchDeg,
        adjustmentCount: 10,
        elapsedSeconds: 30,
      },
      fixedDay1
    );
    assert.equal(solved.ok, true);
    if (solved.ok) {
      assert.equal(solved.data.completion.scoreBreakdown.hintPenalty, 325);
      assert.equal(solved.data.completion.scoreBreakdown.totalScore, 675);
    }

    // Practice replay resubmission must keep official score, slot, and contributorCount immutable
    const replayRes = await submitCompletion(
      store,
      userAlice,
      {
        dateKey: '2026-12-06',
        yawDeg: puzzle.solutionPose.yawDeg,
        pitchDeg: puzzle.solutionPose.pitchDeg,
        adjustmentCount: 2,
        elapsedSeconds: 5,
      },
      fixedDay1
    );
    assert.equal(replayRes.ok, true);
    if (replayRes.ok) {
      assert.equal(replayRes.data.alreadyCompleted, true);
      assert.equal(replayRes.data.completion.scoreBreakdown.totalScore, 675);
      assert.equal(replayRes.data.completion.tileSlot, 0);
      assert.equal(replayRes.data.dailyCanvas.contributorCount, 1);
      assert.equal(replayRes.data.stats.totalSolved, 1);
    }
  });
});
