export type GamePhase = 'lobby' | 'question' | 'reveal' | 'ended';

export type GameState =
  | { phase: 'lobby'; questionCount: number }
  | { phase: 'question'; questionCount: number; questionIndex: number; startedAt: number }
  | { phase: 'reveal'; questionCount: number; questionIndex: number }
  | { phase: 'ended'; questionCount: number };

export type GameEvent =
  | { type: 'ADVANCE'; now: number }
  | { type: 'CLOSE' }
  | { type: 'END' };

export interface TransitionError {
  code: 'INVALID_TRANSITION';
  phase: GamePhase;
  event: GameEvent['type'];
}

export type TransitionResult =
  | { ok: true; state: GameState }
  | { ok: false; error: TransitionError };

export const createGame = (questionCount: number) : GameState => {
   if (!Number.isInteger(questionCount) || questionCount < 1) {
    throw new RangeError('questionCount must be an positive integer (natural numbers) ');
  }

  return { phase: 'lobby', questionCount };
}

const ok = (state : GameState) : TransitionResult => {
  return {ok : true , state};
}

export const transition = (state: GameState, event: GameEvent) : TransitionResult =>  {
  switch (event.type) {
    case 'ADVANCE': {
      if (state.phase === 'lobby') {
        return ok({
          phase: 'question',
          questionCount: state.questionCount,
          questionIndex: 0,
          startedAt: event.now,
        });
      }

       if (state.phase === 'reveal') {
        const next = state.questionIndex + 1;
        if (next >= state.questionCount) {
          return ok({ phase: 'ended', questionCount: state.questionCount });
        }
        return ok({
          phase: 'question',
          questionCount: state.questionCount,
          questionIndex: next,
          startedAt: event.now,
        });
      }
      break;
  }

  case 'CLOSE': {
      if (state.phase === 'question') {
        return ok({
          phase: 'reveal',
          questionCount: state.questionCount,
          questionIndex: state.questionIndex,
        });
      }
      break;
    }

    case 'END': {
      if (state.phase !== 'ended') {
        return ok({ phase: 'ended', questionCount: state.questionCount });
      }
      break;
    }
}

return { ok: false, error: { code: 'INVALID_TRANSITION', phase: state.phase, event: event.type } };

}