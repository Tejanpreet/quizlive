import { describe, expect, it } from "vitest";
import { parseAnswerBody, submitAnswer } from "../player-actions";
import { IDS, createFakeDb, seed } from "./fake-db";

const STARTED = 1_000_000;
const open = { status: "question", current_question: 0, question_started_at: new Date(STARTED).toISOString() };
const answer = { userId: "user-ann", sessionId: IDS.session, questionIndex: 0, selectedOption: 1, now: STARTED + 3_000 };

describe("submitAnswer", () => {
  it("scores a correct answer from the server clock and saves it in one database call", async () => {
    const { db, rpcCalls } = createFakeDb(seed(open));
    const result = await submitAnswer(db, answer);

    expect(result).toEqual({ ok: true, data: { saved: true } });
    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0].name).toBe("submit_answer");
    expect(rpcCalls[0].args).toEqual({
      p_session_id: IDS.session,
      p_player_id: IDS.playerAnn,
      p_question_id: IDS.q1,
      p_question_index: 0,
      p_selected_option: 1, // "Mars", counting from 0
      p_is_correct: true,
      p_response_time_ms: 3_000,
      p_points: 950, // 1000 - 500 * (3 s / 30 s)
    });
  });

  it("does not tell the player whether they were right", async () => {
    const { db } = createFakeDb(seed(open));
    const result = await submitAnswer(db, answer);
    expect(JSON.stringify(result)).not.toMatch(/correct|points|score/i);
  });

  it("gives 0 points for a wrong answer", async () => {
    const { db, rpcCalls } = createFakeDb(seed(open));
    await submitAnswer(db, { ...answer, selectedOption: 0 });
    expect(rpcCalls[0].args).toMatchObject({ p_is_correct: false, p_points: 0 });
  });

  it("rejects a player who is not in this game", async () => {
    const { db, rpcCalls } = createFakeDb(seed(open));
    expect(await submitAnswer(db, { ...answer, userId: "stranger" })).toMatchObject({ ok: false, status: 403 });
    expect(rpcCalls).toHaveLength(0);
  });

  it("rejects an answer after the time limit plus grace", async () => {
    const { db, rpcCalls } = createFakeDb(seed(open));
    const late = STARTED + 30_000 + 501;
    expect(await submitAnswer(db, { ...answer, now: late })).toEqual({ ok: false, status: 409, message: "Time's up" });
    expect(rpcCalls).toHaveLength(0);
  });

  it("accepts an answer inside the grace period", async () => {
    const { db, rpcCalls } = createFakeDb(seed(open));
    const result = await submitAnswer(db, { ...answer, now: STARTED + 30_000 + 500 });
    expect(result.ok).toBe(true);
    expect(rpcCalls[0].args).toMatchObject({ p_response_time_ms: 30_000, p_points: 500 });
  });

  it.each([
    ["the game is in the lobby", { status: "lobby" }],
    ["the question was already closed", { status: "reveal" }],
    ["the game has ended", { status: "ended" }],
  ])("rejects an answer when %s", async (_label, override) => {
    const { db, rpcCalls } = createFakeDb(seed({ ...open, ...override }));
    expect(await submitAnswer(db, answer)).toMatchObject({ ok: false, status: 409 });
    expect(rpcCalls).toHaveLength(0);
  });

  it("rejects an answer meant for a different question than the open one", async () => {
    const { db, rpcCalls } = createFakeDb(seed({ ...open, current_question: 1 }));
    expect(await submitAnswer(db, { ...answer, questionIndex: 0 })).toMatchObject({ ok: false, status: 409 });
    expect(rpcCalls).toHaveLength(0);
  });

  it.each([-1, 4, 99])("rejects option %s as invalid, not as wrong", async (selectedOption) => {
    const { db, rpcCalls } = createFakeDb(seed(open));
    expect(await submitAnswer(db, { ...answer, selectedOption })).toMatchObject({ ok: false, status: 400 });
    expect(rpcCalls).toHaveLength(0);
  });

  it("rejects a question number that does not exist", async () => {
    const { db } = createFakeDb(seed(open));
    expect(await submitAnswer(db, { ...answer, questionIndex: 7 })).toMatchObject({ ok: false, status: 400 });
  });

  it("answers 409 when the database says it is a duplicate or already closed", async () => {
    const dup = createFakeDb(seed(open), "duplicate");
    expect(await submitAnswer(dup.db, answer)).toEqual({
      ok: false,
      status: 409,
      message: "You already answered this question",
    });
    const closed = createFakeDb(seed(open), "closed");
    expect(await submitAnswer(closed.db, answer)).toMatchObject({ ok: false, status: 409, message: "Time's up" });
  });
});

describe("parseAnswerBody", () => {
  const good = { sessionId: IDS.session, questionIndex: 2, selectedOption: 3 };

  it("accepts a well-formed body", () => {
    expect(parseAnswerBody(good)).toEqual({ ok: true, value: good });
  });

  it.each([
    ["null", null],
    ["a string", "hi"],
    ["a bad session id", { ...good, sessionId: "abc" }],
    ["a missing session id", { questionIndex: 0, selectedOption: 0 }],
    ["a negative question", { ...good, questionIndex: -1 }],
    ["a decimal question", { ...good, questionIndex: 1.5 }],
    ["a text option", { ...good, selectedOption: "2" }],
    ["a missing option", { sessionId: IDS.session, questionIndex: 0 }],
  ])("rejects %s", (_label, body) => {
    expect(parseAnswerBody(body).ok).toBe(false);
  });
});