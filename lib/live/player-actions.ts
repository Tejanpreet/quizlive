import {
  calculateScore,
  checkAnswerWindow,
  isCorrectOption,
  isValidOption,
  toGameState,
  toQuizQuestion,
  type AnswerRejection,
} from "@/lib/game";
import { failure, isUuid, success, type ServiceResult } from "./result";
import { countQuestions, loadPlayer, loadQuestion, loadSession, type Db } from "./session-data";

export interface AnswerBody {
  sessionId: string;
  questionIndex: number;
  selectedOption: number;
}

// Never trust the browser: check every field of the request body.
export const parseAnswerBody = (body: unknown): { ok: true; value: AnswerBody } | { ok: false; message: string } => {
  if (typeof body !== "object" || body === null) return { ok: false, message: "Body must be an object" };
  const { sessionId, questionIndex, selectedOption } = body as Record<string, unknown>;

  if (!isUuid(sessionId)) return { ok: false, message: "sessionId is required" };
  if (!Number.isInteger(questionIndex) || (questionIndex as number) < 0) {
    return { ok: false, message: "questionIndex must be a whole number, 0 or more" };
  }
  if (!Number.isInteger(selectedOption)) {
    return { ok: false, message: "selectedOption must be a whole number" };
  }
  return {
    ok: true,
    value: { sessionId, questionIndex: questionIndex as number, selectedOption: selectedOption as number },
  };
}

const REJECTION_MESSAGES: Record<AnswerRejection, string> = {
  NOT_ACCEPTING_ANSWERS: "This question is not open for answers",
  WRONG_QUESTION: "That question is no longer open",
  TOO_LATE: "Time's up",
};

interface AnswerInput extends AnswerBody {
  userId: string; // the signed-in (anonymous) user making the request
  now: number; // server clock, ms since epoch
}

// A player taps one of the 4 buttons.
// Deliberately returns nothing about correctness or points: those are revealed
// to everyone at the same moment, when the host closes the question.
export const submitAnswer = async (db: Db, input: AnswerInput): Promise<ServiceResult<{ saved: true }>>  => {
  const session = await loadSession(db, input.sessionId);
  if (!session) return failure(404, "Session not found");

  const player = await loadPlayer(db, session.id, input.userId);
  if (!player) return failure(403, "You are not in this game");

  const row = await loadQuestion(db, session.quiz_id, input.questionIndex);
  if (!row) return failure(400, "No such question");
  const question = toQuizQuestion(row);

  const questionCount = await countQuestions(db, session.quiz_id);
  const window = checkAnswerWindow(toGameState(session, questionCount), {
    questionIndex: input.questionIndex,
    now: input.now,
    timeLimitMs: question.timeLimitMs,
  });
  if (!window.ok) return failure(409, REJECTION_MESSAGES[window.reason]);

  if (!isValidOption(question, input.selectedOption)) return failure(400, "Invalid answer option");

  const isCorrect = isCorrectOption(question, input.selectedOption);
  const points = calculateScore({
    isCorrect,
    responseTimeMs: window.responseTimeMs,
    timeLimitMs: question.timeLimitMs,
  });

  // One database step: save the answer AND add the points (see answers.sql).
  const { data, error } = await db.rpc("submit_answer", {
    p_session_id: session.id,
    p_player_id: player.id,
    p_question_id: question.id,
    p_question_index: input.questionIndex,
    p_selected_option: input.selectedOption,
    p_is_correct: isCorrect,
    p_response_time_ms: Math.round(window.responseTimeMs),
    p_points: points,
  });
  if (error) throw new Error(`submit_answer: ${error.message}`);

  if (data === "saved") return success({ saved: true });
  if (data === "duplicate") return failure(409, "You already answered this question");
  return failure(409, REJECTION_MESSAGES.TOO_LATE); // 'closed': the host closed it a moment ago
}