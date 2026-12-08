import type { LeaderboardEntry } from "@/lib/game";
import type { PlayerSnapshot } from "@/lib/live/snapshot"; // type only
import { ordinal } from "@/lib/play/format";
import LeaderboardList from "./LeaderboardList";
import { OPTION_LETTERS } from "./option-style";

interface Props {
  reveal: NonNullable<PlayerSnapshot["reveal"]>;
  me: PlayerSnapshot["me"];
  leaderboard: LeaderboardEntry[];
}

// A question just closed: was I right, what was the answer, where do I stand.
const RevealScreen = ({ reveal, me, leaderboard }: Props) => {
  const { myResult, correctOption, selectedOption } = reveal;

  const banner = !myResult
    ? { icon: "⏱", title: "No answer", detail: "You did not answer this one in time.", style: "bg-gray-200 text-gray-800" }
    : myResult.isCorrect
      ? {
          icon: "✓",
          title: "Correct!",
          detail: `+${myResult.pointsEarned.toLocaleString()} points`,
          style: "bg-emerald-600 text-white",
        }
      : { icon: "✗", title: "Not quite", detail: "No points this time.", style: "bg-rose-600 text-white" };

  return (
    <section className="space-y-5">
      <div role="status" className={`rounded-2xl p-6 text-center shadow-sm ${banner.style}`}>
        <p className="text-5xl font-black" aria-hidden>{banner.icon}</p>
        <h1 className="mt-1 text-3xl font-extrabold">{banner.title}</h1>
        <p className="mt-1 text-lg font-semibold">{banner.detail}</p>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <p className="text-sm font-bold uppercase tracking-wide text-(--purple-dark)">The question</p>
        <p className="mt-1 font-bold break-words">{reveal.questionText}</p>

        <ul className="mt-4 space-y-2">
          {reveal.options.map((text, index) => {
            const isCorrect = index === correctOption;
            const isMine = index === selectedOption;
            return (
              <li
                key={index}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold ${
                  isCorrect
                    ? "bg-emerald-100 text-emerald-900 ring-2 ring-emerald-500"
                    : isMine
                      ? "bg-rose-100 text-rose-900 ring-2 ring-rose-400"
                      : "bg-gray-50 text-gray-500"
                }`}
              >
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-black/10 text-xs font-bold">
                  {OPTION_LETTERS[index]}
                </span>
                <span className="min-w-0 flex-1 break-words">{text}</span>
                {isCorrect && <span className="shrink-0 text-xs font-bold">✓ Correct answer</span>}
                {!isCorrect && isMine && <span className="shrink-0 text-xs font-bold">✗ Your answer</span>}
                {isCorrect && isMine && <span className="sr-only">(your answer)</span>}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="text-lg font-extrabold">
          {me.rank !== null && <>You&apos;re {ordinal(me.rank)}</>}
          {me.score !== null && <span className="text-gray-500"> · {me.score.toLocaleString()} pts</span>}
        </h2>
        <div className="mt-3">
          <LeaderboardList entries={leaderboard} meId={me.playerId} limit={5} />
        </div>
      </div>

      <p role="status" className="text-center font-semibold text-gray-600">
        Waiting for the host to continue…
      </p>
    </section>
  );
}

export default RevealScreen;