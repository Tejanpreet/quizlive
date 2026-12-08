import { describe, expect, it } from 'vitest';
import { createGame, transition, type GameEvent, type GameState } from '../machine';

// Runs one event and fails the test if the move was rejected.
function step(state: GameState, event: GameEvent): GameState {
  const result = transition(state, event);
  if (!result.ok) throw new Error(`rejected: ${result.error.phase} + ${result.error.event}`);
  return result.state;
}

describe('a full 2-question game', () => {
  it('goes lobby > question > reveal > question > reveal > ended', () => {
    let s = createGame(2);

    s = step(s, { type: 'ADVANCE', now: 1000 });
    expect(s).toEqual({ phase: 'question', questionCount: 2, questionIndex: 0, startedAt: 1000 });

    s = step(s, { type: 'CLOSE' });
    expect(s).toEqual({ phase: 'reveal', questionCount: 2, questionIndex: 0 });

    s = step(s, { type: 'ADVANCE', now: 5000 });
    expect(s).toEqual({ phase: 'question', questionCount: 2, questionIndex: 1, startedAt: 5000 });

    s = step(s, { type: 'CLOSE' });
    expect(s).toEqual({ phase: 'reveal', questionCount: 2, questionIndex: 1 });

    s = step(s, { type: 'ADVANCE', now: 9000 }); // no questions left
    expect(s).toEqual({ phase: 'ended', questionCount: 2 });
  });
});

describe('moves that are not allowed', () => {
  it('rejects CLOSE in the lobby', () => {
    const result = transition(createGame(2), { type: 'CLOSE' });
    expect(result).toEqual({
      ok: false,
      error: { code: 'INVALID_TRANSITION', phase: 'lobby', event: 'CLOSE' },
    });
  });

  it('rejects ADVANCE while a question is still open', () => {
    const open = step(createGame(2), { type: 'ADVANCE', now: 0 });
    expect(transition(open, { type: 'ADVANCE', now: 1 }).ok).toBe(false);
  });

  it('rejects everything once the game has ended', () => {
    const ended = step(createGame(1), { type: 'END' });
    expect(transition(ended, { type: 'ADVANCE', now: 1 }).ok).toBe(false);
    expect(transition(ended, { type: 'CLOSE' }).ok).toBe(false);
    expect(transition(ended, { type: 'END' }).ok).toBe(false);
  });

  it('does not change the state it was given', () => {
    const before = createGame(2);
    transition(before, { type: 'ADVANCE', now: 1 });
    expect(before).toEqual({ phase: 'lobby', questionCount: 2 });
  });
});

describe('END (host leaves early)', () => {
  it('ends the game from the lobby, a question and a reveal', () => {
    const lobby = createGame(3);
    const question = step(lobby, { type: 'ADVANCE', now: 0 });
    const reveal = step(question, { type: 'CLOSE' });
    for (const state of [lobby, question, reveal]) {
      expect(step(state, { type: 'END' })).toEqual({ phase: 'ended', questionCount: 3 });
    }
  });
});

describe('createGame', () => {
  it.each([0, -1, 1.5, NaN])('throws for questionCount %s', (count) => {
    expect(() => createGame(count)).toThrow(RangeError);
  });
});