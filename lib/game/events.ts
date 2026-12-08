import type { LeaderboardEntry } from './leaderboard';

{/** One Realtime channel per game session; the host and all players subscribe to it. */}

export const sessionChannel = (sessionId: string): string  => {
  return `session:${sessionId}`;
}

{/** A new question opened. Contains NO answer key. */}
export interface QuestionPayload {
  questionIndex: number;
  questionCount: number;
  startedAt: number; // server clock, ms since epoch
  question: {
    id: string;
    text: string;
    options: string[];
    timeLimitMs: number;
  };
}

{/** How one player did on the question that just closed.
 A player who did not answer has no entry.  */}

export interface PlayerResult {
  playerId: string;
  isCorrect: boolean;
  pointsEarned: number;
}

{/** The question closed: reveal the answer and the standings.  */}

export interface RevealPayload {
  questionIndex: number;
  correctOption: number;
  results: PlayerResult[];
  leaderboard: LeaderboardEntry[];
}

{/** The game is over: final standings. */}

export interface EndedPayload {
  leaderboard: LeaderboardEntry[];
}

{/** Everything the server can broadcast. `event` tells the receiver which payload it has. */}

export type GameBroadcast =
  | { event: 'question'; payload: QuestionPayload }
  | { event: 'reveal'; payload: RevealPayload }
  | { event: 'ended'; payload: EndedPayload };

