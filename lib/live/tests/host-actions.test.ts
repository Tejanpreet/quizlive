import { describe, expect, it } from "vitest";
import { advanceSession, closeQuestion } from "../host-actions";
import { IDS, createFakeDb, seed } from "./fake-db";

const input = { sessionId: IDS.session, hostId: IDS.host, now: 1_000_000 };
const sessionRow = (tables: ReturnType<typeof seed>) => tables.sessions[0];

describe("advanceSession", () => {
  it("starts the game: saves the question, stamps the server time, broadcasts without the answer key", async () => {
    const { db, tables, sent } = createFakeDb(seed());

    const result = await advanceSession(db, input);

    expect(result).toEqual({
      ok: true,
      data: { state: { phase: "question", questionCount: 2, questionIndex: 0, startedAt: 1_000_000 } },
    });
    expect(sessionRow(tables)).toMatchObject({
      status: "question",
      current_question: 0,
      question_started_at: new Date(1_000_000).toISOString(),
    });

    expect(sent).toHaveLength(1);
    expect(sent[0].topic).toBe(`session:${IDS.session}`);
    expect(sent[0].event).toBe("question");
    expect(sent[0].payload).toMatchObject({
      questionIndex: 0,
      questionCount: 2,
      startedAt: 1_000_000,
      question: { id: IDS.q1, options: ["Earth", "Mars", "Jupiter", "Venus"], timeLimitMs: 30_000 },
    });
    const wire = JSON.stringify(sent[0].payload).toLowerCase();
    expect(wire).not.toContain("correct"); // the answer key never leaves the server
  });

  it("rejects anyone who is not the host and changes nothing", async () => {
    const { db, tables, sent } = createFakeDb(seed());
    const result = await advanceSession(db, { ...input, hostId: "someone-else" });
    expect(result).toEqual({ ok: false, status: 403, message: "Only the host can do this" });
    expect(sessionRow(tables).status).toBe("lobby");
    expect(sent).toHaveLength(0);
  });

  it("answers 404 for an unknown or malformed session id", async () => {
    const { db } = createFakeDb(seed());
    expect(await advanceSession(db, { ...input, sessionId: "not-a-uuid" })).toMatchObject({ ok: false, status: 404 });
    expect(await advanceSession(db, { ...input, sessionId: "99999999-9999-4999-8999-999999999999" })).toMatchObject({
      ok: false,
      status: 404,
    });
  });

  it("refuses to advance while a question is still open", async () => {
    const { db, sent } = createFakeDb(seed({ status: "question", question_started_at: new Date(0).toISOString() }));
    expect(await advanceSession(db, input)).toMatchObject({ ok: false, status: 409 });
    expect(sent).toHaveLength(0);
  });

  it("a double click advances once: one succeeds, one gets 409, one broadcast", async () => {
    const { db, sent } = createFakeDb(seed());
    const [a, b] = await Promise.all([advanceSession(db, input), advanceSession(db, input)]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    const loser = a.ok ? b : a;
    expect(loser).toMatchObject({ ok: false, status: 409 });
    expect(sent).toHaveLength(1);
  });

  it("moves on to the next question after a reveal", async () => {
    const { db, tables, sent } = createFakeDb(seed({ status: "reveal", current_question: 0 }));
    const result = await advanceSession(db, { ...input, now: 2_000_000 });
    expect(result).toMatchObject({ ok: true, data: { state: { phase: "question", questionIndex: 1 } } });
    expect(sessionRow(tables)).toMatchObject({ status: "question", current_question: 1 });
    expect(sent[0].payload).toMatchObject({ questionIndex: 1, question: { id: IDS.q2 } });
  });

  it("ends the game after the last reveal and broadcasts the final leaderboard", async () => {
    const { db, tables, sent } = createFakeDb(seed({ status: "reveal", current_question: 1 }));
    const result = await advanceSession(db, input);
    expect(result).toMatchObject({ ok: true, data: { state: { phase: "ended" } } });
    expect(sessionRow(tables).status).toBe("ended");
    expect(sent).toHaveLength(1);
    expect(sent[0].event).toBe("ended");
    expect(sent[0].payload).toMatchObject({
      leaderboard: [
        { nickname: "Ann", score: 950, rank: 1 },
        { nickname: "Bo", score: 500, rank: 2 },
      ],
    });
  });

  it("does not change the game if the next question is missing", async () => {
    const tables = seed();
    tables.questions = tables.questions.filter((q) => q.position !== 0);
    tables.questions.push({ ...tables.questions[0], id: "x", position: 5 }); // count is 2, but position 0 is gone
    const { db, sent } = createFakeDb(tables);
    expect(await advanceSession(db, input)).toMatchObject({ ok: false, status: 500 });
    expect(sessionRow(tables).status).toBe("lobby");
    expect(sent).toHaveLength(0);
  });

  it("refuses a quiz with no questions", async () => {
    const tables = seed();
    tables.questions = [];
    const { db } = createFakeDb(tables);
    expect(await advanceSession(db, input)).toMatchObject({ ok: false, status: 409 });
  });
});

describe("closeQuestion", () => {
  const open = { status: "question", current_question: 0, question_started_at: new Date(0).toISOString() };

  it("reveals the answer with each player's result and the leaderboard", async () => {
    const tables = seed(open);
    tables.answers.push(
      { player_id: IDS.playerAnn, session_id: IDS.session, question_id: IDS.q1, is_correct: true, points: 950 },
      { player_id: IDS.playerBo, session_id: IDS.session, question_id: IDS.q1, is_correct: false, points: 0 },
      // an answer to a different question must not appear
      { player_id: IDS.playerAnn, session_id: IDS.session, question_id: IDS.q2, is_correct: true, points: 800 },
    );
    const { db, sent } = createFakeDb(tables);

    const result = await closeQuestion(db, input);

    expect(result.ok).toBe(true);
    expect(sessionRow(tables).status).toBe("reveal");
    expect(sent).toHaveLength(1);
    expect(sent[0].event).toBe("reveal");
    expect(sent[0].payload).toEqual({
      questionIndex: 0,
      correctOption: 1, // database says 2 (1-based) -> option index 1 -> "Mars"
      results: [
        { playerId: IDS.playerAnn, isCorrect: true, pointsEarned: 950 },
        { playerId: IDS.playerBo, isCorrect: false, pointsEarned: 0 },
      ],
      leaderboard: [
        { playerId: IDS.playerAnn, nickname: "Ann", score: 950, rank: 1 },
        { playerId: IDS.playerBo, nickname: "Bo", score: 500, rank: 2 },
      ],
    });
  });

  it("goes to a reveal even for the last question (the next advance ends the game)", async () => {
    const { db, tables } = createFakeDb(seed({ ...open, current_question: 1 }));
    const result = await closeQuestion(db, input);
    expect(result).toMatchObject({ ok: true, data: { state: { phase: "reveal", questionIndex: 1 } } });
    expect(sessionRow(tables).status).toBe("reveal");
  });

  it("rejects anyone who is not the host", async () => {
    const { db, tables, sent } = createFakeDb(seed(open));
    expect(await closeQuestion(db, { ...input, hostId: "someone-else" })).toMatchObject({ ok: false, status: 403 });
    expect(sessionRow(tables).status).toBe("question");
    expect(sent).toHaveLength(0);
  });

  it("refuses when no question is open", async () => {
    const { db, sent } = createFakeDb(seed()); // lobby
    expect(await closeQuestion(db, input)).toMatchObject({ ok: false, status: 409 });
    expect(sent).toHaveLength(0);
  });

  it("a double close reveals once: one succeeds, one gets 409, one broadcast", async () => {
    const { db, sent } = createFakeDb(seed(open));
    const [a, b] = await Promise.all([closeQuestion(db, input), closeQuestion(db, input)]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect(sent).toHaveLength(1);
  });
});