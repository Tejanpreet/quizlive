import { parseArgs } from "node:util";
import { signInAndGetCookie, SignInError } from "./auth";
import { formatReport, runLoadTest, type Actor } from "./core";
import { createHttp } from "./http";

// Usage:  npm run load-test -- --players 20
//
// Needs these in .env.local (the file is never committed):
//   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY   (already there)
//   LOAD_TEST_HOST_EMAIL, LOAD_TEST_HOST_PASSWORD             (a host account that owns a quiz)
// and the app must be running (npm run dev, or a deployed URL via LOAD_TEST_BASE_URL).

const { values } = parseArgs({
  options: {
    players: { type: "string", default: "20" },
    questions: { type: "string" }, // default: all
    quiz: { type: "string" }, // default: the host's newest quiz
    spread: { type: "string", default: "0" }, // ms; 0 = everyone taps in the same instant
    late: { type: "boolean", default: false }, // also test an answer after the time limit (adds 30 s+)
    "max-p95": { type: "string", default: "3000" },
  },
});

function fail(message: string): never {
  console.error(`\n${message}\n`);
  process.exit(1);
}

const baseUrl = process.env.LOAD_TEST_BASE_URL ?? "http://localhost:3000";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hostEmail = process.env.LOAD_TEST_HOST_EMAIL;
const hostPassword = process.env.LOAD_TEST_HOST_PASSWORD;

if (!supabaseUrl || !anonKey) fail("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local");
if (!hostEmail || !hostPassword) {
  fail("Add LOAD_TEST_HOST_EMAIL and LOAD_TEST_HOST_PASSWORD to .env.local (a host account that owns a quiz).");
}

const playerCount = Number(values.players);
if (!Number.isInteger(playerCount) || playerCount < 1 || playerCount > 20) {
  fail("--players must be a whole number from 1 to 20 (the join route allows 20 players per game).");
}

console.log(`Target: ${baseUrl}`);

try {
  console.log("Signing in the host...");
  const hostSession = await signInAndGetCookie(supabaseUrl, anonKey, (auth) =>
    auth.signInWithPassword({ email: hostEmail, password: hostPassword }),
  );
  const host: Actor = { name: "host", cookie: hostSession.cookie };

  console.log(`Signing in ${playerCount} anonymous players...`);
  const players: Actor[] = [];
  for (let i = 1; i <= playerCount; i++) {
    const session = await signInAndGetCookie(supabaseUrl, anonKey, (auth) => auth.signInAnonymously());
    players.push({ name: `Bot${String(i).padStart(2, "0")}`, cookie: session.cookie });
  }

  const report = await runLoadTest({
    http: createHttp(baseUrl),
    host,
    players,
    quizId: values.quiz,
    maxQuestions: values.questions ? Number(values.questions) : undefined,
    answerSpreadMs: Number(values.spread),
    testLateAnswer: values.late,
    maxAnswerP95Ms: Number(values["max-p95"]),
    log: (line) => console.log(line),
  });

  console.log(formatReport(report));
  process.exit(report.passed ? 0 : 1);
} catch (error) {
  if (error instanceof SignInError && (error.status === 429 || /rate limit/i.test(error.message))) {
    fail(
      `Supabase refused a sign-in: ${error.message}\n` +
        "Anonymous sign-ins are limited per IP address per hour (default 30). Wait, or raise the limit in the\n" +
        "Supabase dashboard under Authentication > Rate Limits.",
    );
  }
  fail(error instanceof Error ? error.message : String(error));
}