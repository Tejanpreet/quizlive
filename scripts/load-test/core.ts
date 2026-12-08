import { ANSWER_GRACE_MS } from "../../lib/game/answers";
import { MAX_POINTS, MIN_CORRECT_POINTS } from "../../lib/game/scoring";

// The load test itself: plays a whole game with N simulated players and checks
// the result against the "done when" rules of WP14:
//   - N players answering in the same second are each saved exactly once
//   - scores are correct
//   - a late answer is rejected
//   - players see the leaderboard right after each question
//
// This file knows nothing about cookies or fetch. It talks to the app through
// the `Http` function it is given, so the same code runs against a real server
// (cli.mts) and against an in-process fake (the tests).

// "Who is calling". The http layer decides what `cookie` means.
export interface Actor {
  name: string; // also used as the player's nickname
  cookie: string;
}

export interface HttpResult {
  status: number; // 0 = the server could not be reached
  body: unknown; // parsed JSON: { data } on success, { error } on failure
  ms: number; // how long the call took
  startedAt: number; // Date.now() when the request was sent
}

export type Http = (actor: Actor, method: "GET" | "POST", path: string, body?: unknown) => Promise<HttpResult>;

export interface LoadTestConfig {
  http: Http;
  host: Actor;
  players: Actor[]; // already signed in
  quizId?: string; // default: the host's newest quiz
  maxQuestions?: number; // default: every question in the quiz
  answerSpreadMs?: number; // 0 (default) = everybody taps at the same instant
  doubleTaps?: number; // how many players tap twice at once (default 3)
  testLateAnswer?: boolean; // wait out question 1's time limit (30 s+) and check a late tap is rejected
  maxAnswerP95Ms?: number; // default 3000
  random?: () => number;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
}

export interface Check {
  name: string;
  ok: boolean;
  detail?: string;
}

export interface TimingSummary {
  count: number;
  p50: number;
  p95: number;
  max: number;
}

export interface LoadTestReport {
  passed: boolean;
  players: number;
  rounds: number;
  durationMs: number;
  checks: Check[];
  timings: Record<string, TimingSummary>;
}

// ---------- small helpers ----------

// Nearest-rank percentile: the value that p% of the samples are at or below.
export const percentile = (samples: number[], p: number): number => {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank - 1))];
}

export const summarize = (samples: number[]): TimingSummary => {
  return {
    count: samples.length,
    p50: Math.round(percentile(samples, 50)),
    p95: Math.round(percentile(samples, 95)),
    max: Math.round(Math.max(0, ...samples)),
  };
}

// pick(body, "data", "state", "phase") -> body.data.state.phase, or undefined if any step is missing.
export const pick = (value: unknown, ...path: string[]): unknown => {
  let current = value;
  for (const key of path) {
    if (typeof current !== "object" || current === null) return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const asNumber = (value: unknown): number | undefined => (typeof value === "number" ? value : undefined);
const errorOf = (r: HttpResult) => String(pick(r.body, "error") ?? `status ${r.status}`);

// Stops the run when something basic fails (no point answering questions in a game that never started).
class Abort extends Error {}

// ---------- the scenario ----------

export  const runLoadTest = async (cfg: LoadTestConfig): Promise<LoadTestReport> => {
  const { http, host, players } = cfg;
  const random = cfg.random ?? Math.random;
  const sleep = cfg.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const log = cfg.log ?? (() => {});
  const N = players.length;
  const startedRun = Date.now();

  const checks: Check[] = [];
  const timings = new Map<string, number[]>();
  let serverErrors = 0;

  const check = (name: string, ok: boolean, detail?: string) => {
    checks.push({ name, ok, detail: ok ? undefined : detail });
    log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : ` (${detail})`}`);
    return ok;
  };
  const must = (name: string, ok: boolean, detail?: string) => {
    if (!check(name, ok, detail)) throw new Abort(name);
  };

  // One HTTP call, timed and filed under a label for the report.
  const call = async (label: string, actor: Actor, method: "GET" | "POST", path: string, body?: unknown) => {
    const result = await http(actor, method, path, body);
    const list = timings.get(label) ?? [];
    list.push(result.ms);
    timings.set(label, list);
    if (result.status === 0 || result.status >= 500) serverErrors++;
    return result;
  };

  let rounds = 0;

  try {
    // 1. The quiz to play.
    let quizId = cfg.quizId;
    if (!quizId) {
      const list = await call("setup", host, "GET", "/api/quizzes");
      const first = asArray(pick(list.body, "data"))[0];
      quizId = pick(first, "id") as string | undefined;
      must("host has a quiz to play", typeof quizId === "string", list.status === 200 ? "the host owns no quizzes" : errorOf(list));
    }
    const quiz = await call("setup", host, "GET", `/api/quizzes/${quizId}`);
    const questionCount = asArray(pick(quiz.body, "data", "questions")).length;
    must("the quiz has questions", quiz.status === 200 && questionCount >= 1, errorOf(quiz));
    rounds = Math.min(questionCount, cfg.maxQuestions ?? questionCount);
    log(`Playing ${rounds} of ${questionCount} question(s) with ${N} players`);

    // 2. A new game.
    const created = await call("setup", host, "POST", "/api/sessions", { quiz_id: quizId });
    const sessionId = pick(created.body, "data", "id") as string | undefined;
    const joinCode = pick(created.body, "data", "join_code") as string | undefined;
    must("host created a game", created.status === 201 && !!sessionId && !!joinCode, errorOf(created));

    const statePath = `/api/sessions/${sessionId}/state`;
    const getStates = () => Promise.all(players.map((p) => call("state", p, "GET", statePath)));

    // 3. Everyone joins at once.
    const joins = await Promise.all(
      players.map((p) => call("join", p, "POST", "/api/sessions/join", { code: joinCode, nickname: p.name })),
    );
    const failedJoin = joins.find((r) => r.status !== 201);
    must(`all ${N} players joined`, !failedJoin, failedJoin ? errorOf(failedJoin) : undefined);
    const playerIds = new Map<string, string>(); // actor name -> player id
    players.forEach((p, i) => playerIds.set(p.name, String(pick(joins[i].body, "data", "player", "id"))));

    // 4. The lobby shows everybody.
    const lobby = await getStates();
    check(
      `every player sees all ${N} players in the lobby`,
      lobby.every((r) => r.status === 200 && pick(r.body, "data", "phase") === "lobby" && asArray(pick(r.body, "data", "lobbyPlayers")).length === N),
      `${lobby.filter((r) => r.status !== 200).length} failed`,
    );

    // 5. The questions.
    const totals = new Map<string, number>(); // player id -> points we expect them to have
    const picked = new Map<string, number>(); // actor name -> the option they tapped, this question

    for (let q = 0; q < rounds; q++) {
      const label = `question ${q + 1}`;

      const advance = await call("advance", host, "POST", `/api/sessions/${sessionId}/advance`);
      must(
        `${label}: host opened it`,
        advance.status === 200 &&
          pick(advance.body, "data", "state", "phase") === "question" &&
          pick(advance.body, "data", "state", "questionIndex") === q,
        errorOf(advance),
      );

      // Players load the question. The answer key must never be in what they receive.
      const open = await getStates();
      const stateReceivedAt = performance.now();
      check(
        `${label}: all players got the question without the answer key`,
        open.every(
          (r) =>
            r.status === 200 &&
            pick(r.body, "data", "phase") === "question" &&
            asArray(pick(r.body, "data", "question", "question", "options")).length === 4 &&
            pick(r.body, "data", "me", "score") === null &&
            !JSON.stringify(r.body).toLowerCase().includes("correct"),
        ),
        `${open.filter((r) => r.status !== 200).length} failed`,
      );

      // The burst. In round 1 with testLateAnswer, the last player holds back to be late.
      const latePlayer = cfg.testLateAnswer && q === 0 ? players[N - 1] : undefined;
      const answering = players.filter((p) => p !== latePlayer);
      const doubleTappers = new Set(answering.slice(0, cfg.doubleTaps ?? 3).map((p) => p.name));
      const tap = (p: Actor, option: number) =>
        call("answer", p, "POST", "/api/answers", { sessionId, questionIndex: q, selectedOption: option });

      picked.clear();
      const outcomes = await Promise.all(
        answering.map(async (p) => {
          if (cfg.answerSpreadMs) await sleep(random() * cfg.answerSpreadMs);
          const option = Math.floor(random() * 4);
          picked.set(p.name, option);
          const taps = doubleTappers.has(p.name) ? await Promise.all([tap(p, option), tap(p, option)]) : [await tap(p, option)];
          return { p, taps };
        }),
      );

      const saves = (taps: HttpResult[]) => taps.filter((r) => r.status === 200).length;
      const singles = outcomes.filter((o) => !doubleTappers.has(o.p.name));
      const doubles = outcomes.filter((o) => doubleTappers.has(o.p.name));
      check(
        `${label}: each of ${singles.length} players' answers was saved`,
        singles.every((o) => saves(o.taps) === 1),
        singles.filter((o) => saves(o.taps) !== 1).map((o) => `${o.p.name}: ${errorOf(o.taps[0])}`).slice(0, 3).join("; "),
      );
      if (doubles.length > 0) {
        check(
          `${label}: ${doubles.length} double-taps were each saved exactly once`,
          doubles.every((o) => saves(o.taps) === 1 && o.taps.some((r) => r.status === 409)),
          doubles.map((o) => o.taps.map((r) => r.status).join("/")).join(" "),
        );
      }
      if (!cfg.answerSpreadMs) {
        const starts = outcomes.flatMap((o) => o.taps.map((r) => r.startedAt));
        const windowMs = Math.max(...starts) - Math.min(...starts);
        check(`${label}: all requests were sent within one second`, windowMs <= 1000, `${windowMs} ms apart`);
      }

      // A page refresh must remember what each player tapped, and still hide the score.
      const after = await getStates();
      check(
        `${label}: a refresh remembers each player's pick`,
        after.every((r, i) => {
          const wanted = picked.get(players[i].name);
          return r.status === 200 && pick(r.body, "data", "selectedOption") === (wanted ?? null) && pick(r.body, "data", "me", "score") === null;
        }),
      );

      // Late answer (opt-in): wait for the real time limit to pass, then tap.
      if (latePlayer) {
        const limitMs = asNumber(pick(open[0].body, "data", "question", "question", "timeLimitMs")) ?? 30_000;
        const startedAt = asNumber(pick(open[0].body, "data", "question", "startedAt")) ?? 0;
        const serverNow = asNumber(pick(open[0].body, "data", "serverNow")) ?? 0;
        const serverNowEstimate = serverNow + (performance.now() - stateReceivedAt);
        const waitMs = Math.max(0, startedAt + limitMs + ANSWER_GRACE_MS + 300 - serverNowEstimate);
        log(`Waiting ${Math.ceil(waitMs / 1000)} s so one answer is late...`);
        await sleep(waitMs);
        const late = await tap(latePlayer, 0);
        check(`${label}: an answer after the time limit is rejected`, late.status === 409, `status ${late.status}`);
      }

      // The host closes the question. Everything below reads that one response.
      const close = await call("close", host, "POST", `/api/sessions/${sessionId}/close`);
      must(`${label}: host closed it`, close.status === 200, errorOf(close));
      const reveal = pick(close.body, "data", "reveal");
      const results = asArray(pick(reveal, "results"));
      const leaderboard = asArray(pick(reveal, "leaderboard"));
      const correctOption = asNumber(pick(reveal, "correctOption"));

      check(`${label}: exactly ${answering.length} answers were stored`, results.length === answering.length, `${results.length} stored`);

      const badResults = answering.filter((p) => {
        const mine = results.find((r) => pick(r, "playerId") === playerIds.get(p.name));
        const isCorrect = pick(mine, "isCorrect");
        const points = asNumber(pick(mine, "pointsEarned"));
        if (!mine || points === undefined) return true;
        if (isCorrect !== (picked.get(p.name) === correctOption)) return true;
        return isCorrect ? points < MIN_CORRECT_POINTS || points > MAX_POINTS : points !== 0;
      });
      check(
        `${label}: every result is right (correct/wrong matches the tap, points in range)`,
        badResults.length === 0,
        badResults.map((p) => p.name).slice(0, 5).join(", "),
      );

      for (const r of results) {
        const id = String(pick(r, "playerId"));
        totals.set(id, (totals.get(id) ?? 0) + (asNumber(pick(r, "pointsEarned")) ?? 0));
      }
      check(
        `${label}: the leaderboard has all ${N} players and every total adds up`,
        leaderboard.length === N &&
          leaderboard.every((e) => pick(e, "score") === (totals.get(String(pick(e, "playerId"))) ?? 0)),
      );

      // An answer after the close is rejected, and does not change anything.
      const afterClose = await tap(players[0], 1);
      check(`${label}: an answer after the host closed it is rejected`, afterClose.status === 409, `status ${afterClose.status}`);

      // Everybody sees the reveal and the leaderboard straight away.
      const revealed = await getStates();
      check(
        `${label}: every player sees the answer and the leaderboard right after`,
        revealed.every(
          (r) =>
            r.status === 200 &&
            pick(r.body, "data", "phase") === "reveal" &&
            asNumber(pick(r.body, "data", "reveal", "correctOption")) === correctOption &&
            asArray(pick(r.body, "data", "leaderboard")).length === N,
        ),
        `${revealed.filter((r) => r.status !== 200).length} failed`,
      );
    }

    // 6. The game ends (only when every question was played; stopping early has no "end" route yet).
    if (rounds === questionCount) {
      const end = await call("advance", host, "POST", `/api/sessions/${sessionId}/advance`);
      must("host ended the game", end.status === 200 && pick(end.body, "data", "state", "phase") === "ended", errorOf(end));

      const finals = await getStates();
      check(
        "every player sees the final leaderboard with the right total",
        finals.every((r, i) => {
          const id = playerIds.get(players[i].name);
          return (
            r.status === 200 &&
            pick(r.body, "data", "phase") === "ended" &&
            asArray(pick(r.body, "data", "leaderboard")).length === N &&
            pick(r.body, "data", "me", "score") === (totals.get(id ?? "") ?? 0)
          );
        }),
      );
    }
  } catch (error) {
    if (!(error instanceof Abort)) check("the run finished without crashing", false, String(error));
  }

  // Overall health.
  check("no server errors or unreachable calls", serverErrors === 0, `${serverErrors} bad responses`);
  const answerP95 = summarize(timings.get("answer") ?? []).p95;
  const limit = cfg.maxAnswerP95Ms ?? 3000;
  if (timings.has("answer")) check(`answers: 95% finished within ${limit} ms`, answerP95 <= limit, `p95 was ${answerP95} ms`);

  return {
    passed: checks.every((c) => c.ok),
    players: N,
    rounds,
    durationMs: Date.now() - startedRun,
    checks,
    timings: Object.fromEntries([...timings].map(([label, samples]) => [label, summarize(samples)])),
  };
}

// A readable summary for the terminal.
export const formatReport = (report: LoadTestReport): string => {
  const lines: string[] = [];
  lines.push("", `Load test: ${report.players} players, ${report.rounds} question(s), ${(report.durationMs / 1000).toFixed(1)} s`, "");
  lines.push("Response times (ms)", "  step       calls    p50    p95    max");
  for (const [label, t] of Object.entries(report.timings)) {
    lines.push(`  ${label.padEnd(9)} ${String(t.count).padStart(6)} ${String(t.p50).padStart(6)} ${String(t.p95).padStart(6)} ${String(t.max).padStart(6)}`);
  }
  const failed = report.checks.filter((c) => !c.ok);
  lines.push("", `${report.checks.length - failed.length}/${report.checks.length} checks passed`);
  for (const c of failed) lines.push(`  FAIL  ${c.name}${c.detail ? ` (${c.detail})` : ""}`);
  lines.push("", report.passed ? "RESULT: PASS" : "RESULT: FAIL");
  return lines.join("\n");
}