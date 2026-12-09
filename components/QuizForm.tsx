"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QuestionEditor from "@/components/QuestionEditor";
import type { QuestionDraft } from "@/lib/types";

type Props = {
  initial?: { id: string; title: string; questions: QuestionDraft[] };
};

const blankQuestion = (): QuestionDraft => ({
  text: "",
  options: ["", "", "", ""],
  correct_index: 1,
  time_limit_seconds: 30,
});

export default function QuizForm({ initial }: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [questions, setQuestions] = useState<QuestionDraft[]>(
    initial?.questions.length ? initial.questions : [blankQuestion()]
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function updateQuestion(i: number, q: QuestionDraft) {
    setQuestions((prev) => prev.map((old, idx) => (idx === i ? q : old)));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      // the API's validation returns a readable message, shown below the form
      const res = await fetch(initial ? `/api/quizzes/${initial.id}` : "/api/quizzes", {
        method: initial ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          questions: questions.map((q) => ({
            text: q.text,
            options: q.options,
            correct_index: q.correct_index,
            time_limit_seconds: q.time_limit_seconds,
          })),
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not save the quiz");

      router.push("/host");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the quiz");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label htmlFor="title" className="mb-1 block text-sm font-medium text-gray-700">
          Quiz title
        </label>
        <input
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full rounded-lg border border-gray-300 p-3 text-gray-900 outline-none focus:border-purple-500"
          placeholder="e.g. General Knowledge"
        />
      </div>

      {questions.map((q, i) => (
        <QuestionEditor
          key={i}
          index={i}
          question={q}
          canRemove={questions.length > 1}
          onChange={(updated) => updateQuestion(i, updated)}
          onRemove={() => setQuestions((prev) => prev.filter((_, idx) => idx !== i))}
        />
      ))}

      <button
        type="button"
        onClick={() => setQuestions((prev) => [...prev, blankQuestion()])}
        className="w-full rounded-lg border-2 border-dashed border-purple-300 p-3 font-semibold text-purple-700 hover:bg-purple-50"
      >
        + Add question
      </button>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-purple-600 px-6 py-3 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
        >
          {saving ? "Saving..." : initial ? "Save changes" : "Create quiz"}
        </button>
        <Link href="/host" className="rounded-lg border border-gray-300 px-6 py-3 text-center font-semibold text-gray-700 hover:bg-gray-50">
          Cancel
        </Link>
      </div>
    </form>
  );
}