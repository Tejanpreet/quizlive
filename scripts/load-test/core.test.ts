import { describe, expect, it } from "vitest";
import { formatReport, percentile, pick, runLoadTest, summarize, type Actor, type Http, type LoadTestReport } from "./core";
import { OWNER, createBackend, seededRandom, submitAnswerRpc } from "./backend";

const host: Actor = { name: "host", cookie: OWNER };
const makePlayers = (n: number): Actor[] =>
  Array.from({ length: n }, (_, i) => ({ name: `Bot${String(i + 1).padStart(2, "0")}`, cookie: `user-${i + 1}` }));

const failedNames = (report: LoadTestReport) => report.checks.filter((c) => !c.ok).map((c) => c.name);

describe("a full game with 20 players", () => {
  it("passes, and the database agrees with what the script concluded", async () => {
    const { http, tables } = createBackend({ questions: 3 });
    const report = await runLoadTest({ http, host, players: makePlayers(20), random: seededRandom(1) });

    expect(failedNames(report)).toEqual([]);
    expect(report.passed).toBe(true);
    expect(report.players).toBe(20);
    expect(report.rounds).toBe(3);

    // Checked straight in the tables, not through the script's own accounting:
    // 20 players x 3 questions = exactly 60 answers, no duplicates.
    expect(tables.answers).toHaveLength(60);
    const pairs = new Set(tables.answers.map((a) => `${a.player_id}|${a.question_id}`));
    expect(pairs.size).toBe(60);

    // Each player's score is exactly the sum of the points saved for them.
    for (const player of tables.players) {
      const earned = tables.answers.filter((a) => a.player_id === player.id).reduce((sum, a) => sum + (a.points as number), 0);
      expect(player.score).toBe(earned);
    }
    expect(tables.sessions[0].status).toBe("ended");
  });

  it("records timings for every step", async () => {
    const { http } = createBackend({ questions: 2 });
    const report = await runLoadTest({ http, host, players: makePlayers(20), random: seededRandom(2) });
    expect(Object.keys(report.timings).sort()).toEqual(["advance", "answer", "close", "join", "setup", "state"]);
    expect(report.timings.join.count).toBe(20);
    expect(report.timings.advance.count).toBe(3); // 2 questions + the final advance that ends the game
    expect(report.timings.close.count).toBe(2);
  });

  it("still passes when the answers are spread out instead of simultaneous", async () => {
    const { http } = createBackend({ questions: 2 });
    const report = await runLoadTest({
      http,
      host,
      players: makePlayers(15),
      answerSpreadMs: 200,
      random: seededRandom(3),
      sleep: async () => {}, // no real waiting in a test
    });
    expect(failedNames(report)).toEqual([]);
  });

  it("can play a limited number of questions with a single player", async () => {
    const { http, tables } = createBackend({ questions: 4 });
    const report = await runLoadTest({ http, host, players: makePlayers(1), maxQuestions: 2, doubleTaps: 1, random: seededRandom(4) });
    expect(failedNames(report)).toEqual([]);
    expect(report.rounds).toBe(2);
    expect(tables.answers).toHaveLength(2);
    expect(tables.sessions[0].status).toBe("reveal"); // stopped early, not ended
  });
});

describe("the late-answer test", () => {
  it("waits out the time limit, gets a rejection, and stores no answer for the late player", async () => {
    const clock = { t: Date.now() };
    const { http, tables } = createBackend({ questions: 1, now: () => clock.t });
    const waited: number[] = [];

    const report = await runLoadTest({
      http,
      host,
      players: makePlayers(5),
      testLateAnswer: true,
      random: seededRandom(5),
      sleep: async (ms) => {
        waited.push(ms);
        clock.t += ms; // time passes for the fake server too
      },
    });

    expect(failedNames(report)).toEqual([]);
    expect(report.checks.some((c) => c.name.includes("after the time limit is rejected") && c.ok)).toBe(true);
    expect(waited[0]).toBeGreaterThan(30_000); // limit (30 s) + grace + margin
    expect(tables.answers).toHaveLength(4); // 5 players, the late one never saved
  });
});

// The script is only worth running if it can FAIL. Each test below breaks the app
// in one specific way and expects the script to notice.
describe("the script catches a broken app", () => {
  it("answer key leaking to players", async () => {
    const { http: real } = createBackend({ questions: 1 });
    const leaky: Http = async (actor, method, path, body) => {
      const result = await real(actor, method, path, body);
      const question = pick(result.body, "data", "question", "question");
      if (typeof question === "object" && question !== null) (question as Record<string, unknown>).correctOption = 1;
      return result;
    };
    const report = await runLoadTest({ http: leaky, host, players: makePlayers(5), random: seededRandom(6) });
    expect(report.passed).toBe(false);
    expect(failedNames(report)).toContain("question 1: all players got the question without the answer key");
  });

  it("a double tap that is saved twice", async () => {
    const { http } = createBackend({
      questions: 1,
      rpc: (tables, args) => {
        // forgets the duplicate check
        tables.answers.push({ player_id: args.p_player_id, question_id: args.p_question_id, session_id: args.p_session_id, selected_option: args.p_selected_option, is_correct: args.p_is_correct, points: args.p_points });
        return "saved";
      },
    });
    const report = await runLoadTest({ http, host, players: makePlayers(5), random: seededRandom(7) });
    expect(report.passed).toBe(false);
    expect(failedNames(report).some((n) => n.includes("double-taps were each saved exactly once"))).toBe(true);
  });

  it("scores that do not add up", async () => {
    const { http } = createBackend({
      questions: 1,
      rpc: (tables, args) => {
        const result = submitAnswerRpc(tables, args);
        const player = tables.players.find((p) => p.id === args.p_player_id);
        if (result === "saved" && player) player.score = (player.score as number) + 1; // one point too many
        return result;
      },
    });
    const report = await runLoadTest({ http, host, players: makePlayers(5), random: seededRandom(8) });
    expect(report.passed).toBe(false);
    expect(failedNames(report).some((n) => n.includes("every total adds up"))).toBe(true);
  });

  it("a late answer that is accepted", async () => {
    const frozen = Date.now();
    const { http } = createBackend({ questions: 1, now: () => frozen }); // the server clock never moves
    const report = await runLoadTest({
      http,
      host,
      players: makePlayers(5),
      testLateAnswer: true,
      random: seededRandom(9),
      sleep: async () => {},
    });
    expect(report.passed).toBe(false);
    expect(failedNames(report)).toContain("question 1: an answer after the time limit is rejected");
  });

  it("server errors", async () => {
    const { http: real } = createBackend({ questions: 1 });
    const flaky: Http = async (actor, method, path, body) => {
      const result = await real(actor, method, path, body);
      return path === "/api/answers" && actor.cookie === "user-2" ? { ...result, status: 500 } : result;
    };
    const report = await runLoadTest({ http: flaky, host, players: makePlayers(5), random: seededRandom(10) });
    expect(report.passed).toBe(false);
    expect(failedNames(report)).toContain("no server errors or unreachable calls");
  });

  it("slow answers", async () => {
    const { http: real } = createBackend({ questions: 1 });
    const slow: Http = async (...args) => ({ ...(await real(...args)), ms: 5_000 });
    const report = await runLoadTest({ http: slow, host, players: makePlayers(5), random: seededRandom(11), maxAnswerP95Ms: 3000 });
    expect(failedNames(report).some((n) => n.startsWith("answers: 95% finished within"))).toBe(true);
  });

  it("stops early, with a clear reason, when the host has no quiz", async () => {
    const { http } = createBackend({ questions: 1 });
    const report = await runLoadTest({ http, host: { name: "host", cookie: "someone-else" }, players: makePlayers(3) });
    expect(report.passed).toBe(false);
    expect(failedNames(report)).toContain("host has a quiz to play");
    expect(report.checks.some((c) => c.name.includes("players joined"))).toBe(false); // never got that far
  });

  it("more than 20 players (the game is full)", async () => {
    const { http } = createBackend({ questions: 1 });
    const report = await runLoadTest({ http, host, players: makePlayers(21), random: seededRandom(12) });
    expect(report.passed).toBe(false);
    expect(failedNames(report)).toContain("all 21 players joined");
  });
});

describe("percentile and summarize", () => {
  const samples = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

  it("finds the value that p% of samples are at or below", () => {
    expect(percentile(samples, 50)).toBe(50);
    expect(percentile(samples, 95)).toBe(100);
    expect(percentile(samples, 10)).toBe(10);
    expect(percentile([7], 95)).toBe(7);
    expect(percentile([], 95)).toBe(0);
  });

  it("does not depend on the order of the samples", () => {
    expect(percentile([...samples].reverse(), 50)).toBe(50);
  });

  it("summarizes count, p50, p95 and max", () => {
    expect(summarize(samples)).toEqual({ count: 10, p50: 50, p95: 100, max: 100 });
    expect(summarize([])).toEqual({ count: 0, p50: 0, p95: 0, max: 0 });
  });
});

describe("formatReport", () => {
  it("shows the verdict and lists failures", () => {
    const text = formatReport({
      passed: false,
      players: 20,
      rounds: 1,
      durationMs: 1500,
      checks: [
        { name: "good thing", ok: true },
        { name: "bad thing", ok: false, detail: "3 failed" },
      ],
      timings: { answer: { count: 20, p50: 80, p95: 200, max: 250 } },
    });
    expect(text).toContain("RESULT: FAIL");
    expect(text).toContain("FAIL  bad thing (3 failed)");
    expect(text).toContain("1/2 checks passed");
    expect(text).toContain("answer");
  });
});