import { describe, expect, it } from 'vitest';
import { ANSWER_GRACE_MS, checkAnswerWindow } from '../answers';
import type { GameState } from '../machine';

const LIMIT = 20_000;
// A game where question 2 (index 1) opened at t = 100,000 ms.
const open: GameState = { phase: 'question', questionCount: 3, questionIndex: 1, startedAt: 100_000 };

describe('checkAnswerWindow', () => {
  it('accepts an answer in time and reports the response time', () => {
    expect(checkAnswerWindow(open, { questionIndex: 1, now: 103_500, timeLimitMs: LIMIT })).toEqual({
      ok: true,
      responseTimeMs: 3_500,
    });
  });

  it('accepts inside the grace period but records it as exactly the limit', () => {
    const now = 100_000 + LIMIT + ANSWER_GRACE_MS; // the last allowed millisecond
    expect(checkAnswerWindow(open, { questionIndex: 1, now, timeLimitMs: LIMIT })).toEqual({
      ok: true,
      responseTimeMs: LIMIT,
    });
  });

  it('rejects an answer 1 ms after the limit plus grace', () => {
    const now = 100_000 + LIMIT + ANSWER_GRACE_MS + 1;
    expect(checkAnswerWindow(open, { questionIndex: 1, now, timeLimitMs: LIMIT })).toEqual({
      ok: false,
      reason: 'TOO_LATE',
    });
  });

  it('clamps negative elapsed time (server clock skew) to 0', () => {
    expect(checkAnswerWindow(open, { questionIndex: 1, now: 99_990, timeLimitMs: LIMIT })).toEqual({
      ok: true,
      responseTimeMs: 0,
    });
  });

  it('rejects an answer meant for a different question', () => {
    expect(checkAnswerWindow(open, { questionIndex: 0, now: 101_000, timeLimitMs: LIMIT })).toEqual({
      ok: false,
      reason: 'WRONG_QUESTION',
    });
  });

  it.each([
    { phase: 'lobby', questionCount: 3 },
    { phase: 'reveal', questionCount: 3, questionIndex: 1 },
    { phase: 'ended', questionCount: 3 },
  ] as GameState[])('rejects answers during $phase', (state) => {
    expect(checkAnswerWindow(state, { questionIndex: 1, now: 101_000, timeLimitMs: LIMIT })).toEqual({
      ok: false,
      reason: 'NOT_ACCEPTING_ANSWERS',
    });
  });

  it('gives the same verdict to 20 players answering in the same millisecond', () => {
    const results = Array.from({ length: 20 }, () =>
      checkAnswerWindow(open, { questionIndex: 1, now: 102_000, timeLimitMs: LIMIT }),
    );
    expect(results.every((r) => r.ok && r.responseTimeMs === 2_000)).toBe(true);
  });
});