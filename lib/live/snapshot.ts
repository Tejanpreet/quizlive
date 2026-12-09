import {
  toGameState,
  toPublicQuestion,
  toQuizQuestion,
  type GamePhase,
  type LeaderboardEntry,
  type QuestionPayload,
} from "@/lib/game";
import { failure, isUuid, success, type ServiceResult } from "./result";
import {
  countQuestions,
  loadLeaderboard,
  loadMyAnswer,
  loadPlayer,
  loadQuestion,
  loadResults,
  loadSession,
  type Db,
} from "./session-data";

// What one player's screen needs to draw itself, in one object.
// The player screen loads this when it opens (or is refreshed), after every
// Realtime message, and every few seconds as a safety net. Because the answer
// always comes from the database, a missed message can never leave a phone stuck.
//
// Client code may `import type` from this file, but must never import values from it.

export interface PlayerSnapshot {
  serverNow: number; // server clock (ms): lets the phone line its countdown up with the server
  sessionId: string;
  phase: GamePhase;
  questionCount: number;
  me: {
    playerId: string;
    nickname: string;
    // null while a question is open: a changed score would tell the player
    // whether they were right before everyone else finds out.
    score: number | null;
    rank: number | null;
  };
  lobbyPlayers: string[]; // nicknames, only filled in the lobby
  question: QuestionPayload | null; // only while a question is open (no answer key)
  selectedOption: number | null; // what I picked for the open question, if anything
  reveal: {
    questionIndex: number;
    questionText: string;
    options: string[];
    correctOption: number;
    selectedOption: number | null; // what I picked (null = I did not answer)
    myResult: { isCorrect: boolean; pointsEarned: number } | null; // null = I did not answer
  } | null;
  leaderboard: LeaderboardEntry[]; // only after a question closes, and at the end
}

interface SnapshotInput {
  sessionId: string;
  userId: string; // the signed-in (anonymous) user asking
  now: number; // server clock, ms since epoch
}

export const getPlayerSnapshot = async (db: Db, input: SnapshotInput): Promise<ServiceResult<PlayerSnapshot>> => {
  if (!isUuid(input.sessionId)) return failure(404, "Session not found");
  const session = await loadSession(db, input.sessionId);
  if (!session) return failure(404, "Session not found");

  const player = await loadPlayer(db, session.id, input.userId);
  if (!player) return failure(403, "You are not in this game");

  const questionCount = await countQuestions(db, session.quiz_id);
  const state = toGameState(session, questionCount);

  const standings = await loadLeaderboard(db, session.id);
  const mine = standings.find((entry) => entry.playerId === player.id);
  if (!mine) return failure(403, "You are not in this game");

  const snapshot: PlayerSnapshot = {
    serverNow: input.now,
    sessionId: session.id,
    phase: state.phase,
    questionCount,
    me: { playerId: player.id, nickname: mine.nickname, score: mine.score, rank: mine.rank },
    lobbyPlayers: [],
    question: null,
    selectedOption: null,
    reveal: null,
    leaderboard: [],
  };

  switch (state.phase) {
    case "lobby": {
      snapshot.lobbyPlayers = standings.map((entry) => entry.nickname).sort((a, b) => a.localeCompare(b));
      break;
    }

    case "question": {
      const row = await loadQuestion(db, session.quiz_id, state.questionIndex);
      if (!row) return failure(500, `Question ${state.questionIndex + 1} is missing`);

      snapshot.me.score = null;
      snapshot.me.rank = null;
      snapshot.question = {
        questionIndex: state.questionIndex,
        questionCount,
        startedAt: state.startedAt,
        question: toPublicQuestion(toQuizQuestion(row)),
      };
      snapshot.selectedOption = (await loadMyAnswer(db, session.id, player.id, row.id))?.selectedOption ?? null;
      break;
    }

    case "reveal": {
      const row = await loadQuestion(db, session.quiz_id, state.questionIndex);
      if (!row) return failure(500, `Question ${state.questionIndex + 1} is missing`);

      const results = await loadResults(db, session.id, row.id);
      const own = results.find((result) => result.playerId === player.id);
      const picked = await loadMyAnswer(db, session.id, player.id, row.id);
      const question = toQuizQuestion(row);
      snapshot.reveal = {
        questionIndex: state.questionIndex,
        questionText: question.text,
        options: [...question.options],
        correctOption: question.correctOption,
        selectedOption: picked?.selectedOption ?? null,
        myResult: own ? { isCorrect: own.isCorrect, pointsEarned: own.pointsEarned } : null,
      };
      snapshot.leaderboard = standings;
      break;
    }

    case "ended": {
      snapshot.leaderboard = standings;
      break;
    }
  }

  return success(snapshot);
}