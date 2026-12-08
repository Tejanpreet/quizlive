"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import QuizForm from "@/components/QuizForm";
import type { Quiz } from "@/lib/types";
import BackButton from "@/components/BackButton"

export default function EditQuizPage() {
  const { id } = useParams<{ id: string }>();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/quizzes/${id}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "Could not load the quiz");
        if (!cancelled) setQuiz(body.data);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load the quiz");
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-6">
      <h1 className="mb-6 text-2xl font-bold text-gray-900">Edit quiz</h1>

      {error ? (
        <div className="rounded-lg bg-red-50 p-4 text-red-700">
          {error}{" "}
          <BackButton href="/host" label="Back to dashboard"/>
        </div>
      ) : !quiz ? (
        <p className="text-gray-500">Loading quiz...</p>
      ) : (
        <QuizForm
          initial={{
            id: quiz.id,
            title: quiz.title,
            questions: (quiz.questions ?? []).map((q) => ({
              text: q.text,
              options: q.options,
              correct_index: q.correct_index,
              time_limit_seconds: q.time_limit_seconds,
            })),
          }}
        />
      )}
    </main>
  );
}