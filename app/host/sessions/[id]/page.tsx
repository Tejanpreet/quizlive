"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Leaderboard, { type LeaderboardRow } from "@/components/Leaderboard";
import type { Player, SessionStatus } from "@/lib/types";
import BackButton from "@/components/BackButton";

type SessionView = {
    id: string;
    join_code: string;
    status: SessionStatus;
    current_question: number;
    players: Player[];
};

// shape of P3's "question" broadcast (lib/game/events.ts)
type QuestionPayload = {
    questionIndex: number;
    questionCount: number;
    startedAt: number;
    question: { id: string; text: string; options: string[]; timeLimitMs: number };
};

function toRows(players: Player[]): LeaderboardRow[] {
    const sorted = [...players].sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname));
    let rank = 0;
    let prev: number | undefined;
    return sorted.map((p, i) => {
        if (p.score !== prev) rank = i + 1;
        prev = p.score;
        return { rank, playerId: p.id, nickname: p.nickname, score: p.score };
    });
}

export default function LiveControlPage() {
    const { id } = useParams<{ id: string }>();
    const [session, setSession] = useState<SessionView | null>(null);
    const [question, setQuestion] = useState<QuestionPayload | null>(null);
    const [answersIn, setAnswersIn] = useState<number | null>(null);
    const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const questionRef = useRef<QuestionPayload | null>(null);
    const closedFor = useRef<number | null>(null);
    const router = useRouter();

    // reads the session + players, and the answers-in count while a question is open
    const refresh = useCallback(async () => {
        try {
            const res = await fetch(`/api/sessions/${id}`);
            const body = await res.json();
            if (!res.ok) throw new Error(body.error ?? "Could not load the session");
            setSession(body.data);
            setError("");

            const q = questionRef.current;
            if (body.data.status === "question" && q) {
                const { count } = await createClient()
                    .from("answers")
                    .select("id", { count: "exact", head: true })
                    .eq("session_id", id)
                    .eq("question_id", q.question.id);
                setAnswersIn(count ?? 0);
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : "Could not load the session");
        }
    }, [id]);

    // poll every 2 seconds: players join, scores change
    useEffect(() => {
        refresh();
        const timer = setInterval(refresh, 2000);
        return () => clearInterval(timer);
    }, [refresh]);

    // listen for P3's broadcasts on the session channel
    useEffect(() => {
        const supabase = createClient();
        const channel = supabase
            .channel(`session:${id}`)
            .on("broadcast", { event: "question" }, ({ payload }) => {
                questionRef.current = payload as QuestionPayload;
                setQuestion(payload as QuestionPayload);
                setAnswersIn(0);
                refresh();
            })
            .on("broadcast", { event: "reveal" }, () => refresh())
            .on("broadcast", { event: "ended" }, () => refresh())
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [id, refresh]);

    const act = useCallback(
        async (action: "advance" | "close" | "end") => {
            setBusy(true);
            setError("");
            try {
                const res = await fetch(`/api/sessions/${id}/${action}`, { method: "POST" });
                const body = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(body.error ?? "Request failed");
            } catch (e) {
                setError(e instanceof Error ? e.message : "Request failed");
            }
            await refresh();
            setBusy(false);
        },
        [id, refresh]
    );

    // only trust the question payload if it matches the session's current question
    const status = session?.status;
    const current =
        question && session && question.questionIndex === session.current_question ? question : null;

    // countdown; when it hits zero the host's browser closes the question
    useEffect(() => {
        if (!current || status !== "question") {
            setSecondsLeft(null);
            return;
        }
        const tick = () => {
            const left = Math.ceil((current.startedAt + current.question.timeLimitMs - Date.now()) / 1000);
            setSecondsLeft(Math.max(left, 0));
            if (left <= 0 && closedFor.current !== current.questionIndex) {
                closedFor.current = current.questionIndex;
                void act("close");
            }
        };
        tick();
        const timer = setInterval(tick, 500);
        return () => clearInterval(timer);
    }, [current, status, act]);

    if (!session) {
        return (
            <main className="mx-auto max-w-3xl p-4 sm:p-6">
                {error ? (
                    <div className="rounded-lg bg-red-50 p-4 text-red-700">
                        {error}{" "}
                        <BackButton href="/host" label="Back to dashboard" />
                    </div>
                ) : (
                    <p className="text-gray-500">Loading session...</p>
                )}
            </main>
        );
    }

    async function cancelSession() {
        if (!window.confirm("Cancel this session? Anyone who joined will be removed.")) return;
        setBusy(true);
        const res = await fetch(`/api/sessions/${id}`, { method: "DELETE" });
        if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            setError(body.error ?? "Could not cancel the session");
            setBusy(false);
            return;
        }
        router.push("/host");
    }

    function endGame() {
        if (window.confirm("End the game now? Players will see the final results.")) {
            void act("end");
        }
    }

    const rows = toRows(session.players);
    const playerCount = session.players.length;

    return (
        <main className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
            {status === "lobby" ? (
                <button
                    onClick={cancelSession}
                    disabled={busy}
                    className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-red-600 hover:underline disabled:opacity-50"
                >
                    ← Cancel session and pick another quiz
                </button>
            ) : (
                <BackButton href="/host" label="Back to dashboard" />
            )}
            <section className="rounded-2xl bg-purple-600 p-6 text-center text-white">
                <p className="text-sm uppercase tracking-widest opacity-80">Join code</p>
                <p className="my-2 font-mono text-5xl font-bold tracking-[0.3em] sm:text-6xl">{session.join_code}</p>
                <p className="text-sm opacity-80">Players enter this code on the QuizLive home page</p>
            </section>

            {error && (
                <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {error}
                </p>
            )}

            {status === "lobby" && (
                <section className="rounded-2xl border border-purple-100 bg-white p-6">
                    <h2 className="mb-4 text-lg font-semibold text-gray-900">Lobby ({playerCount} joined)</h2>
                    {playerCount === 0 ? (
                        <p className="mb-4 text-gray-500">Waiting for players...</p>
                    ) : (
                        <ul className="mb-4 flex flex-wrap gap-2">
                            {session.players.map((p) => (
                                <li key={p.id} className="rounded-full bg-purple-100 px-3 py-1 text-sm font-medium text-purple-800">
                                    {p.nickname}
                                </li>
                            ))}
                        </ul>
                    )}
                    <button
                        onClick={() => act("advance")}
                        disabled={busy || playerCount === 0}
                        className="w-full rounded-lg bg-purple-600 p-3 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
                    >
                        Start game
                    </button>
                </section>
            )}

            {status === "question" && (
                <section className="rounded-2xl border border-purple-100 bg-white p-6">
                    <div className="mb-2 flex items-center justify-between text-sm text-gray-500">
                        <span>
                            Question {session.current_question + 1}
                            {current ? ` of ${current.questionCount}` : ""}
                        </span>
                        <span className="text-xl font-bold text-purple-700">{secondsLeft !== null ? `${secondsLeft}s` : ""}</span>
                    </div>
                    <h2 className="mb-4 text-xl font-semibold text-gray-900">{current ? current.question.text : "Question in progress"}</h2>
                    <p className="mb-4 text-gray-700">
                        Answers in: <strong>{answersIn ?? "-"}</strong> / {playerCount}
                    </p>
                    <button
                        onClick={() => act("close")}
                        disabled={busy}
                        className="w-full rounded-lg bg-purple-600 p-3 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
                    >
                        Close question now
                    </button>
                </section>
            )}

            {status === "reveal" && (
                <section className="rounded-2xl border border-purple-100 bg-white p-6">
                    <h2 className="mb-4 text-lg font-semibold text-gray-900">Leaderboard</h2>
                    <Leaderboard rows={rows} />
                    <button
                        onClick={() => act("advance")}
                        disabled={busy}
                        className="mt-4 w-full rounded-lg bg-purple-600 p-3 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
                    >
                        Next question
                    </button>
                </section>
            )}

            {status === "ended" && (
                <section className="rounded-2xl border border-purple-100 bg-white p-6">
                    <h2 className="mb-4 text-lg font-semibold text-gray-900">Final results</h2>
                    <Leaderboard rows={rows} />
                    <Link href="/host" className="mt-4 block rounded-lg bg-purple-600 p-3 text-center font-semibold text-white hover:bg-purple-700">
                        Back to dashboard
                    </Link>
                </section>
            )}

            {status !== "lobby" && status !== "ended" && (
                <section className="rounded-2xl border border-purple-100 bg-white p-6">
                    <h2 className="mb-4 text-lg font-semibold text-gray-900">Players ({playerCount})</h2>
                    {status === "question" && <Leaderboard rows={rows} />}
                </section>
            )}

            {(status === "question" || status === "reveal") && (
                <button
                    onClick={endGame}
                    disabled={busy}
                    className="w-full rounded-lg border border-red-200 p-3 font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                    End game now
                </button>
            )}
        </main>
    );
}