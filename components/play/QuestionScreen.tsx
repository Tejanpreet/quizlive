"use client";

import { useState } from "react";
import type { QuestionPayload } from "@/lib/game";
import { sendAnswer } from "@/lib/play/api";
import { remainingMs, secondsLeft } from "@/lib/play/clock";
import { useNow } from "@/lib/play/useNow";
import { OPTION_COLORS, OPTION_LETTERS } from "./option-style";

interface Props {
  sessionId: string;
  question: QuestionPayload;
  selectedOption: number | null; // what the server has saved for me (survives a page refresh)
  offsetMs: number; // phone clock vs server clock, for the countdown
  onSync: () => Promise<void>; // re-read the game state from the server
}

{/**One open question: the countdown and four big answer buttons.
 Tapping sends the answer. The server decides whether it was in time, and
 whether it was right: this screen never learns that until the reveal. */}

const QuestionScreen = ({ sessionId, question, selectedOption, offsetMs, onSync }: Props) => {
  const { questionIndex, questionCount, startedAt, question: q } = question;

  const [picked, setPicked] = useState<number | null>(null); // my tap, before the server confirms
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");

  const now = useNow();
  const remaining = remainingMs(startedAt, q.timeLimitMs, now, offsetMs);
  const seconds = secondsLeft(remaining);
  const timeIsUp = remaining === 0;

  const chosen = picked ?? selectedOption;
  const locked = chosen !== null || timeIsUp;

  async function choose(index: number) {
    if (locked || sending) return;
    setPicked(index);
    setSending(true);
    setNotice("");

    const result = await sendAnswer(sessionId, questionIndex, index);
    setSending(false);
    if (!result.ok) {
      setPicked(null); // let them tap again (unless time is up or it was already saved)
      setNotice(result.status === 0 ? "Could not send. Check your connection and tap again." : result.message);
    }
    await onSync(); // pull what the server really saved
  }

  const status = sending
    ? "Sending…"
    : chosen !== null
      ? "Answer locked in. Waiting for everyone else…"
      : timeIsUp
        ? "Time's up! Waiting for the host…"
        : "";

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold uppercase tracking-wide text-(--purple-dark)">
          Question {questionIndex + 1} of {questionCount}
        </p>
        <p
          role="timer"
          aria-label={`${seconds} seconds left`}
          className={`min-w-14 rounded-full px-3 py-1 text-center text-lg font-extrabold tabular-nums ${
            seconds <= 5 ? "bg-red-100 text-red-700" : "bg-white text-(--purple-dark)"
          }`}
        >
          {seconds}
        </p>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-[#f1edff]" aria-hidden>
        <div
          className={`h-full rounded-full transition-[width] duration-300 ease-linear ${
            seconds <= 5 ? "bg-red-500" : "bg-(--purple)"
          }`}
          style={{ width: `${(remaining / q.timeLimitMs) * 100}%` }}
        />
      </div>

      <h1 className="rounded-2xl bg-white p-5 text-xl font-extrabold leading-snug shadow-sm break-words">
        {q.text}
      </h1>

      <div className="grid gap-3">
        {q.options.map((text, index) => {
          const isChosen = chosen === index;
          return (
            <button
              key={index}
              type="button"
              disabled={locked || sending}
              aria-pressed={isChosen}
              onClick={() => void choose(index)}
              className={`flex min-h-20 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-lg font-bold shadow-sm transition active:scale-[0.98] disabled:cursor-not-allowed ${
                OPTION_COLORS[index]
              } ${isChosen ? "ring-4 ring-gray-900 ring-offset-2" : locked || sending ? "opacity-40" : ""}`}
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-black/15 text-base">
                {OPTION_LETTERS[index]}
              </span>
              <span className="min-w-0 break-words">{text}</span>
              {isChosen && !sending && (
                <span className="ml-auto text-2xl" aria-hidden>
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>

      <p role="status" aria-live="polite" className="min-h-6 text-center font-semibold text-gray-700">
        {status}
      </p>
      {notice && (
        <p role="alert" className="text-center text-sm font-semibold text-red-700">
          {notice}
        </p>
      )}
    </section>
  );
}

export default QuestionScreen;