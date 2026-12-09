import { describe, expect, it } from 'vitest';
import { createGame, transition, type GameEvent, type GameState } from '../machine';
import { toGameState, toSessionUpdate, type SessionRow } from '../session';

describe('toGameState', () => {
  it('reads a lobby', () => {
    const row: SessionRow = { status: 'lobby', current_question: 0, question_started_at: null };
    expect(toGameState(row, 3)).toEqual({ phase: 'lobby', questionCount: 3 });
  });

  it('reads an open question and converts the timestamp to milliseconds', () => {
    const row: SessionRow = {
      status: 'question',
      current_question: 1,
      question_started_at: '2026-12-07T18:44:00.250+00:00', // how Postgres sends timestamptz
    };
    expect(toGameState(row, 3)).toEqual({
      phase: 'question',
      questionCount: 3,
      questionIndex: 1,
      startedAt: Date.parse('2026-12-07T18:44:00.250Z'),
    });
  });

  it('reads a reveal and an ended session', () => {
    const base = { question_started_at: null };
    expect(toGameState({ ...base, status: 'reveal', current_question: 2 }, 3)).toEqual({
      phase: 'reveal',
      questionCount: 3,
      questionIndex: 2,
    });
    expect(toGameState({ ...base, status: 'ended', current_question: 2 }, 3)).toEqual({
      phase: 'ended',
      questionCount: 3,
    });
  });

  it.each([null, 'not a date'])('throws if a question has no usable start time (%s)', (question_started_at) => {
    const row: SessionRow = { status: 'question', current_question: 0, question_started_at };
    expect(() => toGameState(row, 3)).toThrow(RangeError);
  });

  it.each([-1, 3, 1.5])('throws if current_question (%s) is outside the quiz', (current_question) => {
    const row: SessionRow = { status: 'reveal', current_question, question_started_at: null };
    expect(() => toGameState(row, 3)).toThrow(RangeError);
  });
});

describe('toSessionUpdate', () => {
  it('writes the index and start time for a question', () => {
    const state: GameState = { phase: 'question', questionCount: 3, questionIndex: 1, startedAt: Date.parse('2026-12-07T18:44:00.250Z') };
    expect(toSessionUpdate(state)).toEqual({
      status: 'question',
      current_question: 1,
      question_started_at: '2026-12-07T18:44:00.250Z',
    });
  });

  it('writes only the status for a lobby and an ended game', () => {
    expect(toSessionUpdate({ phase: 'lobby', questionCount: 3 })).toEqual({ status: 'lobby' });
    expect(toSessionUpdate({ phase: 'ended', questionCount: 3 })).toEqual({ status: 'ended' });
  });
});

describe('save then load', () => {
  it('gives back the same state at every step of a full game', () => {
    // Pretend database row, updated the way the route will update it.
    let row: SessionRow = { status: 'lobby', current_question: 0, question_started_at: null };
    let state = createGame(2);

    const events: GameEvent[] = [
      { type: 'ADVANCE', now: 1_000 },
      { type: 'CLOSE' },
      { type: 'ADVANCE', now: 5_000 },
      { type: 'CLOSE' },
      { type: 'ADVANCE', now: 9_000 },
    ];

    for (const event of events) {
      const result = transition(toGameState(row, 2), event); // load from the "database"
      if (!result.ok) throw new Error('unexpected rejection');
      state = result.state;
      row = { ...row, ...toSessionUpdate(state) }; // save back
      expect(toGameState(row, 2)).toEqual(state); // and it reads back identically
    }
    expect(state.phase).toBe('ended');
  });
});