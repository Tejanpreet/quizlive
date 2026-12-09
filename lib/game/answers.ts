import type { GameState } from './machine';

{/** Extra time after the limit, so a tap just before the deadline
  is not rejected because the request was slow on mobile data.
  Ms suffix on means "milliseconds". */}

export const ANSWER_GRACE_MS = 500;

export type AnswerRejection =
  | 'NOT_ACCEPTING_ANSWERS' // lobby, reveal or ended
  | 'WRONG_QUESTION'        // answer is for a question that isn't the open one
  | 'TOO_LATE';             // past the time limit plus grace

export type AnswerWindowResult =
  | { ok: true; responseTimeMs: number }
  | { ok: false; reason: AnswerRejection };

export interface AnswerAttempt {
  questionIndex: number; // which question the player says they're answering
  now: number;           // SERVER clock when the request arrived
  timeLimitMs: number;
}

export const checkAnswerWindow = (state: GameState, attempt: AnswerAttempt) : AnswerWindowResult => {
  if (state.phase !== 'question') {
    return { ok: false, reason: 'NOT_ACCEPTING_ANSWERS' };
  }
  if (attempt.questionIndex !== state.questionIndex) {
    return { ok: false, reason: 'WRONG_QUESTION' };
  }

  const elapsed = Math.max(0, attempt.now - state.startedAt);
  if (elapsed > attempt.timeLimitMs + ANSWER_GRACE_MS) {
    return { ok: false, reason: 'TOO_LATE' };
  }

  return { ok: true, responseTimeMs: Math.min(elapsed, attempt.timeLimitMs) };
}
