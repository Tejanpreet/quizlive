import type { Db } from "../session-data";

// A tiny in-memory stand-in for the Supabase admin client. It supports only
// the calls lib/live makes, so tests can run without a real database.

type Row = Record<string, unknown>;
export type Tables = Record<string, Row[]>;

export interface Sent {
  topic: string;
  event: string;
  payload: unknown;
}

export function createFakeDb(tables: Tables, rpcResult: string | ((args: Row) => string) = "saved") {
  const sent: Sent[] = [];
  const rpcCalls: { name: string; args: Row }[] = [];

  function from(table: string) {
    const rows = tables[table] ?? [];
    const filters: [string, unknown][] = [];
    let patch: Row | null = null;
    let head = false;

    const run = () => {
      const matched = rows.filter((row) => filters.every(([column, value]) => row[column] === value));
      if (patch) matched.forEach((row) => Object.assign(row, patch));
      return { data: head ? null : matched.map((row) => ({ ...row })), count: matched.length, error: null };
    };

    const builder = {
      select(_columns?: string, options?: { head?: boolean }) {
        head = Boolean(options?.head);
        return builder;
      },
      update(values: Row) {
        patch = values;
        return builder;
      },
      eq(column: string, value: unknown) {
        filters.push([column, value]);
        return builder;
      },
      limit() {
        return builder;
      },
      async maybeSingle() {
        const result = run();
        return { data: result.data?.[0] ?? null, error: null };
      },
      // lets `await builder` work like the real query builder
      then(resolve: (value: ReturnType<typeof run>) => unknown, reject: (reason: unknown) => unknown) {
        return Promise.resolve(run()).then(resolve, reject);
      },
    };
    return builder;
  }

  const db = {
    from,
    async rpc(name: string, args: Row) {
      rpcCalls.push({ name, args });
      return { data: typeof rpcResult === "function" ? rpcResult(args) : rpcResult, error: null };
    },
    channel(topic: string) {
      return {
        async httpSend(event: string, payload: unknown) {
          sent.push({ topic, event, payload });
          return { success: true as const };
        },
      };
    },
    async removeChannel() {
      return "ok";
    },
  };

  return { db: db as unknown as Db, tables, sent, rpcCalls };
}

// ---- shared test data: a 2-question quiz and a session hosted by "host-1" ----

export const IDS = {
  session: "11111111-1111-4111-8111-111111111111",
  quiz: "22222222-2222-4222-8222-222222222222",
  q1: "33333333-3333-4333-8333-333333333331",
  q2: "33333333-3333-4333-8333-333333333332",
  host: "host-1",
  playerAnn: "44444444-4444-4444-8444-444444444441",
  playerBo: "44444444-4444-4444-8444-444444444442",
};

export function seed(sessionOverrides: Row = {}): Tables {
  return {
    sessions: [
      {
        id: IDS.session,
        quiz_id: IDS.quiz,
        host_id: IDS.host,
        status: "lobby",
        current_question: 0,
        question_started_at: null,
        ...sessionOverrides,
      },
    ],
    questions: [
      {
        id: IDS.q1,
        quiz_id: IDS.quiz,
        position: 0,
        text: "Which planet is known as the Red Planet?",
        options: ["Earth", "Mars", "Jupiter", "Venus"],
        correct_index: 2, // 1-based: "Mars"
        time_limit_seconds: 30,
      },
      {
        id: IDS.q2,
        quiz_id: IDS.quiz,
        position: 1,
        text: "2 + 2?",
        options: ["3", "4", "5", "6"],
        correct_index: 2,
        time_limit_seconds: 30,
      },
    ],
    players: [
      { id: IDS.playerAnn, session_id: IDS.session, user_id: "user-ann", nickname: "Ann", score: 950 },
      { id: IDS.playerBo, session_id: IDS.session, user_id: "user-bo", nickname: "Bo", score: 500 },
    ],
    answers: [],
  };
}