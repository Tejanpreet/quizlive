"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Quiz } from "@/lib/types";
import BackButton from "@/components/BackButton";

export default function HostDashboard() {
  const router = useRouter();
  const [quizzes, setQuizzes] = useState<Quiz[] | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [navigating, startNavigation] = useTransition();

  useEffect(() => {
    let cancelled = false;
    fetch("/api/quizzes")
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "Could not load your quizzes");
        if (!cancelled) {
          setQuizzes(body.data);
          setError("");
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load your quizzes");
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  async function startSession(quizId: string) {
    setBusyId(quizId);
    setError("");
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quiz_id: quizId }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error ?? "Could not start a session");
        return;
      }
      startNavigation(() => router.push(`/host/sessions/${body.data.id}`));
    } catch {
      setError("Could not start a session. Check your connection and try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function deleteQuiz(quiz: Quiz) {
    if (!window.confirm(`Delete "${quiz.title}"? This cannot be undone.`)) return;
    setBusyId(quiz.id);
    setError("");
    const res = await fetch(`/api/quizzes/${quiz.id}`, { method: "DELETE" });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Could not delete the quiz");
    }
    setBusyId(null);
    setReload((n) => n + 1);
  }

  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-6">
      <BackButton href="/" label="Back to homepage" />
      <div className="mb-6 flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-gray-900">Your quizzes</h2>
        <Link href="/host/quizzes/new" className="rounded-lg bg-purple-600 px-4 py-2 font-semibold text-white hover:bg-purple-700">
          + New quiz
        </Link>
      </div>

      {error && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-red-50 p-4 text-red-700">
          <span>{error}</span>
          <button onClick={() => setReload((n) => n + 1)} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {quizzes === null && !error ? (
        <p className="text-gray-500">Loading your quizzes...</p>
      ) : quizzes && quizzes.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-purple-200 p-10 text-center">
          <p className="mb-4 text-gray-600">You have no quizzes yet.</p>
          <Link href="/host/quizzes/new" className="rounded-lg bg-purple-600 px-4 py-2 font-semibold text-white hover:bg-purple-700">
            Create your first quiz
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {quizzes?.map((quiz) => (
            <li key={quiz.id} className="flex flex-col gap-3 rounded-2xl border border-purple-100 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-gray-900">{quiz.title}</p>
                <p className="text-sm text-gray-500">Created {new Date(quiz.created_at).toLocaleDateString()}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => startSession(quiz.id)}
                  disabled={busyId === quiz.id || navigating}
                  className="rounded-lg bg-purple-600 px-3 py-2 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
                >
                  Start session
                </button>
                <Link href={`/host/quizzes/${quiz.id}`} className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                  Edit
                </Link>
                <button
                  onClick={() => deleteQuiz(quiz)}
                  disabled={busyId === quiz.id || navigating}
                  className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}