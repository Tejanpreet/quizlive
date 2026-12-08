import type { GamePhase, GameState } from './machine';

// The columns we read from public.sessions.
export interface SessionRow {
  status: GamePhase;
  current_question: number; // 0-based, matches questions.position
  question_started_at: string | null; // timestamptz arrives as an ISO string
}

// Columns to write back after a transition (only the ones that change).
export type SessionUpdate = Partial<SessionRow>;

// Database row -> GameState.
// `questionCount` is not stored on the session, so the caller counts the
// quiz's questions and passes it in.
export const toGameState = (row: SessionRow, questionCount: number): GameState => {
  switch (row.status) {
    case 'lobby':
      return { phase: 'lobby', questionCount };
    case 'ended':
      return { phase: 'ended', questionCount };
    case 'question': {
      const startedAt = row.question_started_at === null ? NaN : Date.parse(row.question_started_at);
      if (Number.isNaN(startedAt)) {
        throw new RangeError('a session in the question phase needs a valid question_started_at');
      }
      return { phase: 'question', questionCount, questionIndex: checkedIndex(row, questionCount), startedAt };
    }
    case 'reveal':
      return { phase: 'reveal', questionCount, questionIndex: checkedIndex(row, questionCount) };
  }
}

// GameState -> the session columns to save.
export function toSessionUpdate(state: GameState): SessionUpdate {
  switch (state.phase) {
    case 'lobby':
      return { status: 'lobby' };
    case 'question':
      return {
        status: 'question',
        current_question: state.questionIndex,
        question_started_at: new Date(state.startedAt).toISOString(),
      };
    case 'reveal':
      return { status: 'reveal', current_question: state.questionIndex };
    case 'ended':
      return { status: 'ended' };
  }
}

const checkedIndex = (row: SessionRow, questionCount: number): number => {
  const index = row.current_question;
  if (!Number.isInteger(index) || index < 0 || index >= questionCount) {
    throw new RangeError(`current_question ${index} is outside 0..${questionCount - 1}`);
  }
  return index;
}
