import { randomUUID } from "node:crypto";
import { advanceSession, closeQuestion } from "./../../lib/live/host-actions";
import { parseAnswerBody, submitAnswer } from "./../../lib/live/player-actions";
import type { ServiceResult } from "./../../lib/live/result";
import { getPlayerSnapshot } from "./../../lib/live/snapshot";
import { createFakeDb, type Tables } from "./../../lib/live/tests/fake-db";
import type { Http } from "./core";

// A stand-in for the whole app, running inside the test process. It uses the REAL
// service code (advance, close, answers, state) on top of an in-memory database,
// plus small copies of P2's routes (quizzes, create session, join).
// It lets the load-test scenario run in milliseconds, with no Supabase and no network.
//
// The `actor.cookie` of a test bot is simply its user id.

type Row = Record<string, unknown>;

export interface BackendOptions {
  questions?: number;
  now?: () => number; // the server clock; tests can freeze or move it
  // Replace the database's submit_answer to inject a fault.
  rpc?: (tables: Tables, args: Row) => string;
}

export const OWNER = "host-1";
export const QUIZ = "quiz-1";

// What supabase/answers.sql does, in plain code.
export function submitAnswerRpc(tables: Tables, args: Row): string {
  const session = tables.sessions.find((s) => s.id === args.p_session_id);
  if (!session || session.status !== "question" || session.current_question !== args.p_question_index) return "closed";

  const duplicate = tables.answers.some(
    (a) => a.player_id === args.p_player_id && a.question_id === args.p_question_id,
  );
  if (duplicate) return "duplicate";

  tables.answers.push({
    session_id: args.p_session_id,
    player_id: args.p_player_id,
    question_id: args.p_question_id,
    selected_option: args.p_selected_option,
    is_correct: args.p_is_correct,
    response_time_ms: args.p_response_time_ms,
    points: args.p_points,
  });
  const player = tables.players.find((p) => p.id === args.p_player_id);
  if (player) player.score = (player.score as number) + (args.p_points as number);
  return "saved";
}

export function createBackend(options: BackendOptions = {}) {
  const questionTotal = options.questions ?? 3;
  const now = options.now ?? Date.now;

  const tables: Tables = {
    quizzes: [{ id: QUIZ, owner_id: OWNER, title: "Load test quiz", created_at: "2026-12-01" }],
    questions: Array.from({ length: questionTotal }, (_, i) => ({
      id: `q-${i + 1}`,
      quiz_id: QUIZ,
      position: i,
      text: `Question ${i + 1}?`,
      options: ["A", "B", "C", "D"],
      correct_index: (i % 4) + 1, // 1-based, like the real table
      time_limit_seconds: 30,
    })),
    sessions: [],
    players: [],
    answers: [],
  };

  const { db } = createFakeDb(tables, (args) => (options.rpc ?? submitAnswerRpc)(tables, args));

  const ok = (data: unknown, status = 200) => ({ status, json: { data } });
  const fail = (message: string, status: number) => ({ status, json: { error: message } });
  const fromService = <T>(result: ServiceResult<T>) => (result.ok ? ok(result.data) : fail(result.message, result.status));

  async function route(userId: string, method: string, path: string, body: unknown) {
    if (method === "GET" && path === "/api/quizzes") {
      return ok(tables.quizzes.filter((q) => q.owner_id === userId));
    }

    const quiz = path.match(/^\/api\/quizzes\/([^/]+)$/);
    if (method === "GET" && quiz) {
      const found = tables.quizzes.find((q) => q.id === quiz[1] && q.owner_id === userId);
      if (!found) return fail("Not found", 404);
      return ok({ ...found, questions: tables.questions.filter((q) => q.quiz_id === found.id) });
    }

    if (method === "POST" && path === "/api/sessions") {
      const quizId = (body as { quiz_id?: string }).quiz_id;
      if (!tables.quizzes.some((q) => q.id === quizId && q.owner_id === userId)) return fail("Quiz not found", 404);
      const session = {
        id: randomUUID(),
        quiz_id: quizId,
        host_id: userId,
        join_code: randomUUID().slice(0, 6).toUpperCase(),
        status: "lobby",
        current_question: 0,
        question_started_at: null,
      };
      tables.sessions.push(session);
      return ok(session, 201);
    }

    // P2's join route, in short.
    if (method === "POST" && path === "/api/sessions/join") {
      const { code, nickname } = body as { code: string; nickname: string };
      const session = tables.sessions.find((s) => s.join_code === code);
      if (!session) return fail("Invalid code", 404);
      if (session.status !== "lobby") return fail("This game has already started", 409);
      const here = tables.players.filter((p) => p.session_id === session.id);
      if (here.length >= 20) return fail("This game is full", 409);
      if (here.some((p) => p.nickname === nickname)) return fail("That nickname is taken", 409);
      const player = { id: randomUUID(), session_id: session.id, user_id: userId, nickname, score: 0 };
      tables.players.push(player);
      return ok({ player, session_id: session.id }, 201);
    }

    const live = path.match(/^\/api\/sessions\/([^/]+)\/(advance|close|state)$/);
    if (live) {
      const [, sessionId, action] = live;
      if (method === "POST" && action === "advance") return fromService(await advanceSession(db, { sessionId, hostId: userId, now: now() }));
      if (method === "POST" && action === "close") return fromService(await closeQuestion(db, { sessionId, hostId: userId, now: now() }));
      if (method === "GET" && action === "state") return fromService(await getPlayerSnapshot(db, { sessionId, userId, now: now() }));
    }

    if (method === "POST" && path === "/api/answers") {
      const parsed = parseAnswerBody(body);
      if (!parsed.ok) return fail(parsed.message, 400);
      return fromService(await submitAnswer(db, { ...parsed.value, userId, now: now() }));
    }

    return fail(`No route for ${method} ${path}`, 404);
  }

  const http: Http = async (actor, method, path, body) => {
    const startedAt = Date.now();
    const timer = performance.now();
    const { status, json } = await route(actor.cookie, method, path, body);
    return { status, body: json, ms: performance.now() - timer, startedAt };
  };

  return { http, tables };
}

// Same pseudo-random numbers every run, so a failing test fails the same way each time.
export function seededRandom(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}