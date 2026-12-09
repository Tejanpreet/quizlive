import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildLeaderboard,
  type LeaderboardEntry,
  type PlayerResult,
  type QuestionRow,
  type SessionRow,
  type SessionUpdate,
} from "@/lib/game";

// Data access for live games: the only file that knows table and column names.
// Every function takes the admin client, so it is easy to swap for a fake in tests.
// A database error is thrown (the route turns it into a 500); "not found" is null.

export type Db = SupabaseClient;

export interface SessionRecord extends SessionRow {
  id: string;
  quiz_id: string;
  host_id: string;
}

export interface QuestionRecord extends QuestionRow {
  id: string;
}

const check = <T extends { error: { message: string } | null }>(result: T, what: string): T => {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result;
}

export const loadSession = async (db: Db, sessionId: string): Promise<SessionRecord | null> => {
  const { data } = check(
    await db
      .from("sessions")
      .select("id, quiz_id, host_id, status, current_question, question_started_at")
      .eq("id", sessionId)
      .maybeSingle(),
    "load session",
  );
  return (data as SessionRecord | null) ?? null;
}

export const countQuestions = async(db: Db, quizId: string): Promise<number> => {
  const { count } = check(
    await db.from("questions").select("id", { count: "exact", head: true }).eq("quiz_id", quizId),
    "count questions",
  );
  return count ?? 0;
}

// `position` counts from 0 and matches sessions.current_question.
export const loadQuestion = async(db: Db, quizId: string, position: number): Promise<QuestionRecord | null> => {
  const { data } = check(
    await db
      .from("questions")
      .select("id, text, options, correct_index, time_limit_seconds")
      .eq("quiz_id", quizId)
      .eq("position", position)
      .maybeSingle(),
    "load question",
  );
  return (data as QuestionRecord | null) ?? null;
}

export const loadPlayer = async (db: Db, sessionId: string, userId: string): Promise<{ id: string } | null> => {
  const { data } = check(
    await db.from("players").select("id").eq("session_id", sessionId).eq("user_id", userId).limit(1).maybeSingle(),
    "load player",
  );
  return (data as { id: string } | null) ?? null;
}

export const loadLeaderboard = async(db: Db, sessionId: string): Promise<LeaderboardEntry[]> => {
  const { data } = check(
    await db.from("players").select("id, nickname, score").eq("session_id", sessionId),
    "load players",
  );
  const players = (data ?? []) as { id: string; nickname: string; score: number }[];
  return buildLeaderboard(players.map((p) => ({ playerId: p.id, nickname: p.nickname, score: p.score })));
}

export const loadResults = async(db: Db, sessionId: string, questionId: string): Promise<PlayerResult[]> => {
  const { data } = check(
    await db
      .from("answers")
      .select("player_id, is_correct, points")
      .eq("session_id", sessionId)
      .eq("question_id", questionId),
    "load answers",
  );
  const rows = (data ?? []) as { player_id: string; is_correct: boolean; points: number }[];
  return rows.map((r) => ({ playerId: r.player_id, isCorrect: r.is_correct, pointsEarned: r.points }));
}

// "Compare and set": only change the row if it is STILL in the state we loaded.
// If the host double-clicks, both requests loaded the same old state, but only
// the first UPDATE finds a match. The second changes 0 rows and returns false.
export const saveTransition = async(db: Db, current: SessionRecord, update: SessionUpdate): Promise<boolean> => {
  const { data } = check(
    await db
      .from("sessions")
      .update(update)
      .eq("id", current.id)
      .eq("status", current.status)
      .eq("current_question", current.current_question)
      .select("id"),
    "save session",
  );
  return (data?.length ?? 0) === 1;
};

// The option this player picked for one question, or null if they have not
// answered it. Used so a refreshed page still shows "answer locked in".
export const loadMyAnswer = async(
  db: Db,
  sessionId: string,
  playerId: string,
  questionId: string,
): Promise<{ selectedOption: number } | null> => {
  const { data } = check(
    await db
      .from("answers")
      .select("selected_option")
      .eq("session_id", sessionId)
      .eq("player_id", playerId)
      .eq("question_id", questionId)
      .limit(1)
      .maybeSingle(),
    "load my answer",
  );
  const row = data as { selected_option: number } | null;
  return row ? { selectedOption: row.selected_option } : null;
}