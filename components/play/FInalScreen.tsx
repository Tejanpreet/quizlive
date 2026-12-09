import Link from "next/link";
import type { LeaderboardEntry } from "@/lib/game";
import type { PlayerSnapshot } from "@/lib/live/snapshot"; // type only
import { ordinal } from "@/lib/play/format";
import LeaderboardList from "./LeaderboardList";

interface Props {
  me: PlayerSnapshot["me"];
  leaderboard: LeaderboardEntry[];
}

{/** The game is over: your final place and everyone's final scores.*/} 
const FinalScreen = ({ me, leaderboard }: Props) => {
  const place = me.rank;

  return (
    <section className="space-y-5">
      <div className="rounded-2xl bg-(--purple) p-6 text-center text-white shadow-sm">
        <p className="text-sm font-bold uppercase tracking-wide text-[#d8cffa]">Game over</p>
        {place !== null && (
          <h1 className="mt-2 text-5xl font-black">
            {ordinal(place)}
            <span className="sr-only"> place</span>
          </h1>
        )}
        <p className="mt-2 text-lg font-semibold">
          {me.nickname}
          {me.score !== null && <> · {me.score.toLocaleString()} pts</>}
        </p>
        {place === 1 && <p className="mt-1 font-bold">🏆 You won!</p>}
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-lg font-extrabold">Final leaderboard</h2>
        <LeaderboardList entries={leaderboard} meId={me.playerId} />
      </div>

      <Link
        href="/"
        className="block w-full rounded-xl bg-(--purple) px-4 py-3 text-center font-bold text-white! hover:bg-(--purple-dark)"
      >
        Back to home
      </Link>
    </section>
  );
}

export default FinalScreen;