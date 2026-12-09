"use client";

import type { QuestionDraft } from "@/lib/types";

type Props = {
  index: number;
  question: QuestionDraft;
  canRemove: boolean;
  onChange: (q: QuestionDraft) => void;
  onRemove: () => void;
};

const LETTERS = ["A", "B", "C", "D"];

export default function QuestionEditor({ index, question, canRemove, onChange, onRemove }: Props) {
  function setOption(i: number, value: string) {
    const options = [...question.options];
    options[i] = value;
    onChange({ ...question, options });
  }

  return (
    <section className="rounded-2xl border border-purple-100 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-semibold text-gray-900">Question {index + 1}</h3>
        {canRemove && (
          <button type="button" onClick={onRemove} className="text-sm font-medium text-red-600 hover:underline">
            Remove
          </button>
        )}
      </div>

      <label className="mb-1 block text-sm font-medium text-gray-700">Question text</label>
      <input
        value={question.text}
        onChange={(e) => onChange({ ...question, text: e.target.value })}
        className="w-full rounded-lg border border-gray-300 p-3 text-gray-900 outline-none focus:border-purple-500"
        placeholder="e.g. Which planet is known as the Red Planet?"
      />

      <p className="mb-2 mt-5 text-sm font-medium text-gray-700">Answers (select the correct one)</p>
      <div className="space-y-2">
        {question.options.map((option, i) => (
          <div key={i} className="flex items-center gap-3">
            <input
              type="radio"
              name={`correct-${index}`}
              checked={question.correct_index === i + 1}
              onChange={() => onChange({ ...question, correct_index: i + 1 })}
              className="h-5 w-5 accent-purple-600"
              aria-label={`Option ${LETTERS[i]} is correct`}
            />
            <span className="w-5 font-semibold text-purple-700">{LETTERS[i]}</span>
            <input
              value={option}
              onChange={(e) => setOption(i, e.target.value)}
              className="w-full rounded-lg border border-gray-300 p-2.5 text-gray-900 outline-none focus:border-purple-500"
              placeholder={`Answer ${LETTERS[i]}`}
            />
          </div>
        ))}
      </div>

      <label className="mb-1 mt-5 block text-sm font-medium text-gray-700">Time limit (30-150 seconds)</label>
      <input
        type="number"
        min={30}
        max={150}
        value={question.time_limit_seconds}
        onChange={(e) => onChange({ ...question, time_limit_seconds: Number(e.target.value) })}
        className="w-32 rounded-lg border border-gray-300 p-2.5 text-gray-900 outline-none focus:border-purple-500"
      />
    </section>
  );
}