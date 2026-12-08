import { describe, expect, it } from "vitest";
import { getPlayerSnapshot } from "../snapshot";
import { IDS, createFakeDb, seed } from "./fake-db";

const STARTED = 1_000_000;
const NOW = STARTED + 4_000;
const ann = { sessionId: IDS.session, userId: "user-ann", now: NOW };

const open = { status: "question", current_question: 0, question_started_at: new Date(STARTED).toISOString() };
const revealed = { status: "reveal", current_question: 0, question_started_at: new Date(STARTED).toISOString() };

describe("getPlayerSnapshot", () => {
  it("lobby: lists who has joined, with no question and no leaderboard", async () => {
    const { db } = createFakeDb(seed());
    const result = await getPlayerSnapshot(db, ann);

    expect(result).toMatchObject({
      ok: true,
      data: {
        serverNow: NOW,
        phase: "lobby",
        questionCount: 2,
        lobbyPlayers: ["Ann", "Bo"],
        question: null,
        reveal: null,
        leaderboard: [],
        me: { playerId: IDS.playerAnn, nickname: "Ann" },
      },
    });
  });

  it("open question: sends the public question, hides my score and rank, and has no answer key", async () => {
    const { db } = createFakeDb(seed(open));
    const result = await getPlayerSnapshot(db, ann);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const snap = result.data;

    expect(snap.phase).toBe("question");
    expect(snap.question).toMatchObject({
      questionIndex: 0,
      questionCount: 2,
      startedAt: STARTED,
      question: { id: IDS.q1, options: ["Earth", "Mars", "Jupiter", "Venus"], timeLimitMs: 30_000 },
    });
    expect(snap.me).toEqual({ playerId: IDS.playerAnn, nickname: "Ann", score: null, rank: null });
    expect(snap.leaderboard).toEqual([]);
    expect(snap.reveal).toBeNull();
    expect(JSON.stringify(snap).toLowerCase()).not.toContain("correct");
  });

  it("open question: remembers which option I already picked (page refresh)", async () => {
    const tables = seed(open);
    tables.answers.push({
      session_id: IDS.session,
      player_id: IDS.playerAnn,
      question_id: IDS.q1,
      selected_option: 2,
    });
    // someone else's answer must not be mistaken for mine
    tables.answers.push({
      session_id: IDS.session,
      player_id: IDS.playerBo,
      question_id: IDS.q1,
      selected_option: 0,
    });
    const { db } = createFakeDb(tables);

    const ann_ = await getPlayerSnapshot(db, ann);
    const bo = await getPlayerSnapshot(db, { ...ann, userId: "user-bo" });
    expect(ann_.ok && ann_.data.selectedOption).toBe(2);
    expect(bo.ok && bo.data.selectedOption).toBe(0);

    const { db: fresh } = createFakeDb(seed(open));
    const none = await getPlayerSnapshot(fresh, ann);
    expect(none.ok && none.data.selectedOption).toBeNull();
  });

  it("reveal: gives the correct option, my own result and the leaderboard", async () => {
    const tables = seed(revealed);
    tables.answers.push(
      {
        session_id: IDS.session, player_id: IDS.playerAnn, question_id: IDS.q1,
        selected_option: 1, is_correct: true, points: 950,
      },
      {
        session_id: IDS.session, player_id: IDS.playerBo, question_id: IDS.q1,
        selected_option: 0, is_correct: false, points: 0,
      },
    );
    const { db } = createFakeDb(tables);

    const result = await getPlayerSnapshot(db, ann);
    expect(result).toMatchObject({
      ok: true,
      data: {
        phase: "reveal",
        reveal: {
          questionIndex: 0,
          questionText: "Which planet is known as the Red Planet?",
          options: ["Earth", "Mars", "Jupiter", "Venus"],
          correctOption: 1,
          selectedOption: 1,
          myResult: { isCorrect: true, pointsEarned: 950 },
        },
        me: { score: 950, rank: 1 },
        leaderboard: [
          { nickname: "Ann", score: 950, rank: 1 },
          { nickname: "Bo", score: 500, rank: 2 },
        ],
      },
    });
    // only MY result is sent, not everyone's
    if (result.ok) {
      expect(Object.keys(result.data.reveal ?? {}).sort()).toEqual([
        "correctOption", "myResult", "options", "questionIndex", "questionText", "selectedOption",
      ]);
    }
    // and Bo sees his own wrong pick, not Ann's
    const bo = await getPlayerSnapshot(db, { ...ann, userId: "user-bo" });
    expect(bo).toMatchObject({
      ok: true,
      data: { reveal: { selectedOption: 0, myResult: { isCorrect: false, pointsEarned: 0 } } },
    });
  });

  it("reveal: a player who did not answer has no result of their own", async () => {
    const { db } = createFakeDb(seed(revealed));
    const result = await getPlayerSnapshot(db, ann);
    expect(result).toMatchObject({
      ok: true,
      data: { reveal: { correctOption: 1, selectedOption: null, myResult: null } },
    });
  });

  it("ended: only the final leaderboard", async () => {
    const { db } = createFakeDb(seed({ status: "ended", current_question: 1 }));
    const result = await getPlayerSnapshot(db, { ...ann, userId: "user-bo" });
    expect(result).toMatchObject({
      ok: true,
      data: {
        phase: "ended",
        question: null,
        reveal: null,
        me: { nickname: "Bo", score: 500, rank: 2 },
        leaderboard: [{ nickname: "Ann" }, { nickname: "Bo" }],
      },
    });
  });

  it("rejects someone who is not a player in this game", async () => {
    const { db } = createFakeDb(seed(open));
    expect(await getPlayerSnapshot(db, { ...ann, userId: "stranger" })).toEqual({
      ok: false,
      status: 403,
      message: "You are not in this game",
    });
  });

  it("answers 404 for an unknown or malformed session id", async () => {
    const { db } = createFakeDb(seed());
    expect(await getPlayerSnapshot(db, { ...ann, sessionId: "nope" })).toMatchObject({ ok: false, status: 404 });
    expect(
      await getPlayerSnapshot(db, { ...ann, sessionId: "99999999-9999-4999-8999-999999999999" }),
    ).toMatchObject({ ok: false, status: 404 });
  });

  it("answers 500 if the open question's row is missing", async () => {
    const tables = seed(open);
    tables.questions = tables.questions.filter((q) => q.position !== 0);
    tables.questions.push({ ...tables.questions[0], id: "x", position: 5 });
    const { db } = createFakeDb(tables);
    expect(await getPlayerSnapshot(db, ann)).toMatchObject({ ok: false, status: 500 });
  });
});