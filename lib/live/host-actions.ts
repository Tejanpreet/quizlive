import {
  toGameState,
  toQuizQuestion,
  toPublicQuestion,
  toSessionUpdate,
  transition,
  type GameState,
  type RevealPayload,
} from "@/lib/game";
import { broadcastToSession } from "@/lib/realtime/broadcast";
import { failure, isUuid, success, type ServiceResult } from "./result";
import {
  countQuestions,
  loadLeaderboard,
  loadQuestion,
  loadResults,
  loadSession,
  saveTransition,
  type Db,
  type SessionRecord,
} from "./session-data";

// The host's two buttons. Same recipe for both:
// load -> check the host -> rebuild GameState -> ask the state machine ->
// save (compare-and-set) -> broadcast.

interface HostInput {
  sessionId: string;
  hostId: string;
  now: number; // server clock, ms since epoch
}

const loadHostedSession = async (db: Db, input: HostInput): Promise<ServiceResult<SessionRecord>> => {
  if (!isUuid(input.sessionId)) return failure(404, "Session not found");
  const session = await loadSession(db, input.sessionId);
  if (!session) return failure(404, "Session not found");
  if (session.host_id !== input.hostId) return failure(403, "Only the host can do this");
  return success(session);
}

// Host presses "Start" (lobby) or "Next" (after a reveal).
export const advanceSession = async(db: Db, input: HostInput): Promise<ServiceResult<{ state: GameState }>> => {
  const found = await loadHostedSession(db, input);
  if (!found.ok) return found;
  const session = found.data;

  const questionCount = await countQuestions(db, session.quiz_id);
  if (questionCount < 1) return failure(409, "This quiz has no questions");

  const result = transition(toGameState(session, questionCount), { type: "ADVANCE", now: input.now });
  if (!result.ok) return failure(409, `Cannot go to the next step from "${result.error.phase}"`);
  const next = result.state;

  // Load the question BEFORE saving, so a missing question cannot leave the
  // game stuck in a state that nobody was told about.
  let publicQuestion = null;
  if (next.phase === "question") {
    const row = await loadQuestion(db, session.quiz_id, next.questionIndex);
    if (!row) return failure(500, `Question ${next.questionIndex + 1} is missing`);
    publicQuestion = toPublicQuestion(toQuizQuestion(row));
  }

  const saved = await saveTransition(db, session, toSessionUpdate(next));
  if (!saved) return failure(409, "The game has already moved on");

  // The database is now the truth. A failed broadcast is logged, not fatal:
  // players catch up from the database when they (re)connect.
  if (next.phase === "question" && publicQuestion) {
    await broadcastToSession(db, session.id, {
      event: "question",
      payload: {
        questionIndex: next.questionIndex,
        questionCount: next.questionCount,
        startedAt: next.startedAt,
        question: publicQuestion,
      },
    });
  } else if (next.phase === "ended") {
    await broadcastToSession(db, session.id, {
      event: "ended",
      payload: { leaderboard: await loadLeaderboard(db, session.id) },
    });
  }

  return success({ state: next });
}

// Host presses "Close" (or their screen's countdown reaches 0).
export const closeQuestion = async (
  db: Db,
  input: HostInput,
): Promise<ServiceResult<{ state: GameState; reveal: RevealPayload }>> => {
  const found = await loadHostedSession(db, input);
  if (!found.ok) return found;
  const session = found.data;

  const questionCount = await countQuestions(db, session.quiz_id);
  const result = transition(toGameState(session, questionCount), { type: "CLOSE" });
  if (!result.ok) return failure(409, `No question is open (the game is in "${result.error.phase}")`);
  const next = result.state;
  if (next.phase !== "reveal") return failure(500, "Unexpected state after closing");

  const row = await loadQuestion(db, session.quiz_id, next.questionIndex);
  if (!row) return failure(500, `Question ${next.questionIndex + 1} is missing`);

  // The status flip below waits for any answer that is being saved right now
  // (submit_answer holds a lock), and rejects every answer after it. So when it
  // succeeds, the answers we read next are the complete set.
  const saved = await saveTransition(db, session, toSessionUpdate(next));
  if (!saved) return failure(409, "The question was already closed");

  const reveal: RevealPayload = {
    questionIndex: next.questionIndex,
    correctOption: toQuizQuestion(row).correctOption,
    results: await loadResults(db, session.id, row.id),
    leaderboard: await loadLeaderboard(db, session.id),
  };
  await broadcastToSession(db, session.id, { event: "reveal", payload: reveal });

  return success({ state: next, reveal });
}

export const endSession = async (db: Db, input: HostInput): Promise<ServiceResult<{ state: GameState }>> => {
  const found = await loadHostedSession(db, input);
  if (!found.ok) return found;
  const session = found.data;

  const questionCount = await countQuestions(db, session.quiz_id);
  const result = transition(toGameState(session, questionCount), { type: "END" });
  if (!result.ok) return failure(409, "The game has already ended");

  const saved = await saveTransition(db, session, toSessionUpdate(result.state));
  if (!saved) return failure(409, "The game has already moved on");

  await broadcastToSession(db, session.id, {
    event: "ended",
    payload: { leaderboard: await loadLeaderboard(db, session.id) },
  });
  return success({ state: result.state });
};